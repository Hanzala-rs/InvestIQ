"""Notification prefs, push subscriptions, sent log (P5.4)

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-20
"""

import datetime as dt
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _user() -> sa.Column[int]:
    return sa.Column(
        "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )


def _now(name: str) -> sa.Column[dt.datetime]:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def upgrade() -> None:
    op.create_table(
        "notification_prefs",
        _user(),
        sa.Column("email", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("push", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("morning_brief", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("alerts_for", sa.String(16), nullable=False, server_default="watchlist"),
        _now("updated_at"),
        sa.PrimaryKeyConstraint("user_id"),
        sa.CheckConstraint(
            "alerts_for IN ('watchlist', 'off')", name="ck_notification_prefs_alerts_for"
        ),
    )
    op.create_table(
        "push_subscriptions",
        sa.Column("endpoint", sa.Text(), primary_key=True),
        _user(),
        sa.Column("p256dh", sa.Text(), nullable=False),
        sa.Column("auth", sa.Text(), nullable=False),
        _now("created_at"),
    )
    op.create_index("ix_push_subscriptions_user_id", "push_subscriptions", ["user_id"])
    op.create_table(
        "notifications_sent",
        _user(),
        sa.Column("alert_id", sa.String(128), nullable=False),
        sa.Column("ticker", sa.String(16), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        _now("sent_at"),
        sa.PrimaryKeyConstraint("user_id", "alert_id"),
    )
    op.create_index("ix_notifications_sent_sent_at", "notifications_sent", ["sent_at"])


def downgrade() -> None:
    op.drop_table("notifications_sent")
    op.drop_table("push_subscriptions")
    op.drop_table("notification_prefs")
