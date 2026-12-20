"""Cached explanation cards per score row (P4.2)

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "score_explanations",
        sa.Column("kind", sa.String(8), primary_key=True),
        sa.Column("subject", sa.String(32), primary_key=True),
        sa.Column("date", sa.Date(), primary_key=True),
        sa.Column("rule_version", sa.String(32), primary_key=True),
        sa.Column("lang", sa.String(8), primary_key=True),
        sa.Column("prompt_version", sa.String(16), primary_key=True),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("used_fallback", sa.Boolean(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint("kind IN ('sector', 'stock')", name="ck_score_explanations_kind"),
        sa.CheckConstraint("lang IN ('en', 'ur-roman')", name="ck_score_explanations_lang"),
    )


def downgrade() -> None:
    op.drop_table("score_explanations")
