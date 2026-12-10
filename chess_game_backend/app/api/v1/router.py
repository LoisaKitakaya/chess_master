"""Aggregate API v1 router."""

from fastapi import APIRouter

from app.api.v1 import auth, games, users

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(games.router)
