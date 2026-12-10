"""Phase 1 tests: FIDE chess rules, clocks, Elo, draw/resign/abort/rematch, chat, and AI."""

import shutil
import time

import chess
import pytest
from httpx import AsyncClient

from app.game.ai_engine import StockfishEnginePool, set_ai_engine
from app.game.elo import calculate_elo_changes
from app.game.service import GameActionError, GameService
from app.game.state import GameStateStore
from app.redis.client import get_redis


class StubAiEngine(StockfishEnginePool):
    """Deterministic fast legal-move AI stub for isolated unit tests."""

    async def choose_move(self, fen: str, level: int = 3) -> str:
        board = chess.Board(fen)
        move = next(iter(board.legal_moves))
        return move.uci()


async def _register_pair(client: AsyncClient) -> tuple[dict[str, str], dict[str, str]]:
    r1 = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "white_player",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
        },
    )
    r2 = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "black_player",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
        },
    )
    return (
        {"id": r1.json()["user"]["id"], "token": r1.json()["access_token"]},
        {"id": r2.json()["user"]["id"], "token": r2.json()["access_token"]},
    )


def test_elo_rating_math() -> None:
    w_new, b_new = calculate_elo_changes(1200, 1200, "1-0", white_games=5, black_games=5)
    assert w_new == 1216
    assert b_new == 1184

    w_draw, b_draw = calculate_elo_changes(1200, 1200, "1/2-1/2", white_games=5, black_games=5)
    assert w_draw == 1200
    assert b_draw == 1200


@pytest.mark.asyncio
async def test_fools_mate_checkmate_elo_and_pgn(client: AsyncClient) -> None:
    white, black = await _register_pair(client)
    h_white = {"Authorization": f"Bearer {white['token']}"}
    h_black = {"Authorization": f"Bearer {black['token']}"}

    create_res = await client.post(
        "/api/v1/games/pvp",
        json={"variant": "ranked", "color_preference": "white"},
        headers=h_white,
    )
    game_id = create_res.json()["id"]
    await client.post(f"/api/v1/games/{game_id}/join", headers=h_black)

    service = GameService()

    # Out-of-turn move rejected
    with pytest.raises(GameActionError, match="not your turn"):
        await service.make_move(game_id, black["id"], "e7", "e5")

    # Illegal move rejected
    with pytest.raises(GameActionError, match="Illegal move"):
        await service.make_move(game_id, white["id"], "e2", "e5")

    # Fool's Mate: 1. f3 e5 2. g4 Qh4#
    state, ended = await service.make_move(game_id, white["id"], "f2", "f3")
    assert not ended
    assert state.moves_san == ["f3"]

    state, ended = await service.make_move(game_id, black["id"], "e7", "e5")
    assert not ended
    assert state.clocks_running() is True

    state, ended = await service.make_move(game_id, white["id"], "g2", "g4")
    assert not ended

    state, ended = await service.make_move(game_id, black["id"], "d8", "h4")
    assert ended is True
    assert state.status == "completed"
    assert state.result == "0-1"
    assert state.termination_reason == "checkmate"
    assert state.rating_changes is not None
    assert state.rating_changes.black_after > state.rating_changes.black_before
    assert state.rating_changes.white_after < state.rating_changes.white_before

    # Verify persistence via REST API
    fetched = await client.get(f"/api/v1/games/{game_id}")
    body = fetched.json()
    assert body["status"] == "completed"
    assert body["result"] == "0-1"
    assert body["termination_reason"] == "checkmate"
    assert "Qh4#" in body["pgn"]

    w_profile = (await client.get(f"/api/v1/users/{white['id']}")).json()
    b_profile = (await client.get(f"/api/v1/users/{black['id']}")).json()
    assert w_profile["losses"] == 1
    assert b_profile["wins"] == 1
    assert b_profile["elo"] == 1216
    assert w_profile["elo"] == 1184


@pytest.mark.asyncio
async def test_abort_resign_draw_rematch_and_chat(client: AsyncClient) -> None:
    white, black = await _register_pair(client)
    h_white = {"Authorization": f"Bearer {white['token']}"}
    h_black = {"Authorization": f"Bearer {black['token']}"}
    service = GameService()

    # 1. Abort succeeds before 2 plies
    g1 = (
        await client.post(
            "/api/v1/games/pvp",
            json={"variant": "ranked", "color_preference": "white"},
            headers=h_white,
        )
    ).json()["id"]
    await client.post(f"/api/v1/games/{g1}/join", headers=h_black)
    await service.make_move(g1, white["id"], "e2", "e4")
    aborted = await service.abort_game(g1, black["id"])
    assert aborted.status == "aborted"
    assert aborted.result is None

    # 2. Draw offer -> decline -> re-offer -> accept + rematch + chat
    g2 = (
        await client.post(
            "/api/v1/games/pvp",
            json={"variant": "standard", "color_preference": "white"},
            headers=h_white,
        )
    ).json()["id"]
    await client.post(f"/api/v1/games/{g2}/join", headers=h_black)
    await service.make_move(g2, white["id"], "d2", "d4")
    await service.make_move(g2, black["id"], "d7", "d5")

    # Abort rejected after 2 plies
    with pytest.raises(GameActionError, match="Cannot abort"):
        await service.abort_game(g2, white["id"])

    # Chat persists and loads
    chat_msg = await service.add_chat_message(g2, white["id"], "white_player", "Good luck!")
    assert chat_msg["message"] == "Good luck!"
    history = await service.get_chat_history(g2)
    assert len(history) == 1
    assert history[0]["message"] == "Good luck!"

    # Draw offer -> decline -> accept
    await service.offer_draw(g2, white["id"])
    _, accepted = await service.respond_draw(g2, black["id"], False)
    assert accepted is False

    await service.offer_draw(g2, black["id"])
    drawn, accepted = await service.respond_draw(g2, white["id"], True)
    assert accepted is True
    assert drawn.result == "1/2-1/2"
    assert drawn.termination_reason == "draw_agreement"

    # Rematch swaps colors
    _, immediate = await service.offer_rematch(g2, white["id"])
    assert immediate is None
    rematch_id = await service.accept_rematch(g2, black["id"])
    rematch_game = (await client.get(f"/api/v1/games/{rematch_id}")).json()
    assert rematch_game["white_player"]["id"] == black["id"]
    assert rematch_game["black_player"]["id"] == white["id"]
    assert rematch_game["status"] == "active"


@pytest.mark.asyncio
async def test_timeout_flag_claim(client: AsyncClient) -> None:
    white, black = await _register_pair(client)
    h_white = {"Authorization": f"Bearer {white['token']}"}
    h_black = {"Authorization": f"Bearer {black['token']}"}
    service = GameService()

    gid = (
        await client.post(
            "/api/v1/games/pvp",
            json={
                "variant": "standard",
                "color_preference": "white",
                "time_control_initial_ms": 60_000,
            },
            headers=h_white,
        )
    ).json()["id"]
    await client.post(f"/api/v1/games/{gid}/join", headers=h_black)
    await service.make_move(gid, white["id"], "e2", "e4")
    await service.make_move(gid, black["id"], "e7", "e5")

    # Simulate white running out of time in Redis live state
    store = GameStateStore(get_redis())
    live = await store.get(gid)
    assert live is not None
    live.white_time_ms = 500
    live.last_move_ts_ms = int(time.time() * 1000) - 2000
    await store.save(live)

    flagged, ended = await service.claim_timeout(gid)
    assert ended is True
    assert flagged.result == "0-1"
    assert flagged.termination_reason == "timeout"


@pytest.mark.asyncio
async def test_ai_game_turn_execution(client: AsyncClient) -> None:
    white, _ = await _register_pair(client)
    headers = {"Authorization": f"Bearer {white['token']}"}

    ai_game = (
        await client.post(
            "/api/v1/games/ai",
            json={"ai_level": 2, "color_preference": "white"},
            headers=headers,
        )
    ).json()
    gid = ai_game["id"]

    set_ai_engine(StubAiEngine())
    try:
        service = GameService()
        state, ended = await service.make_move(gid, white["id"], "e2", "e4")
        assert not ended
        assert service.is_ai_turn(state) is True

        ai_outcome = await service.play_ai_move(gid)
        assert ai_outcome is not None
        after_ai, _ = ai_outcome
        assert len(after_ai.moves_uci) == 2
        assert after_ai.turn == "white"
    finally:
        set_ai_engine(None)


@pytest.mark.asyncio
async def test_real_stockfish_uci_when_installed() -> None:
    if shutil.which("stockfish") is None:
        pytest.skip("Stockfish binary not installed in this test image")

    pool = StockfishEnginePool(stockfish_path=shutil.which("stockfish"), max_workers=1)
    try:
        uci = await pool.choose_move(chess.STARTING_FEN, level=2)
        board = chess.Board()
        assert chess.Move.from_uci(uci) in board.legal_moves
    finally:
        await pool.shutdown()
