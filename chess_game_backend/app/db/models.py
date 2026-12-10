"""SQLAlchemy 2.0 ORM models for Users, Games, and ChatMessages."""

from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, Uuid, false, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

INITIAL_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def derive_rank(elo: int) -> str:
    """Derive a human-readable chess rank tier from Elo rating."""
    if elo >= 2200:
        return "Grandmaster"
    if elo >= 1900:
        return "Master"
    if elo >= 1600:
        return "Candidate"
    if elo >= 1350:
        return "Club"
    if elo >= 1100:
        return "Intermediate"
    return "Novice"


class User(Base):
    """Registered player account and rating summary."""

    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    username: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_guest: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=false(), index=True, nullable=False
    )
    elo: Mapped[int] = mapped_column(Integer, default=1200, index=True, nullable=False)
    wins: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    draws: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    losses: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )

    @property
    def rank(self) -> str:
        """Computed rank tier based on current Elo."""
        return derive_rank(self.elo)


class Game(Base):
    """Chess game record (both active/waiting lobby games and completed history)."""

    __tablename__ = "games"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    white_player_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    black_player_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    created_by_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    is_ai: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    ai_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    variant: Mapped[str] = mapped_column(String(20), default="standard", nullable=False)
    time_control_initial_ms: Mapped[int] = mapped_column(Integer, default=600_000, nullable=False)
    time_control_increment_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="waiting", index=True, nullable=False)
    result: Mapped[str | None] = mapped_column(String(10), nullable=True)
    termination_reason: Mapped[str | None] = mapped_column(String(32), nullable=True)
    fen: Mapped[str] = mapped_column(String(120), default=INITIAL_FEN, nullable=False)
    pgn: Mapped[str] = mapped_column(Text, default="", nullable=False)
    white_elo_before: Mapped[int | None] = mapped_column(Integer, nullable=True)
    white_elo_after: Mapped[int | None] = mapped_column(Integer, nullable=True)
    black_elo_before: Mapped[int | None] = mapped_column(Integer, nullable=True)
    black_elo_after: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        index=True,
        nullable=False,
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    white_player: Mapped[User | None] = relationship(
        "User", foreign_keys=[white_player_id], lazy="selectin"
    )
    black_player: Mapped[User | None] = relationship(
        "User", foreign_keys=[black_player_id], lazy="selectin"
    )
    chat_messages: Mapped[list["ChatMessage"]] = relationship(
        "ChatMessage",
        back_populates="game",
        cascade="all, delete-orphan",
        lazy="select",
    )


class ChatMessage(Base):
    """In-game chat message persisted for active/completed games."""

    __tablename__ = "chat_messages"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    game_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("games.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )

    game: Mapped[Game] = relationship("Game", back_populates="chat_messages")
    user: Mapped[User | None] = relationship("User", lazy="selectin")
