"""Game lobby, creation, joining, and match history endpoints."""

import random
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user
from app.core.rate_limit import rate_limit
from app.db.base import get_db_session
from app.db.models import Game, User
from app.game.service import get_game_service
from app.realtime.server import get_socketio
from app.schemas.game import CreateAiGameRequest, CreatePvpGameRequest, GameSummary

router = APIRouter(prefix="/games", tags=["games"])


def _assign_creator_color(preference: str) -> str:
    if preference == "random":
        return random.choice(["white", "black"])
    return preference


@router.get("/active", response_model=list[GameSummary])
async def list_active_pvp_games(
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db_session),
) -> list[GameSummary]:
    """List waiting and active PvP games for the PvP lobby."""
    stmt = (
        select(Game)
        .where(Game.is_ai.is_(False), Game.status.in_(["waiting", "active"]))
        .order_by(Game.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    return [GameSummary.model_validate(game) for game in result.scalars().all()]


@router.get("/ended", response_model=list[GameSummary])
async def list_ended_games(
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db_session),
) -> list[GameSummary]:
    """List recent completed games globally for match history."""
    stmt = (
        select(Game)
        .where(Game.status == "completed")
        .order_by(Game.ended_at.desc(), Game.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    return [GameSummary.model_validate(game) for game in result.scalars().all()]


@router.get("/me/pvp/ended", response_model=list[GameSummary])
async def list_my_ended_pvp_games(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> list[GameSummary]:
    """List the current player's completed PvP games."""
    stmt = (
        select(Game)
        .where(
            Game.is_ai.is_(False),
            Game.status == "completed",
            or_(
                Game.white_player_id == current_user.id,
                Game.black_player_id == current_user.id,
            ),
        )
        .order_by(Game.ended_at.desc(), Game.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    return [GameSummary.model_validate(game) for game in result.scalars().all()]


@router.get("/me/ai/active", response_model=list[GameSummary])
async def list_my_active_ai_games(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> list[GameSummary]:
    """List the current player's active vs-Computer games."""
    stmt = (
        select(Game)
        .where(
            Game.is_ai.is_(True),
            Game.status == "active",
            or_(
                Game.white_player_id == current_user.id,
                Game.black_player_id == current_user.id,
            ),
        )
        .order_by(Game.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    return [GameSummary.model_validate(game) for game in result.scalars().all()]


@router.get("/me/ai/ended", response_model=list[GameSummary])
async def list_my_ended_ai_games(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> list[GameSummary]:
    """List the current player's completed vs-Computer games."""
    stmt = (
        select(Game)
        .where(
            Game.is_ai.is_(True),
            Game.status == "completed",
            or_(
                Game.white_player_id == current_user.id,
                Game.black_player_id == current_user.id,
            ),
        )
        .order_by(Game.ended_at.desc(), Game.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    return [GameSummary.model_validate(game) for game in result.scalars().all()]


@router.post(
    "/pvp",
    response_model=GameSummary,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("create_game", max_requests=20, window_seconds=60))],
)
async def create_pvp_game(
    payload: CreatePvpGameRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> GameSummary:
    """Create a new waiting PvP game and assign the creator's preferred color."""
    if current_user.is_guest and payload.variant == "ranked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Create a free account to play Ranked games.",
        )

    color = _assign_creator_color(payload.color_preference)
    game = Game(
        white_player_id=current_user.id if color == "white" else None,
        black_player_id=current_user.id if color == "black" else None,
        created_by_id=current_user.id,
        is_ai=False,
        variant=payload.variant,
        time_control_initial_ms=payload.time_control_initial_ms,
        time_control_increment_ms=payload.time_control_increment_ms,
        status="waiting",
    )
    db.add(game)
    await db.commit()
    await db.refresh(game)
    return GameSummary.model_validate(game)


@router.post(
    "/ai",
    response_model=GameSummary,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("create_game", max_requests=20, window_seconds=60))],
)
async def create_ai_game(
    payload: CreateAiGameRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> GameSummary:
    """Create an active vs-Computer game immediately ready to play."""
    color = _assign_creator_color(payload.color_preference)
    game = Game(
        white_player_id=current_user.id if color == "white" else None,
        black_player_id=current_user.id if color == "black" else None,
        created_by_id=current_user.id,
        is_ai=True,
        ai_level=payload.ai_level,
        variant=payload.variant,
        time_control_initial_ms=payload.time_control_initial_ms,
        time_control_increment_ms=payload.time_control_increment_ms,
        status="active",
        started_at=datetime.now(UTC),
    )
    db.add(game)
    await db.commit()
    await db.refresh(game)
    return GameSummary.model_validate(game)


@router.post("/{game_id}/join", response_model=GameSummary)
async def join_pvp_game(
    game_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> GameSummary:
    """Join an open waiting PvP game as the second player."""
    result = await db.execute(select(Game).where(Game.id == game_id))
    game = result.scalar_one_or_none()
    if game is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found")
    if game.is_ai:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot join an AI game as a second player",
        )
    if current_user.is_guest and game.variant == "ranked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Create a free account to join Ranked games.",
        )
    if current_user.id in (game.white_player_id, game.black_player_id):
        return GameSummary.model_validate(game)
    if game.status != "waiting":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Game is no longer accepting players",
        )

    if game.white_player_id is None:
        game.white_player_id = current_user.id
    elif game.black_player_id is None:
        game.black_player_id = current_user.id
    else:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Game already has two players",
        )

    game.status = "active"
    game.started_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(game)

    live_state = await get_game_service().sync_player_joined(game)
    sio = get_socketio()
    if sio is not None:
        await sio.emit(
            "game_state",
            live_state.to_client_payload(),
            room=f"game:{game.id}",
        )

    return GameSummary.model_validate(game)


@router.get("/{game_id}", response_model=GameSummary)
async def get_game(
    game_id: UUID,
    db: AsyncSession = Depends(get_db_session),
) -> GameSummary:
    """Fetch a single game record (used for playing, spectating, or PGN replay)."""
    result = await db.execute(select(Game).where(Game.id == game_id))
    game = result.scalar_one_or_none()
    if game is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found")
    return GameSummary.model_validate(game)
