"""User profile and aggregated statistics schemas."""

from pydantic import BaseModel

from app.schemas.auth import UserSummary


class UserStatsResponse(BaseModel):
    """Combined win-rate and game-count breakdown for profile & analytics views."""

    user: UserSummary
    total_games_played: int
    total_standard_games_played: int
    total_ranked_games_played: int
    general_win_rate: float
    standard_win_rate: float
    ranked_win_rate: float
