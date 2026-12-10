"""Pytest fixtures providing isolated async SQLite DB and FakeRedis."""

import os

os.environ.setdefault("SECRET_KEY", "test-secret-key-at-least-32-characters-long!")
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/15")

from collections.abc import AsyncIterator

import fakeredis.aioredis
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import get_settings
from app.db.base import Base, configure_database, dispose_database
from app.main import create_fastapi_app
from app.redis.client import set_redis


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    """Yield an AsyncClient wired to a fresh in-memory SQLite DB and FakeRedis."""
    get_settings.cache_clear()
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    configure_database(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    set_redis(fake_redis)

    fastapi_app = create_fastapi_app()
    transport = ASGITransport(app=fastapi_app)
    async with AsyncClient(transport=transport, base_url="http://test") as async_client:
        yield async_client

    await fake_redis.aclose()
    set_redis(None)
    await dispose_database()
