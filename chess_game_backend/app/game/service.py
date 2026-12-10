"""Server-authoritative chess game orchestration, rules, clocks, and persistence."""

import io
import logging
import time
from datetime import UTC, datetime
from typing import Literal, cast
from uuid import UUID

import chess
import chess.pgn
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_session_factory
from app.db.models import INITIAL_FEN, ChatMessage, Game, User
from app.game.ai_engine import get_ai_engine
from app.game.elo import calculate_elo_changes
from app.game.state import GameStateStore, LiveGameState, LivePlayerInfo, RatingChanges
from app.redis.client import get_redis

logger = logging.getLogger(__name__)


class GameActionError(ValueError):
    """Domain error raised when a player attempts an invalid game action or illegal move."""


def _now_ms() -> int:
    return int(time.time() * 1000)


def _to_live_player(user: User | None) -> LivePlayerInfo | None:
    if user is None:
        return None
    return LivePlayerInfo(
        id=str(user.id),
        username=user.username,
        elo=user.elo,
        rank=user.rank,
    )


def _parse_moves_from_pgn(pgn_text: str) -> tuple[list[str], list[str]]:
    """Recover UCI and SAN move lists from a stored PGN string."""
    if not pgn_text.strip():
        return [], []
    parsed = chess.pgn.read_game(io.StringIO(pgn_text))
    if parsed is None:
        return [], []
    board = parsed.board()
    uci_moves: list[str] = []
    san_moves: list[str] = []
    for move in parsed.mainline_moves():
        san_moves.append(board.san(move))
        uci_moves.append(move.uci())
        board.push(move)
    return uci_moves, san_moves


def _build_pgn(state: LiveGameState) -> str:
    """Serialize a LiveGameState into standard PGN text."""
    pgn_game = chess.pgn.Game()
    pgn_game.headers["Event"] = (
        f"Chess Master {'Ranked' if state.variant == 'ranked' else 'Standard'}"
    )
    pgn_game.headers["Site"] = "Chess Master"
    pgn_game.headers["Date"] = datetime.now(UTC).strftime("%Y.%m.%d")
    pgn_game.headers["White"] = (
        state.white_player.username
        if state.white_player
        else f"Stockfish L{state.ai_level or 3}"
    )
    pgn_game.headers["Black"] = (
        state.black_player.username
        if state.black_player
        else f"Stockfish L{state.ai_level or 3}"
    )
    pgn_game.headers["Result"] = state.result or "*"

    node: chess.pgn.GameNode = pgn_game
    board = chess.Board()
    for uci in state.moves_uci:
        move = chess.Move.from_uci(uci)
        if move not in board.legal_moves:
            break
        node = node.add_variation(move)
        board.push(move)

    exporter = chess.pgn.StringExporter(headers=True, variations=False, comments=False)
    return str(pgn_game.accept(exporter))


def _reconstruct_board(state: LiveGameState) -> chess.Board:
    """Replay move history so repetition/50-move claims remain exact."""
    board = chess.Board()
    for uci in state.moves_uci:
        board.push(chess.Move.from_uci(uci))
    return board


def _detect_board_termination(board: chess.Board) -> tuple[str, str] | None:
    """Return (result, termination_reason) if the position is over by FIDE rules."""
    if board.is_checkmate():
        result = "0-1" if board.turn == chess.WHITE else "1-0"
        return result, "checkmate"
    if board.is_stalemate():
        return "1/2-1/2", "stalemate"
    if board.is_insufficient_material():
        return "1/2-1/2", "insufficient_material"
    if board.is_fivefold_repetition() or board.can_claim_threefold_repetition():
        return "1/2-1/2", "threefold_repetition"
    if board.is_seventyfive_moves() or board.can_claim_fifty_moves():
        return "1/2-1/2", "fifty_move_rule"
    return None


class GameService:
    """Orchestrates live game state, move execution, clocks, AI turns, and DB persistence."""

    def __init__(self, store: GameStateStore | None = None) -> None:
        self._store = store

    def _get_store(self) -> GameStateStore:
        return self._store if self._store is not None else GameStateStore(get_redis())

    @staticmethod
    def _player_color(state: LiveGameState, user_id: str) -> Literal["white", "black"] | None:
        if state.white_player and state.white_player.id == user_id:
            return "white"
        if state.black_player and state.black_player.id == user_id:
            return "black"
        return None

    async def _hydrate_from_db(self, db: AsyncSession, game_id: str) -> LiveGameState:
        try:
            parsed_id = UUID(game_id)
        except ValueError as exc:
            raise GameActionError("Invalid game ID") from exc

        result = await db.execute(select(Game).where(Game.id == parsed_id))
        game = result.scalar_one_or_none()
        if game is None:
            raise GameActionError("Game not found")

        moves_uci, moves_san = _parse_moves_from_pgn(game.pgn)
        board = chess.Board(game.fen)
        turn: Literal["white", "black"] = "white" if board.turn == chess.WHITE else "black"

        rating_changes: RatingChanges | None = None
        if (
            game.white_elo_before is not None
            and game.white_elo_after is not None
            and game.black_elo_before is not None
            and game.black_elo_after is not None
        ):
            rating_changes = RatingChanges(
                white_before=game.white_elo_before,
                white_after=game.white_elo_after,
                black_before=game.black_elo_before,
                black_after=game.black_elo_after,
            )

        return LiveGameState(
            game_id=str(game.id),
            fen=game.fen,
            moves_uci=moves_uci,
            moves_san=moves_san,
            turn=turn,
            status=cast(Literal["waiting", "active", "completed", "aborted"], game.status),
            result=game.result,
            termination_reason=game.termination_reason,
            variant=cast(Literal["standard", "ranked"], game.variant),
            is_ai=game.is_ai,
            ai_level=game.ai_level,
            white_player=_to_live_player(game.white_player),
            black_player=_to_live_player(game.black_player),
            time_control_initial_ms=game.time_control_initial_ms,
            time_control_increment_ms=game.time_control_increment_ms,
            white_time_ms=game.time_control_initial_ms,
            black_time_ms=game.time_control_initial_ms,
            last_move_ts_ms=_now_ms() if game.status == "active" and len(moves_uci) >= 2 else None,
            rating_changes=rating_changes,
        )

    async def get_or_hydrate_state(self, game_id: str) -> LiveGameState:
        """Fetch live state from Redis, or hydrate from PostgreSQL and cache it."""
        store = self._get_store()
        state = await store.get(game_id)
        if state is not None:
            return state

        session_factory = get_session_factory()
        async with session_factory() as db:
            state = await self._hydrate_from_db(db, game_id)
            await store.save(state)
            return state

    async def sync_player_joined(self, game: Game) -> LiveGameState:
        """Update cached Redis state immediately after Player 2 joins via REST."""
        store = self._get_store()
        game_id = str(game.id)
        async with store.lock(game_id):
            state = await store.get(game_id)
            if state is None:
                state = LiveGameState(
                    game_id=game_id,
                    fen=game.fen,
                    variant=cast(Literal["standard", "ranked"], game.variant),
                    is_ai=game.is_ai,
                    ai_level=game.ai_level,
                    time_control_initial_ms=game.time_control_initial_ms,
                    time_control_increment_ms=game.time_control_increment_ms,
                    white_time_ms=game.time_control_initial_ms,
                    black_time_ms=game.time_control_initial_ms,
                )
            state.white_player = _to_live_player(game.white_player)
            state.black_player = _to_live_player(game.black_player)
            state.status = cast(
                Literal["waiting", "active", "completed", "aborted"], game.status
            )
            await store.save(state)
            return state

    async def _finalize_in_db(self, state: LiveGameState) -> None:
        """Persist finished or aborted game state, PGN, W/D/L counters, and ranked Elo."""
        session_factory = get_session_factory()
        async with session_factory() as db:
            game_res = await db.execute(select(Game).where(Game.id == UUID(state.game_id)))
            game = game_res.scalar_one_or_none()
            if game is None:
                return
            if game.status in ("completed", "aborted"):
                return

            game.fen = state.fen
            game.pgn = _build_pgn(state)
            game.status = state.status
            game.result = state.result
            game.termination_reason = state.termination_reason
            game.ended_at = datetime.now(UTC)

            if state.status == "completed" and state.result in ("1-0", "0-1", "1/2-1/2"):
                white_user = game.white_player
                black_user = game.black_player

                if white_user is not None:
                    if state.result == "1-0":
                        white_user.wins += 1
                    elif state.result == "0-1":
                        white_user.losses += 1
                    else:
                        white_user.draws += 1

                if black_user is not None:
                    if state.result == "0-1":
                        black_user.wins += 1
                    elif state.result == "1-0":
                        black_user.losses += 1
                    else:
                        black_user.draws += 1

                if (
                    not state.is_ai
                    and state.variant == "ranked"
                    and white_user is not None
                    and black_user is not None
                ):
                    w_before, b_before = white_user.elo, black_user.elo
                    w_games = white_user.wins + white_user.draws + white_user.losses
                    b_games = black_user.wins + black_user.draws + black_user.losses
                    w_after, b_after = calculate_elo_changes(
                        w_before,
                        b_before,
                        state.result,
                        white_games=w_games,
                        black_games=b_games,
                    )
                    white_user.elo = w_after
                    black_user.elo = b_after
                    game.white_elo_before = w_before
                    game.white_elo_after = w_after
                    game.black_elo_before = b_before
                    game.black_elo_after = b_after

                    state.rating_changes = RatingChanges(
                        white_before=w_before,
                        white_after=w_after,
                        black_before=b_before,
                        black_after=b_after,
                    )
                    if state.white_player:
                        state.white_player.elo = w_after
                        state.white_player.rank = white_user.rank
                    if state.black_player:
                        state.black_player.elo = b_after
                        state.black_player.rank = black_user.rank

            await db.commit()

    def _apply_timeout_if_expired(self, state: LiveGameState, now_ms: int) -> bool:
        """Mark the active game completed by timeout if the side to move ran out of time."""
        if not state.clocks_running():
            return False
        w_ms, b_ms = state.current_clocks_ms(now_ms)
        if state.turn == "white" and w_ms <= 0:
            state.white_time_ms = 0
            state.status = "completed"
            state.result = "0-1"
            state.termination_reason = "timeout"
            state.draw_offer_by = None
            return True
        if state.turn == "black" and b_ms <= 0:
            state.black_time_ms = 0
            state.status = "completed"
            state.result = "1-0"
            state.termination_reason = "timeout"
            state.draw_offer_by = None
            return True
        return False

    def _push_validated_move(
        self,
        state: LiveGameState,
        uci_move: str,
        now_ms: int,
    ) -> None:
        """Validate UCI move with python-chess, update clocks, board, and termination state."""
        board = _reconstruct_board(state)
        try:
            move = board.parse_uci(uci_move.strip().lower())
        except chess.IllegalMoveError as exc:
            raise GameActionError("Illegal move") from exc
        except ValueError as exc:
            raise GameActionError("Malformed move notation") from exc

        if not move or move not in board.legal_moves:
            raise GameActionError("Illegal move")

        # Update clock for mover (after both sides' opening move)
        if state.clocks_running() and state.last_move_ts_ms is not None:
            elapsed = max(0, now_ms - state.last_move_ts_ms)
            if state.turn == "white":
                remaining = max(0, state.white_time_ms - elapsed)
                state.white_time_ms = remaining + state.time_control_increment_ms
            else:
                remaining = max(0, state.black_time_ms - elapsed)
                state.black_time_ms = remaining + state.time_control_increment_ms

        san = board.san(move)
        board.push(move)

        state.moves_uci.append(move.uci())
        state.moves_san.append(san)
        state.fen = board.fen()
        state.turn = "white" if board.turn == chess.WHITE else "black"
        state.draw_offer_by = None
        state.last_move_ts_ms = now_ms if len(state.moves_uci) >= 2 else None

        outcome = _detect_board_termination(board)
        if outcome is not None:
            result, reason = outcome
            state.status = "completed"
            state.result = result
            state.termination_reason = reason

    async def make_move(
        self,
        game_id: str,
        user_id: str,
        from_sq: str,
        to_sq: str,
        promotion: str | None = None,
    ) -> tuple[LiveGameState, bool]:
        """Validate and apply a player move. Returns (updated_state, game_just_ended)."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status != "active":
                raise GameActionError("Game is not currently active")

            color = self._player_color(state, user_id)
            if color is None:
                raise GameActionError("You are not a player in this game")
            if color != state.turn:
                raise GameActionError("It is not your turn")

            now_ms = _now_ms()
            if self._apply_timeout_if_expired(state, now_ms):
                await self._finalize_in_db(state)
                await store.save(state)
                return state, True

            uci = f"{from_sq}{to_sq}{promotion or ''}"
            self._push_validated_move(state, uci, now_ms)

            just_ended = state.status in ("completed", "aborted")
            if just_ended:
                await self._finalize_in_db(state)
            await store.save(state)
            return state, just_ended

    def is_ai_turn(self, state: LiveGameState) -> bool:
        """Return True if the active AI game is waiting on Stockfish to move."""
        if not state.is_ai or state.status != "active":
            return False
        if state.turn == "white" and state.white_player is None:
            return True
        return state.turn == "black" and state.black_player is None

    async def play_ai_move(self, game_id: str) -> tuple[LiveGameState, bool] | None:
        """Compute and apply Stockfish's reply if it is currently the AI's turn."""
        pre_state = await self.get_or_hydrate_state(game_id)
        if not self.is_ai_turn(pre_state):
            return None

        level = pre_state.ai_level or 3
        uci_move = await get_ai_engine().choose_move(pre_state.fen, level=level)

        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if not self.is_ai_turn(state):
                return None

            now_ms = _now_ms()
            self._push_validated_move(state, uci_move, now_ms)
            just_ended = state.status in ("completed", "aborted")
            if just_ended:
                await self._finalize_in_db(state)
            await store.save(state)
            return state, just_ended

    async def claim_timeout(self, game_id: str) -> tuple[LiveGameState, bool]:
        """Check whether the active side has flagged on time and finalize if so."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status != "active":
                return state, False
            if self._apply_timeout_if_expired(state, _now_ms()):
                await self._finalize_in_db(state)
                await store.save(state)
                return state, True
            return state, False

    async def resign(self, game_id: str, user_id: str) -> LiveGameState:
        """Resign an active game on behalf of a participating player."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status != "active":
                raise GameActionError("Only active games can be resigned")

            color = self._player_color(state, user_id)
            if color is None:
                raise GameActionError("You are not a player in this game")

            state.status = "completed"
            state.result = "0-1" if color == "white" else "1-0"
            state.termination_reason = "resignation"
            state.draw_offer_by = None
            await self._finalize_in_db(state)
            await store.save(state)
            return state

    async def abort_game(self, game_id: str, user_id: str) -> LiveGameState:
        """Abort a waiting game or active game with fewer than 2 plies played (no Elo change)."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status not in ("waiting", "active"):
                raise GameActionError("Game is already finished")
            if self._player_color(state, user_id) is None:
                raise GameActionError("You are not a player in this game")
            if len(state.moves_uci) >= 2:
                raise GameActionError("Cannot abort after both players have moved; resign instead")

            state.status = "aborted"
            state.result = None
            state.termination_reason = "aborted"
            state.draw_offer_by = None
            await self._finalize_in_db(state)
            await store.save(state)
            return state

    async def offer_draw(self, game_id: str, user_id: str) -> LiveGameState:
        """Record a pending draw offer in an active PvP game."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status != "active":
                raise GameActionError("Only active games allow draw offers")
            if state.is_ai:
                raise GameActionError("Cannot offer a draw to Stockfish")
            if self._player_color(state, user_id) is None:
                raise GameActionError("You are not a player in this game")
            if state.draw_offer_by == user_id:
                raise GameActionError("Draw offer already pending")

            state.draw_offer_by = user_id
            await store.save(state)
            return state

    async def respond_draw(
        self,
        game_id: str,
        user_id: str,
        accept: bool,
    ) -> tuple[LiveGameState, bool]:
        """Accept or decline a pending draw offer from the opponent."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status != "active":
                raise GameActionError("Game is not active")
            if self._player_color(state, user_id) is None:
                raise GameActionError("You are not a player in this game")
            if not state.draw_offer_by or state.draw_offer_by == user_id:
                raise GameActionError("No opponent draw offer to respond to")

            state.draw_offer_by = None
            if accept:
                state.status = "completed"
                state.result = "1/2-1/2"
                state.termination_reason = "draw_agreement"
                await self._finalize_in_db(state)
                await store.save(state)
                return state, True

            await store.save(state)
            return state, False

    async def offer_rematch(self, game_id: str, user_id: str) -> tuple[LiveGameState, str | None]:
        """Offer a rematch. For AI games, creates the swapped-color rematch immediately."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status not in ("completed", "aborted"):
                raise GameActionError("Rematch is only available after the game ends")
            if self._player_color(state, user_id) is None:
                raise GameActionError("Only game participants can request a rematch")

            if state.is_ai:
                new_game_id = await self._create_rematch_in_db(state, user_id)
                return state, new_game_id

            state.rematch_offer_by = user_id
            await store.save(state)
            return state, None

    async def accept_rematch(self, game_id: str, user_id: str) -> str:
        """Accept opponent's rematch offer and create a new active swapped-color PvP game."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status not in ("completed", "aborted"):
                raise GameActionError("Game has not ended yet")
            if self._player_color(state, user_id) is None:
                raise GameActionError("Only game participants can accept a rematch")
            if not state.rematch_offer_by or state.rematch_offer_by == user_id:
                raise GameActionError("No opponent rematch offer pending")

            new_game_id = await self._create_rematch_in_db(state, user_id)
            state.rematch_offer_by = None
            await store.save(state)
            return new_game_id

    async def _create_rematch_in_db(self, prev: LiveGameState, requester_id: str) -> str:
        """Create a swapped-color rematch Game record in PostgreSQL."""
        session_factory = get_session_factory()
        async with session_factory() as db:
            new_white_id = UUID(prev.black_player.id) if prev.black_player else None
            new_black_id = UUID(prev.white_player.id) if prev.white_player else None

            new_game = Game(
                white_player_id=new_white_id,
                black_player_id=new_black_id,
                created_by_id=UUID(requester_id),
                is_ai=prev.is_ai,
                ai_level=prev.ai_level,
                variant=prev.variant,
                time_control_initial_ms=prev.time_control_initial_ms,
                time_control_increment_ms=prev.time_control_increment_ms,
                status="active",
                fen=INITIAL_FEN,
                started_at=datetime.now(UTC),
            )
            db.add(new_game)
            await db.commit()
            await db.refresh(new_game)
            return str(new_game.id)

    async def forfeit_disconnected_player(
        self, game_id: str, user_id: str
    ) -> LiveGameState | None:
        """Forfeit an active PvP game after disconnect grace period expires."""
        store = self._get_store()
        async with store.lock(game_id):
            state = await self.get_or_hydrate_state(game_id)
            if state.status != "active" or state.is_ai:
                return None
            color = self._player_color(state, user_id)
            if color is None:
                return None

            state.status = "completed"
            state.result = "0-1" if color == "white" else "1-0"
            state.termination_reason = "forfeit"
            state.draw_offer_by = None
            await self._finalize_in_db(state)
            await store.save(state)
            return state

    async def list_active_pvp_game_ids_for_user(self, user_id: str) -> list[str]:
        """Return active PvP game IDs where user_id is a participant."""
        try:
            uid = UUID(user_id)
        except ValueError:
            return []

        session_factory = get_session_factory()
        async with session_factory() as db:
            res = await db.execute(
                select(Game.id).where(
                    Game.is_ai.is_(False),
                    Game.status == "active",
                    or_(Game.white_player_id == uid, Game.black_player_id == uid),
                )
            )
            return [str(row[0]) for row in res.all()]

    async def add_chat_message(
        self, game_id: str, user_id: str, username: str, message: str
    ) -> dict[str, str]:
        """Validate and persist a chat message for a game."""
        cleaned = message.strip()
        if not cleaned:
            raise GameActionError("Message cannot be empty")
        if len(cleaned) > 500:
            raise GameActionError("Message must be 500 characters or fewer")

        session_factory = get_session_factory()
        async with session_factory() as db:
            chat = ChatMessage(
                game_id=UUID(game_id),
                user_id=UUID(user_id),
                message=cleaned,
            )
            db.add(chat)
            await db.commit()
            await db.refresh(chat)
            return {
                "id": str(chat.id),
                "game_id": game_id,
                "user_id": user_id,
                "username": username,
                "message": chat.message,
                "created_at": chat.created_at.isoformat(),
            }

    async def get_chat_history(self, game_id: str, limit: int = 50) -> list[dict[str, str]]:
        """Load recent chat messages for a game ordered oldest -> newest."""
        session_factory = get_session_factory()
        async with session_factory() as db:
            res = await db.execute(
                select(ChatMessage)
                .where(ChatMessage.game_id == UUID(game_id))
                .order_by(ChatMessage.created_at.desc())
                .limit(limit)
            )
            messages = list(reversed(res.scalars().all()))
            return [
                {
                    "id": str(msg.id),
                    "game_id": str(msg.game_id),
                    "user_id": str(msg.user_id) if msg.user_id else "",
                    "username": msg.user.username if msg.user else "Player",
                    "message": msg.message,
                    "created_at": msg.created_at.isoformat(),
                }
                for msg in messages
            ]


_game_service = GameService()


def get_game_service() -> GameService:
    """Return the shared GameService instance."""
    return _game_service
