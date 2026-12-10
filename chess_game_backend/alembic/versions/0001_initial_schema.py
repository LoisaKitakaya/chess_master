"""Initial schema for users, games, and chat_messages.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-10 09:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("username", sa.String(length=32), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("elo", sa.Integer(), nullable=False, server_default="1200"),
        sa.Column("wins", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("draws", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("losses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_users_elo", "users", ["elo"], unique=False)

    op.create_table(
        "games",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "white_player_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "black_player_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_by_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("is_ai", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("ai_level", sa.Integer(), nullable=True),
        sa.Column("variant", sa.String(length=20), nullable=False, server_default="standard"),
        sa.Column(
            "time_control_initial_ms",
            sa.Integer(),
            nullable=False,
            server_default="600000",
        ),
        sa.Column(
            "time_control_increment_ms",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="waiting"),
        sa.Column("result", sa.String(length=10), nullable=True),
        sa.Column("termination_reason", sa.String(length=32), nullable=True),
        sa.Column(
            "fen",
            sa.String(length=120),
            nullable=False,
            server_default="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        ),
        sa.Column("pgn", sa.Text(), nullable=False, server_default=""),
        sa.Column("white_elo_before", sa.Integer(), nullable=True),
        sa.Column("white_elo_after", sa.Integer(), nullable=True),
        sa.Column("black_elo_before", sa.Integer(), nullable=True),
        sa.Column("black_elo_after", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_games_white_player_id", "games", ["white_player_id"], unique=False)
    op.create_index("ix_games_black_player_id", "games", ["black_player_id"], unique=False)
    op.create_index("ix_games_created_by_id", "games", ["created_by_id"], unique=False)
    op.create_index("ix_games_is_ai", "games", ["is_ai"], unique=False)
    op.create_index("ix_games_status", "games", ["status"], unique=False)
    op.create_index("ix_games_created_at", "games", ["created_at"], unique=False)

    op.create_table(
        "chat_messages",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "game_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("games.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("message", sa.String(length=500), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_chat_messages_game_id", "chat_messages", ["game_id"], unique=False)
    op.create_index("ix_chat_messages_user_id", "chat_messages", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_chat_messages_user_id", table_name="chat_messages")
    op.drop_index("ix_chat_messages_game_id", table_name="chat_messages")
    op.drop_table("chat_messages")

    op.drop_index("ix_games_created_at", table_name="games")
    op.drop_index("ix_games_status", table_name="games")
    op.drop_index("ix_games_is_ai", table_name="games")
    op.drop_index("ix_games_created_by_id", table_name="games")
    op.drop_index("ix_games_black_player_id", table_name="games")
    op.drop_index("ix_games_white_player_id", table_name="games")
    op.drop_table("games")

    op.drop_index("ix_users_elo", table_name="users")
    op.drop_index("ix_users_username", table_name="users")
    op.drop_table("users")
