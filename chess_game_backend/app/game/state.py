"""Live chess game state model, Redis persistence, and per-game distributed lock."""

import asyncio
import json
import time
from collections.abc import AsyncIterator, Awaitable
from contextlib import asynccontextmanager
from typing import Any, Literal, cast
from uuid import uuid4

from pydantic import BaseModel, Field
from redis.asyncio import Redis
from redis.exceptions import WatchError

from app.db.models import INITIAL_FEN

LIVE_GAME_TTL_SECONDS = 60 * 60 * 12  # 12 hours


class LivePlayerInfo(BaseModel):
    """Lightweight player metadata embedded in live game snapshots."""

    id: str
    username: str
    elo: int
    rank: str


class RatingChanges(BaseModel):
    """Before/after Elo snapshot emitted when a ranked PvP game finishes."""

    white_before: int
    white_after: int
    black_before: int
    black_after: int


class LiveGameState(BaseModel):
    """Authoritative real-time chess state stored in Redis and broadcast to clients."""

    game_id: str
    fen: str = INITIAL_FEN
    moves_uci: list[str] = Field(default_factory=list)
    moves_san: list[str] = Field(default_factory=list)
    turn: Literal["white", "black"] = "white"
    status: Literal["waiting", "active", "completed", "aborted"] = "waiting"
    result: str | None = None
    termination_reason: str | None = None
    variant: Literal["standard", "ranked"] = "standard"
    is_ai: bool = False
    ai_level: int | None = None

    white_player: LivePlayerInfo | None = None
    black_player: LivePlayerInfo | None = None

    time_control_initial_ms: int = 600_000
    time_control_increment_ms: int = 0
    white_time_ms: int = 600_000
    black_time_ms: int = 600_000
    last_move_ts_ms: int | None = None

    draw_offer_by: str | None = None
    rematch_offer_by: str | None = None
    rating_changes: RatingChanges | None = None

    def clocks_running(self) -> bool:
        """Clocks start ticking once both sides have played their opening move."""
        return (
            self.status == "active"
            and len(self.moves_uci) >= 2
            and self.last_move_ts_ms is not None
        )

    def current_clocks_ms(self, now_ms: int | None = None) -> tuple[int, int]:
        """Return (white_time_ms, black_time_ms) adjusted for elapsed active turn time."""
        w_ms = self.white_time_ms
        b_ms = self.black_time_ms
        if not self.clocks_running() or self.last_move_ts_ms is None:
            return w_ms, b_ms

        current = now_ms if now_ms is not None else int(time.time() * 1000)
        elapsed = max(0, current - self.last_move_ts_ms)
        if self.turn == "white":
            w_ms = max(0, w_ms - elapsed)
        else:
            b_ms = max(0, b_ms - elapsed)
        return w_ms, b_ms

    def to_client_payload(self, now_ms: int | None = None) -> dict[str, Any]:
        """Serialize snapshot with server timestamp and live-adjusted clocks."""
        ts_ms = now_ms if now_ms is not None else int(time.time() * 1000)
        w_ms, b_ms = self.current_clocks_ms(ts_ms)
        payload = self.model_dump(mode="json")
        payload["white_time_ms"] = w_ms
        payload["black_time_ms"] = b_ms
        payload["clocks_running"] = self.clocks_running()
        payload["server_ts_ms"] = ts_ms
        payload["last_move"] = self.moves_uci[-1] if self.moves_uci else None
        return payload


class GameStateStore:
    """Redis persistence and atomic locking for live games."""

    def __init__(self, redis_client: Redis) -> None:
        self._redis = redis_client

    @staticmethod
    def _game_key(game_id: str) -> str:
        return f"game:live:{game_id}"

    @staticmethod
    def _lock_key(game_id: str) -> str:
        return f"lock:game:{game_id}"

    async def get(self, game_id: str) -> LiveGameState | None:
        """Load LiveGameState from Redis if present."""
        raw = await cast(Awaitable[str | None], self._redis.get(self._game_key(game_id)))
        if not raw:
            return None
        return LiveGameState.model_validate(json.loads(raw))

    async def save(self, state: LiveGameState) -> None:
        """Persist LiveGameState to Redis with TTL."""
        await cast(
            Awaitable[bool | None],
            self._redis.set(
                self._game_key(state.game_id),
                state.model_dump_json(),
                ex=LIVE_GAME_TTL_SECONDS,
            ),
        )

    async def delete(self, game_id: str) -> None:
        """Remove a live game key from Redis."""
        await cast(Awaitable[int], self._redis.delete(self._game_key(game_id)))

    @asynccontextmanager
    async def lock(
        self,
        game_id: str,
        *,
        ttl_ms: int = 4000,
        acquire_timeout_s: float = 3.0,
    ) -> AsyncIterator[None]:
        """Acquire a per-game distributed Redis lock and release it atomically."""
        key = self._lock_key(game_id)
        token = uuid4().hex
        deadline = time.monotonic() + acquire_timeout_s

        acquired = False
        while time.monotonic() < deadline:
            res = await cast(
                Awaitable[bool | None],
                self._redis.set(key, token, nx=True, px=ttl_ms),
            )
            if res:
                acquired = True
                break
            await asyncio.sleep(0.02)

        if not acquired:
            raise TimeoutError(f"Could not acquire lock for game {game_id}")

        try:
            yield
        finally:
            await self._release_lock(key, token)

    async def _release_lock(self, key: str, token: str) -> None:
        """Release lock only if we still own the token (WATCH/MULTI works on Redis & FakeRedis)."""
        async with self._redis.pipeline() as pipe:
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
