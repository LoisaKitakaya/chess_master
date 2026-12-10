"""Authentication request and response schemas."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class RegisterRequest(BaseModel):
    """Payload for registering a new player account."""

    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def passwords_match(self) -> "RegisterRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class LoginRequest(BaseModel):
    """Payload for logging into an existing player account."""

    username: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=128)


class UpgradeGuestRequest(RegisterRequest):
    """Payload for converting an ephemeral guest account into a registered account."""


class UserSummary(BaseModel):
    """Public player summary returned in auth, leaderboard, and game cards."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    is_guest: bool = False
    elo: int
    rank: str
    wins: int
    draws: int
    losses: int


class AuthTokenResponse(BaseModel):
    """Token + user payload returned on successful login or registration."""

    access_token: str
    token_type: str = "bearer"
    user: UserSummary
