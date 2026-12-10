"""Redis-backed fixed-window rate limiter dependency for FastAPI routes."""

from collections.abc import Awaitable, Callable, Coroutine
from typing import Any, cast

from fastapi import HTTPException, Request, status

from app.redis.client import get_redis


def _client_identifier(request: Request) -> str:
    """Resolve client IP honoring X-Forwarded-For behind reverse proxies (Railway/Traefik)."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def rate_limit(
    scope: str,
    *,
    max_requests: int,
    window_seconds: int = 60,
) -> Callable[[Request], Coroutine[Any, Any, None]]:
    """Create a FastAPI dependency enforcing `max_requests` per `window_seconds` per IP."""

    async def _enforce(request: Request) -> None:
        client_id = _client_identifier(request)
        key = f"rl:{scope}:{client_id}"
        redis_client = get_redis()

        count = await cast(Awaitable[int], redis_client.incr(key))
        if count == 1:
            await cast(Awaitable[bool], redis_client.expire(key, window_seconds))

        if count > max_requests:
            ttl = await cast(Awaitable[int], redis_client.ttl(key))
            retry_after = max(1, ttl if ttl and ttl > 0 else window_seconds)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please slow down and try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )

    return _enforce
