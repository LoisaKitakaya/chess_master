"""Phase 3 tests: security response headers, Redis rate limiting, and prod guardrails."""

import pytest
from httpx import AsyncClient
from pydantic import ValidationError

from app.core.config import Settings


@pytest.mark.asyncio
async def test_security_headers_present(client: AsyncClient) -> None:
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "camera=()" in (res.headers.get("permissions-policy") or "")


@pytest.mark.asyncio
async def test_auth_rate_limiting_returns_429(client: AsyncClient) -> None:
    headers = {"X-Forwarded-For": "203.0.113.42"}
    for _ in range(15):
        res = await client.post(
            "/api/v1/auth/login",
            json={"username": "nobody", "password": "wrongpassword"},
            headers=headers,
        )
        assert res.status_code == 401

    throttled = await client.post(
        "/api/v1/auth/login",
        json={"username": "nobody", "password": "wrongpassword"},
        headers=headers,
    )
    assert throttled.status_code == 429
    assert int(throttled.headers.get("retry-after", "0")) >= 1


def test_production_config_rejects_insecure_defaults() -> None:
    with pytest.raises(ValidationError, match="SECRET_KEY"):
        Settings(
            environment="production",
            secret_key="dev-only-secret-key-please-override-in-production-32chars",
            cors_origins=["https://chess.example.com"],
            debug=False,
        )

    with pytest.raises(ValidationError, match="Wildcard"):
        Settings(
            environment="production",
            secret_key="a" * 40,
            cors_origins=["*"],
            debug=False,
        )
