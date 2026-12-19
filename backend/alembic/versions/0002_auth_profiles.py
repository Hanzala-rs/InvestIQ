"""Auth.js pg-adapter tables and user_profiles (P3.2)

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TZ = sa.DateTime(timezone=True)
S255 = sa.String(255)


def user_fk(name: str = "userId", primary_key: bool = False) -> sa.Column[int]:
    fk = sa.ForeignKey("users.id", ondelete="CASCADE")
    return sa.Column(name, sa.Integer(), fk, nullable=False, primary_key=primary_key)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", S255),
        sa.Column("email", S255, unique=True),
        sa.Column("emailVerified", TZ),
        sa.Column("image", sa.Text()),
    )
    op.create_table(
        "accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        user_fk(),
        *(sa.Column(c, S255, nullable=False) for c in ("type", "provider", "providerAccountId")),
        sa.Column("refresh_token", sa.Text()),
        sa.Column("access_token", sa.Text()),
        sa.Column("expires_at", sa.BigInteger()),
        *(sa.Column(c, sa.Text()) for c in ("id_token", "scope", "session_state", "token_type")),
    )
    op.create_table(
        "sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        user_fk(),
        sa.Column("expires", TZ, nullable=False),
        sa.Column("sessionToken", S255, nullable=False, unique=True),
    )
    op.create_table(
        "verification_token",
        sa.Column("identifier", sa.Text(), primary_key=True),
        sa.Column("expires", TZ, nullable=False),
        sa.Column("token", sa.Text(), primary_key=True),
    )
    op.create_table(
        "user_profiles",
        user_fk("user_id", primary_key=True),
        sa.Column("risk_level", sa.String(8), nullable=False, server_default="medium"),
        sa.Column("horizon", sa.String(8), nullable=False, server_default="medium"),
        sa.Column("shariah_only", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("updated_at", TZ, nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint(
            "risk_level IN ('low', 'medium', 'high')", name="ck_user_profiles_risk_level"
        ),
        sa.CheckConstraint(
            "horizon IN ('short', 'medium', 'long')", name="ck_user_profiles_horizon"
        ),
    )


def downgrade() -> None:
    for table in ("user_profiles", "verification_token", "sessions", "accounts", "users"):
        op.drop_table(table)
