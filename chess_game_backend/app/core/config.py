"""Application configuration loaded via pydantic-settings."""

from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application settings with fail-fast validation."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Chess Master API"
    environment: str = Field(default="development")
    debug: bool = Field(default=False)

    # Security & JWT
    secret_key: str = Field(min_length=32)
    jwt_algorithm: str = Field(default="HS256")
    jwt_issuer: str = Field(default="chess-master")
    jwt_audience: str = Field(default="chess-master-web")
    access_token_expire_minutes: int = Field(default=60 * 24, ge=5)

    # CORS / Frontend
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    # Data stores
    database_url: str = Field(
        default="postgresql+asyncpg://chess:chess@localhost:5432/chess_master"
    )
    redis_url: str = Field(default="redis://localhost:6379/0")

    # Chess Engine (Stockfish)
    stockfish_path: str = Field(default="/usr/games/stockfish")

    # Presence TTL (seconds)
    presence_ttl_seconds: int = Field(default=3600, ge=60)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> list[str]:
        """Accept comma-separated or space-separated CORS origin strings or lists."""
        if isinstance(value, list):
            return [str(origin).strip() for origin in value if str(origin).strip()]
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            if "," in raw:
                return [item.strip() for item in raw.split(",") if item.strip()]
            return [item.strip() for item in raw.split() if item.strip()]
        raise ValueError("CORS_ORIGINS must be a string or list of strings")

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        """Fail fast on insecure defaults when ENVIRONMENT=production."""
        if self.environment.lower() == "production":
            lowered_secret = self.secret_key.lower()
            if "replace-this" in lowered_secret or "dev-only" in lowered_secret:
                raise ValueError("SECRET_KEY must be replaced with a secure value in production")
            if "*" in self.cors_origins:
                raise ValueError("Wildcard '*' CORS_ORIGINS is not allowed in production")
            if self.debug:
                raise ValueError("DEBUG must be false in production")
        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached settings singleton."""
    return Settings()  # type: ignore[call-arg]
