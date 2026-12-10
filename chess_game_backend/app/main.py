"""FastAPI + python-socketio ASGI application entrypoint."""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Any

import socketio
from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.db.base import dispose_database, get_engine
from app.game.ai_engine import shutdown_ai_engine
from app.realtime.server import create_socketio_server
from app.redis.client import close_redis, get_redis

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Manage startup logging and clean resource teardown on shutdown."""
    settings = get_settings()
    configure_logging(debug=settings.debug)
    logger.info("Starting %s in %s mode", settings.app_name, settings.environment)
    yield
    await shutdown_ai_engine()
    await close_redis()
    await dispose_database()
    logger.info("Shutdown complete")


def create_fastapi_app() -> FastAPI:
    """Build the FastAPI application with CORS, health checks, and API v1 routes."""
    settings = get_settings()
    fastapi_app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        debug=settings.debug,
        lifespan=lifespan,
    )

    fastapi_app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @fastapi_app.middleware("http")
    async def add_security_headers(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        return response

    @fastapi_app.get("/health", tags=["health"])
    async def health() -> dict[str, str]:
        """Liveness probe."""
        return {"status": "ok"}

    @fastapi_app.get("/ready", tags=["health"])
    async def ready() -> JSONResponse:
        """Readiness probe verifying PostgreSQL and Redis connectivity."""
        checks: dict[str, str] = {}
        ok = True

        try:
            async with get_engine().connect() as conn:
                await conn.execute(text("SELECT 1"))
            checks["database"] = "ok"
        except Exception as exc:
            logger.exception("Database readiness check failed")
            checks["database"] = f"error: {type(exc).__name__}"
            ok = False

        try:
            redis_client = get_redis()
            pong: Any = await redis_client.ping()
            checks["redis"] = "ok" if pong else "error"
            if not pong:
                ok = False
        except Exception as exc:
            logger.exception("Redis readiness check failed")
            checks["redis"] = f"error: {type(exc).__name__}"
            ok = False

        return JSONResponse(
            status_code=status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "ready" if ok else "degraded", "checks": checks},
        )

    fastapi_app.include_router(api_router)
    return fastapi_app


def create_asgi_app(*, use_redis_manager: bool = True) -> socketio.ASGIApp:
    """Combine FastAPI and Socket.IO into a single ASGI application."""
    fastapi_app = create_fastapi_app()
    sio = create_socketio_server(use_redis_manager=use_redis_manager)
    return socketio.ASGIApp(sio, other_asgi_app=fastapi_app)


# Default ASGI entrypoint for `uvicorn app.main:app`
app = create_asgi_app(use_redis_manager=get_settings().environment != "test")
