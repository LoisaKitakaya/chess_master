"""Phase 0 tests covering health, auth, stats, lobby CRUD, and Redis presence."""

import fakeredis.aioredis
import pytest
from httpx import AsyncClient

from app.redis.client import PresenceStore


@pytest.mark.asyncio
async def test_health_and_ready(client: AsyncClient) -> None:
    health_res = await client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json() == {"status": "ok"}

    ready_res = await client.get("/ready")
    assert ready_res.status_code == 200
    assert ready_res.json()["status"] == "ready"
    assert ready_res.json()["checks"] == {"database": "ok", "redis": "ok"}


@pytest.mark.asyncio
async def test_register_login_me_and_stats(client: AsyncClient) -> None:
    register_res = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "magnus_test",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
        },
    )
    assert register_res.status_code == 201
    body = register_res.json()
    assert body["user"]["username"] == "magnus_test"
    assert body["user"]["elo"] == 1200
    assert body["user"]["rank"] == "Intermediate"
    token = body["access_token"]
    user_id = body["user"]["id"]

    # Duplicate username rejected (case-insensitive)
    dup_res = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "MAGNUS_TEST",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
        },
    )
    assert dup_res.status_code == 409

    # Login succeeds
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"username": "magnus_test", "password": "StrongPassword123"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["id"] == user_id

    # /me requires valid token
    unauth_res = await client.get("/api/v1/auth/me")
    assert unauth_res.status_code == 401

    me_res = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["username"] == "magnus_test"

    # Stats & leaderboard
    stats_res = await client.get(f"/api/v1/users/{user_id}/stats")
    assert stats_res.status_code == 200
    assert stats_res.json()["total_games_played"] == 0
    assert stats_res.json()["general_win_rate"] == 0.0

    lb_res = await client.get("/api/v1/users/leaderboard")
    assert lb_res.status_code == 200
    assert len(lb_res.json()) == 1


@pytest.mark.asyncio
async def test_pvp_and_ai_lobby_lifecycle(client: AsyncClient) -> None:
    p1 = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "player_one",
            "password": "Password123!",
            "confirm_password": "Password123!",
        },
    )
    p2 = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "player_two",
            "password": "Password123!",
            "confirm_password": "Password123!",
        },
    )
    h1 = {"Authorization": f"Bearer {p1.json()['access_token']}"}
    h2 = {"Authorization": f"Bearer {p2.json()['access_token']}"}

    # Create PvP game
    create_res = await client.post(
        "/api/v1/games/pvp",
        json={"variant": "ranked", "color_preference": "white"},
        headers=h1,
    )
    assert create_res.status_code == 201
    game = create_res.json()
    assert game["status"] == "waiting"
    assert game["white_player"]["username"] == "player_one"
    assert game["black_player"] is None

    # Appears in active lobby
    active_res = await client.get("/api/v1/games/active")
    assert active_res.status_code == 200
    assert len(active_res.json()) == 1

    # Player 2 joins
    join_res = await client.post(f"/api/v1/games/{game['id']}/join", headers=h2)
    assert join_res.status_code == 200
    joined = join_res.json()
    assert joined["status"] == "active"
    assert joined["black_player"]["username"] == "player_two"

    # Create AI game
    ai_res = await client.post(
        "/api/v1/games/ai",
        json={"ai_level": 4, "color_preference": "white"},
        headers=h1,
    )
    assert ai_res.status_code == 201
    assert ai_res.json()["is_ai"] is True
    assert ai_res.json()["status"] == "active"

    my_ai = await client.get("/api/v1/games/me/ai/active", headers=h1)
    assert my_ai.status_code == 200
    assert len(my_ai.json()) == 1


@pytest.mark.asyncio
async def test_multi_tab_presence_store() -> None:
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    store = PresenceStore(fake_redis, ttl_seconds=120)

    await store.register_connection("user-1", "sid-tab-1")
    await store.register_connection("user-1", "sid-tab-2")
    assert await store.is_user_online("user-1") is True

    # Closing first tab does NOT mark user offline
    uid, remaining = await store.unregister_connection("sid-tab-1")
    assert uid == "user-1"
    assert remaining == 1
    assert await store.is_user_online("user-1") is True

    # Closing last tab marks user offline
    uid, remaining = await store.unregister_connection("sid-tab-2")
    assert uid == "user-1"
    assert remaining == 0
    assert await store.is_user_online("user-1") is False

    await fake_redis.aclose()
