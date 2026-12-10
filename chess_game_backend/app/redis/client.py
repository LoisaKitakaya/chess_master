"""Redis client and multi-tab safe presence tracking."""

from collections.abc import Awaitable
from typing import Any, cast

from redis.asyncio import Redis

from app.core.config import get_settings

_redis_client: Redis | None = None


def get_redis() -> Redis:
    """Return the shared async Redis client, initializing lazily if needed."""
    global _redis_client
    if _redis_client is None:
        settings = get_settings()
        _redis_client = Redis.from_url(settings.redis_url, decode_responses=True)
    return _redis_client


def set_redis(client: Redis | None) -> None:
    """Override the Redis client (primarily for tests)."""
    global _redis_client
    _redis_client = client


async def close_redis() -> None:
    """Close the shared async Redis client cleanly on shutdown."""
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None


class PresenceStore:
    """Track active WebSocket SIDs per user using Redis Sets (multi-tab safe)."""

    def __init__(self, redis_client: Redis, ttl_seconds: int = 3600) -> None:
        self._redis = redis_client
        self._ttl = ttl_seconds

    @staticmethod
    def _user_sids_key(user_id: str) -> str:
        return f"user:{user_id}:sids"

    @staticmethod
    def _sid_user_key(sid: str) -> str:
        return f"sid:{sid}:user"

    async def register_connection(self, user_id: str, sid: str) -> None:
        """Associate a Socket.IO SID with a user without overwriting other active tabs."""
        user_key = self._user_sids_key(user_id)
        sid_key = self._sid_user_key(sid)
        pipe = self._redis.pipeline()
        pipe.sadd(user_key, sid)
        pipe.expire(user_key, self._ttl)
        pipe.set(sid_key, user_id, ex=self._ttl)
        await pipe.execute()

    async def refresh_connection(self, user_id: str, sid: str) -> None:
        """Refresh TTLs on heartbeat so long games never drop presence."""
        pipe = self._redis.pipeline()
        pipe.expire(self._user_sids_key(user_id), self._ttl)
        pipe.expire(self._sid_user_key(sid), self._ttl)
        await pipe.execute()

    async def unregister_connection(self, sid: str) -> tuple[str | None, int]:
        """Remove a SID and return (user_id, remaining_active_sids_count)."""
        sid_key = self._sid_user_key(sid)
        user_id = await cast(Awaitable[str | None], self._redis.get(sid_key))
        await cast(Awaitable[int], self._redis.delete(sid_key))
        if not user_id:
            return None, 0

        user_key = self._user_sids_key(user_id)
        pipe = self._redis.pipeline()
        pipe.srem(user_key, sid)
        pipe.scard(user_key)
        results: list[Any] = await pipe.execute()
        remaining = int(results[1])
        return user_id, remaining

    async def is_user_online(self, user_id: str) -> bool:
        """Return True if the user has at least one active WebSocket connection."""
        count = await cast(Awaitable[int], self._redis.scard(self._user_sids_key(user_id)))
        return count > 0
