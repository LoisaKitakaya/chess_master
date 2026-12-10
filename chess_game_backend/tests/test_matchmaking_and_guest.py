"""Phase 2 tests: guest accounts, account upgrade, ranked guardrails, and matchmaking."""

import pytest
from httpx import AsyncClient

from app.game.matchmaking import MatchmakingService
from app.game.service import GameActionError


@pytest.mark.asyncio
async def test_guest_lifecycle_guardrails_and_upgrade(client: AsyncClient) -> None:
    guest_res = await client.post("/api/v1/auth/guest")
    assert guest_res.status_code == 201
    guest_body = guest_res.json()
    assert guest_body["user"]["is_guest"] is True
    assert guest_body["user"]["username"].startswith("Guest_")
    guest_id = guest_body["user"]["id"]
    guest_headers = {"Authorization": f"Bearer {guest_body['access_token']}"}

    # Guests are excluded from leaderboard
    lb = (await client.get("/api/v1/users/leaderboard")).json()
    assert all(p["id"] != guest_id for p in lb)

    # Guests can play AI and Standard PvP
    ai_res = await client.post(
        "/api/v1/games/ai",
        json={"ai_level": 2, "color_preference": "white"},
        headers=guest_headers,
    )
    assert ai_res.status_code == 201

    std_res = await client.post(
        "/api/v1/games/pvp",
        json={"variant": "standard", "color_preference": "white"},
        headers=guest_headers,
    )
    assert std_res.status_code == 201

    # Guests cannot create Ranked PvP
    ranked_res = await client.post(
        "/api/v1/games/pvp",
        json={"variant": "ranked", "color_preference": "white"},
        headers=guest_headers,
    )
    assert ranked_res.status_code == 403

    # Upgrade guest to a permanent account
    upgrade_res = await client.post(
        "/api/v1/auth/upgrade",
        json={
            "username": "upgraded_hero",
            "password": "NewPassword123!",
            "confirm_password": "NewPassword123!",
        },
        headers=guest_headers,
    )
    assert upgrade_res.status_code == 200
    upgraded = upgrade_res.json()
    assert upgraded["user"]["id"] == guest_id
    assert upgraded["user"]["username"] == "upgraded_hero"
    assert upgraded["user"]["is_guest"] is False

    # Now appears on leaderboard and can log in normally
    lb_after = (await client.get("/api/v1/users/leaderboard")).json()
    assert any(p["id"] == guest_id for p in lb_after)

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"username": "upgraded_hero", "password": "NewPassword123!"},
    )
    assert login_res.status_code == 200

    # Can now create Ranked PvP
    ranked_ok = await client.post(
        "/api/v1/games/pvp",
        json={"variant": "ranked", "color_preference": "white"},
        headers={"Authorization": f"Bearer {upgraded['access_token']}"},
    )
    assert ranked_ok.status_code == 201


@pytest.mark.asyncio
async def test_matchmaking_queue_pairing_cancel_and_guardrails(client: AsyncClient) -> None:
    p1 = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "username": "blitz_alpha",
                "password": "StrongPassword123",
                "confirm_password": "StrongPassword123",
            },
        )
    ).json()
    p2 = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "username": "blitz_beta",
                "password": "StrongPassword123",
                "confirm_password": "StrongPassword123",
            },
        )
    ).json()
    guest = (await client.post("/api/v1/auth/guest")).json()

    mm = MatchmakingService()

    # Guest blocked from ranked queue
    with pytest.raises(GameActionError, match="Ranked"):
        await mm.enqueue_or_match(guest["user"]["id"], "ranked", 180_000, 2_000)

    # First player enters queue -> waits
    r1 = await mm.enqueue_or_match(p1["user"]["id"], "ranked", 180_000, 2_000)
    assert r1.matched is False

    # Same player re-queuing never self-matches
    r1_again = await mm.enqueue_or_match(p1["user"]["id"], "ranked", 180_000, 2_000)
    assert r1_again.matched is False

    # Cancel removes player cleanly
    assert await mm.cancel(p1["user"]["id"]) is True
    assert await mm.cancel(p1["user"]["id"]) is False

    # Re-queue p1, then p2 joins same pool -> instant match!
    assert (await mm.enqueue_or_match(p1["user"]["id"], "ranked", 180_000, 2_000)).matched is False
    r2 = await mm.enqueue_or_match(p2["user"]["id"], "ranked", 180_000, 2_000)
    assert r2.matched is True
    assert r2.game_id is not None
    assert {r2.white_user_id, r2.black_user_id} == {p1["user"]["id"], p2["user"]["id"]}

    # Verify matched game exists and is active via REST
    game_res = await client.get(f"/api/v1/games/{r2.game_id}")
    assert game_res.status_code == 200
    game_data = game_res.json()
    assert game_data["status"] == "active"
    assert game_data["variant"] == "ranked"
    assert game_data["time_control_initial_ms"] == 180_000
    assert game_data["time_control_increment_ms"] == 2_000
