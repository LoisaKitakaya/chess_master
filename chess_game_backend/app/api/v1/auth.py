"""Authentication endpoints: register, login, guest play, guest upgrade, and current profile."""

import logging
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user
from app.core.rate_limit import rate_limit
from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import get_db_session
from app.db.models import User
from app.schemas.auth import (
    AuthTokenResponse,
    LoginRequest,
    RegisterRequest,
    UpgradeGuestRequest,
    UserSummary,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_register", max_requests=15, window_seconds=60))],
)
async def register(
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db_session),
) -> AuthTokenResponse:
    """Register a new player account and immediately issue a JWT access token."""
    username = payload.username.strip()
    existing = await db.execute(
        select(User).where(func.lower(User.username) == username.lower())
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username is already taken",
        )

    user = User(
        username=username,
        password_hash=hash_password(payload.password),
        is_guest=False,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id, user.username)
    logger.info("Registered new user id=%s username=%s", user.id, user.username)
    return AuthTokenResponse(access_token=token, user=UserSummary.model_validate(user))


@router.post(
    "/guest",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_guest", max_requests=15, window_seconds=60))],
)
async def create_guest_session(
    db: AsyncSession = Depends(get_db_session),
) -> AuthTokenResponse:
    """Create an ephemeral guest player account for instant casual & AI play."""
    username = f"Guest_{secrets.token_hex(3)}"
    for _ in range(5):
        exists = await db.execute(
            select(User.id).where(func.lower(User.username) == username.lower())
        )
        if exists.scalar_one_or_none() is None:
            break
        username = f"Guest_{secrets.token_hex(4)}"

    user = User(
        username=username,
        password_hash=hash_password(secrets.token_urlsafe(32)),
        is_guest=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id, user.username)
    logger.info("Created guest account id=%s username=%s", user.id, user.username)
    return AuthTokenResponse(access_token=token, user=UserSummary.model_validate(user))


@router.post(
    "/upgrade",
    response_model=AuthTokenResponse,
    dependencies=[Depends(rate_limit("auth_upgrade", max_requests=15, window_seconds=60))],
)
async def upgrade_guest_account(
    payload: UpgradeGuestRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> AuthTokenResponse:
    """Convert an authenticated guest account into a permanent registered account."""
    if not current_user.is_guest:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account is already registered",
        )

    username = payload.username.strip()
    existing = await db.execute(
        select(User).where(
            func.lower(User.username) == username.lower(),
            User.id != current_user.id,
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username is already taken",
        )

    current_user.username = username
    current_user.password_hash = hash_password(payload.password)
    current_user.is_guest = False
    await db.commit()
    await db.refresh(current_user)

    token = create_access_token(current_user.id, current_user.username)
    logger.info("Upgraded guest user id=%s to username=%s", current_user.id, current_user.username)
    return AuthTokenResponse(
        access_token=token, user=UserSummary.model_validate(current_user)
    )


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    dependencies=[Depends(rate_limit("auth_login", max_requests=15, window_seconds=60))],
)
async def login(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db_session),
) -> AuthTokenResponse:
    """Authenticate an existing player and return a signed JWT access token."""
    result = await db.execute(
        select(User).where(func.lower(User.username) == payload.username.strip().lower())
    )
    user = result.scalar_one_or_none()
    if user is None or user.is_guest or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    token = create_access_token(user.id, user.username)
    logger.info("User logged in id=%s username=%s", user.id, user.username)
    return AuthTokenResponse(access_token=token, user=UserSummary.model_validate(user))


@router.get("/me", response_model=UserSummary)
async def get_me(current_user: User = Depends(get_current_user)) -> UserSummary:
    """Return the authenticated player's profile."""
    return UserSummary.model_validate(current_user)
