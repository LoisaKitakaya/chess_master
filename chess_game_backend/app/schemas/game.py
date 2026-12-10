"""Chess game request and response schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PlayerRef(BaseModel):
    """Compact player reference attached to game listings."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    elo: int
    rank: str


class CreatePvpGameRequest(BaseModel):
    """Create a new PvP lobby game."""

    variant: Literal["standard", "ranked"] = "standard"
    time_control_initial_ms: int = Field(default=600_000, ge=30_000, le=3_600_000)
    time_control_increment_ms: int = Field(default=0, ge=0, le=60_000)
    color_preference: Literal["white", "black", "random"] = "white"


class CreateAiGameRequest(BaseModel):
    """Create a new player-vs-computer game."""

    variant: Literal["standard"] = "standard"
    ai_level: int = Field(default=3, ge=1, le=8)
    time_control_initial_ms: int = Field(default=600_000, ge=60_000, le=3_600_000)
    time_control_increment_ms: int = Field(default=0, ge=0, le=60_000)
    color_preference: Literal["white", "black", "random"] = "white"


class GameSummary(BaseModel):
    """Game record returned in lobbies, match history, and game detail views."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    white_player: PlayerRef | None
    black_player: PlayerRef | None
    is_ai: bool
    ai_level: int | None
    variant: str
    time_control_initial_ms: int
    time_control_increment_ms: int
    status: str
    result: str | None
    termination_reason: str | None
    fen: str
    pgn: str
    white_elo_before: int | None = None
    white_elo_after: int | None = None
    black_elo_before: int | None = None
    black_elo_after: int | None = None
    created_at: datetime
    started_at: datetime | None
    ended_at: datetime | None
