"""Redis-backed quick-play matchmaking queue with Elo-aware pairing."""

import asyncio
import json
import random
import time
from collections.abc import AsyncIterator, Awaitable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal, cast
from uuid import UUID, uuid4

from redis.asyncio import Redis
from redis.exceptions import WatchError
from sqlalchemy import select

from app.db.base import get_session_factory
from app.db.models import INITIAL_FEN, Game, User
from app.game.service import GameActionError, get_game_service
from app.redis.client import get_redis

QUEUE_ENTRY_TTL_SECONDS = 600


@dataclass(frozen=True)
class QueueEntry:
    """Serialized waiting player inside a matchmaking time-control pool."""

    user_id: str
    username: str
    elo: int
    queued_at_ms: int


@dataclass(frozen=True)
class MatchResult:
    """Outcome returned when a player enters a matchmaking pool."""

    matched: bool
    game_id: str | None = None
    white_user_id: str | None = None
    black_user_id: str | None = None
    white_username: str | None = None
    black_username: str | None = None


class MatchmakingService:
    """Manages Redis matchmaking pools keyed by (variant, initial_ms, increment_ms)."""

    def __init__(self, redis_client: Redis | None = None) -> None:
        self._redis_override = redis_client

    def _redis(self) -> Redis:
        return self._redis_override if self._redis_override is not None else get_redis()

    @staticmethod
    def _pool_key(variant: str, initial_ms: int, increment_ms: int) -> str:
        return f"mm:pool:{variant}:{initial_ms}:{increment_ms}"

    @staticmethod
    def _user_pool_key(user_id: str) -> str:
        return f"mm:user:{user_id}"

    @staticmethod
    def _lock_key(pool_key: str) -> str:
        return f"mm:lock:{pool_key}"

    @asynccontextmanager
    async def _lock_pool(self, pool_key: str) -> AsyncIterator[None]:
        redis_client = self._redis()
        key = self._lock_key(pool_key)
        token = uuid4().hex
        deadline = time.monotonic() + 3.0
        acquired = False
        while time.monotonic() < deadline:
            res = await cast(
                Awaitable[bool | None],
                redis_client.set(key, token, nx=True, px=3000),
            )
            if res:
                acquired = True
                break
            await asyncio.sleep(0.02)

        if not acquired:
            raise TimeoutError("Matchmaking pool busy, please retry")

        try:
            yield
        finally:
            async with redis_client.pipeline() as pipe:
                typed_pipe = cast(Any, pipe)
                try:
                    await typed_pipe.watch(key)
                    current = await cast(Awaitable[str | None], typed_pipe.get(key))
                    if current == token:
                        typed_pipe.multi()
                        typed_pipe.delete(key)
                        await typed_pipe.execute()
                    else:
                        await typed_pipe.unwatch()
                except WatchError:
                    pass

    @staticmethod
    def _is_compatible(
        variant: str,
        seeker_elo: int,
        candidate: QueueEntry,
        now_ms: int,
    ) -> bool:
        if variant == "standard":
            return True
        wait_seconds = max(0.0, (now_ms - candidate.queued_at_ms) / 1000.0)
        elo_diff = abs(seeker_elo - candidate.elo)
        if wait_seconds >= 30.0:
            return True
        if wait_seconds >= 15.0:
            return elo_diff <= 600
        return elo_diff <= 250

    async def cancel(self, user_id: str) -> bool:
        """Remove a player from any active matchmaking pool."""
        redis_client = self._redis()
        user_key = self._user_pool_key(user_id)
        pool_key = await cast(Awaitable[str | None], redis_client.get(user_key))
        await cast(Awaitable[int], redis_client.delete(user_key))
        if not pool_key:
            return False
        removed = await cast(Awaitable[int], redis_client.hdel(pool_key, user_id))
        return removed > 0

    async def enqueue_or_match(
        self,
        user_id: str,
        variant: Literal["standard", "ranked"],
        time_control_initial_ms: int,
        time_control_increment_ms: int,
    ) -> MatchResult:
        """Pair with an eligible waiting opponent or enqueue into the target pool."""
        if not (30_000 <= time_control_initial_ms <= 3_600_000):
            raise GameActionError("Invalid initial time control")
        if not (0 <= time_control_increment_ms <= 60_000):
            raise GameActionError("Invalid time increment")

        session_factory = get_session_factory()
        async with session_factory() as db:
            user_res = await db.execute(select(User).where(User.id == UUID(user_id)))
            seeker = user_res.scalar_one_or_none()
            if seeker is None:
                raise GameActionError("Player account not found")
            if seeker.is_guest and variant == "ranked":
                raise GameActionError("Create a free account to play Ranked matchmaking.")
            seeker_username = seeker.username
            seeker_elo = seeker.elo

        # Ensure player isn't lingering in another pool
        await self.cancel(user_id)

        pool_key = self._pool_key(variant, time_control_initial_ms, time_control_increment_ms)
        redis_client = self._redis()
        now_ms = int(time.time() * 1000)

        matched_opponent: QueueEntry | None = None
        async with self._lock_pool(pool_key):
            raw_entries = await cast(
                Awaitable[dict[str, str]],
                redis_client.hgetall(pool_key),
            )
            stale_ids: list[str] = []
            candidates: list[QueueEntry] = []
            for uid, payload_str in raw_entries.items():
                if uid == user_id:
                    continue
                try:
                    parsed = json.loads(payload_str)
                    entry = QueueEntry(
                        user_id=str(parsed["user_id"]),
                        username=str(parsed["username"]),
                        elo=int(parsed["elo"]),
                        queued_at_ms=int(parsed["queued_at_ms"]),
                    )
                except (KeyError, ValueError, TypeError):
                    stale_ids.append(uid)
                    continue

                if now_ms - entry.queued_at_ms > QUEUE_ENTRY_TTL_SECONDS * 1000:
                    stale_ids.append(uid)
                    continue
                if self._is_compatible(variant, seeker_elo, entry, now_ms):
                    candidates.append(entry)

            if stale_ids:
                await cast(Awaitable[int], redis_client.hdel(pool_key, *stale_ids))

            if candidates:
                candidates.sort(key=lambda c: (abs(c.elo - seeker_elo), c.queued_at_ms))
                matched_opponent = candidates[0]
                await cast(
                    Awaitable[int],
                    redis_client.hdel(pool_key, matched_opponent.user_id),
                )
                await cast(
                    Awaitable[int],
                    redis_client.delete(self._user_pool_key(matched_opponent.user_id)),
                )
            else:
                new_entry = json.dumps(
                    {
                        "user_id": user_id,
                        "username": seeker_username,
                        "elo": seeker_elo,
                        "queued_at_ms": now_ms,
                    }
                )
                pipe = redis_client.pipeline()
                pipe.hset(pool_key, user_id, new_entry)
                pipe.expire(pool_key, QUEUE_ENTRY_TTL_SECONDS)
                pipe.set(self._user_pool_key(user_id), pool_key, ex=QUEUE_ENTRY_TTL_SECONDS)
                await pipe.execute()
                return MatchResult(matched=False)

        assert matched_opponent is not None
        players = [
            (user_id, seeker_username),
            (matched_opponent.user_id, matched_opponent.username),
        ]
        random.shuffle(players)
        (white_id, white_name), (black_id, black_name) = players

        async with session_factory() as db:
            game = Game(
                white_player_id=UUID(white_id),
                black_player_id=UUID(black_id),
                created_by_id=UUID(white_id),
                is_ai=False,
                variant=variant,
                time_control_initial_ms=time_control_initial_ms,
                time_control_increment_ms=time_control_increment_ms,
                status="active",
                fen=INITIAL_FEN,
                started_at=datetime.now(UTC),
            )
            db.add(game)
            await db.commit()
            await db.refresh(game)
            await get_game_service().sync_player_joined(game)
            game_id = str(game.id)

        return MatchResult(
            matched=True,
            game_id=game_id,
            white_user_id=white_id,
            black_user_id=black_id,
            white_username=white_name,
            black_username=black_name,
        )


_matchmaking_service = MatchmakingService()


def get_matchmaking_service() -> MatchmakingService:
    """Return shared MatchmakingService singleton."""
    return _matchmaking_service
