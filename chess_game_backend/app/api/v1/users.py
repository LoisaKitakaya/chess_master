"""Player profile, leaderboard, and game statistics endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db_session
from app.db.models import Game, User
from app.schemas.auth import UserSummary
from app.schemas.user import UserStatsResponse

router = APIRouter(prefix="/users", tags=["users"])


def _is_user_win(game: Game, user_id: UUID) -> bool:
    if game.result == "1-0" and game.white_player_id == user_id:
        return True
    return bool(game.result == "0-1" and game.black_player_id == user_id)


def _win_rate(wins: int, total: int) -> float:
    if total == 0:
        return 0.0
    return round((wins / total) * 100.0, 2)


@router.get("/leaderboard", response_model=list[UserSummary])
async def get_leaderboard(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db_session),
) -> list[UserSummary]:
    """Return players ordered by Elo rating descending."""
    stmt = (
        select(User)
        .where(User.is_guest.is_(False))
        .order_by(User.elo.desc(), User.wins.desc(), User.username.asc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(stmt)
    users = result.scalars().all()
    return [UserSummary.model_validate(user) for user in users]


@router.get("/{user_id}", response_model=UserSummary)
async def get_user_profile(
    user_id: UUID,
    db: AsyncSession = Depends(get_db_session),
) -> UserSummary:
    """Return public profile for a single player."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")
    return UserSummary.model_validate(user)


@router.get("/{user_id}/stats", response_model=UserStatsResponse)
async def get_user_stats(
    user_id: UUID,
    db: AsyncSession = Depends(get_db_session),
) -> UserStatsResponse:
    """Return combined player summary, game counts, and win-rate breakdowns."""
    user_result = await db.execute(select(User).where(User.id == user_id))
    user = user_result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found")

    games_result = await db.execute(
        select(Game).where(
            Game.status == "completed",
            or_(Game.white_player_id == user_id, Game.black_player_id == user_id),
        )
    )
    completed_games = games_result.scalars().all()

    total_games = len(completed_games)
    standard_games = [g for g in completed_games if g.variant == "standard"]
    ranked_games = [g for g in completed_games if g.variant == "ranked"]

    total_wins = sum(1 for g in completed_games if _is_user_win(g, user_id))
    standard_wins = sum(1 for g in standard_games if _is_user_win(g, user_id))
    ranked_wins = sum(1 for g in ranked_games if _is_user_win(g, user_id))

    return UserStatsResponse(
        user=UserSummary.model_validate(user),
        total_games_played=total_games,
        total_standard_games_played=len(standard_games),
        total_ranked_games_played=len(ranked_games),
        general_win_rate=_win_rate(total_wins, total_games),
        standard_win_rate=_win_rate(standard_wins, len(standard_games)),
        ranked_win_rate=_win_rate(ranked_wins, len(ranked_games)),
    )
