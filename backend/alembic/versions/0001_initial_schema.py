"""initial schema (handoff §10)

Revision ID: 0001
Revises:
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MONEY = sa.Numeric(20, 4)
SCORE = sa.Numeric(8, 4)
RATIO = sa.Numeric(12, 6)
NOW = sa.text("now()")
TZ = sa.DateTime(timezone=True)

APPEND_ONLY_TABLES = ("signals_log", "signal_outcomes")
# Append-only guard (handoff §4.4): every UPDATE, DELETE and TRUNCATE fails. No exceptions.
APPEND_ONLY_FN = """
CREATE FUNCTION append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: % not allowed', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
"""
APPEND_ONLY_TRIGGERS = """
CREATE TRIGGER {t}_no_update_delete BEFORE UPDATE OR DELETE ON {t}
    FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TRIGGER {t}_no_truncate BEFORE TRUNCATE ON {t}
    FOR EACH STATEMENT EXECUTE FUNCTION append_only();
"""


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS timescaledb")
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table(
        "sectors",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(128), nullable=False, unique=True),
        sa.Column("rule_group", sa.String(64), nullable=False),
    )
    op.create_table(
        "instruments",
        sa.Column("ticker", sa.String(16), primary_key=True),
        sa.Column("name", sa.String(256), nullable=False),
        sa.Column("sector_id", sa.Integer(), sa.ForeignKey("sectors.id"), nullable=False),
        sa.Column("is_shariah", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("listed", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("delisted_at", sa.Date(), nullable=True),
    )
    op.create_index(op.f("ix_instruments_sector_id"), "instruments", ["sector_id"])
    op.create_table(
        "prices_daily",
        sa.Column("ticker", sa.String(16), sa.ForeignKey("instruments.ticker"), primary_key=True),
        sa.Column("date", sa.Date(), primary_key=True),
        *(sa.Column(c, MONEY, nullable=False) for c in ("open", "high", "low", "close")),
        sa.Column("volume", sa.BigInteger(), nullable=False),
    )
    # ~125k rows/year: one-year chunks keep the chunk count small.
    op.execute("SELECT create_hypertable('prices_daily', by_range('date', INTERVAL '1 year'))")
    op.create_table(
        "macro_series",
        sa.Column("series_id", sa.String(64), primary_key=True),
        sa.Column("period", sa.Date(), primary_key=True),
        sa.Column("release_date", sa.Date(), primary_key=True),
        sa.Column("value", sa.Numeric(24, 6), nullable=False),
        sa.Column("unit", sa.String(32), nullable=False),
        sa.Column("source", sa.String(32), nullable=False),
    )
    op.create_table(
        "flows_daily",
        sa.Column("date", sa.Date(), primary_key=True),
        sa.Column("sector_id", sa.Integer(), sa.ForeignKey("sectors.id"), primary_key=True),
        sa.Column("investor_type", sa.String(64), primary_key=True),
        sa.Column("net_usd", MONEY, nullable=False),
        sa.Column("net_pkr", MONEY, nullable=True),
    )
    op.create_table(
        "fund_data",
        sa.Column("fund_id", sa.String(64), primary_key=True),
        sa.Column("date", sa.Date(), primary_key=True),
        sa.Column("nav", MONEY, nullable=False),
        sa.Column("return_1m", RATIO, nullable=True),
        sa.Column("expense_ratio", RATIO, nullable=True),
        sa.Column("category", sa.String(64), nullable=False),
    )
    op.create_table(
        "commodities_daily",
        sa.Column("symbol", sa.String(32), primary_key=True),
        sa.Column("date", sa.Date(), primary_key=True),
        sa.Column("settle_price", MONEY, nullable=False),
    )
    for table, entity in (
        ("sector_scores", sa.Column("sector_id", sa.Integer(), sa.ForeignKey("sectors.id"))),
        ("stock_scores", sa.Column("ticker", sa.String(16), sa.ForeignKey("instruments.ticker"))),
    ):
        op.create_table(
            table,
            sa.Column("date", sa.Date()),
            entity,
            sa.Column("rule_version", sa.String(32)),
            sa.Column("total", SCORE, nullable=False),
            sa.Column("components", postgresql.JSONB(), nullable=False),
            sa.Column("created_at", TZ, nullable=False, server_default=NOW),
            sa.PrimaryKeyConstraint("date", entity.name, "rule_version"),
        )
    op.create_table(
        "signals_log",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("created_at", TZ, nullable=False, server_default=NOW),
        sa.Column("entity", sa.String(64), nullable=False),
        sa.Column("signal", sa.String(32), nullable=False),
        sa.Column("score", SCORE, nullable=False),
        sa.Column("rule_version", sa.String(32), nullable=False),
    )
    op.create_index(op.f("ix_signals_log_entity"), "signals_log", ["entity"])
    # Outcomes are known 1/3/6 months later, so they are new rows, never updates (ADR-005).
    op.create_table(
        "signal_outcomes",
        sa.Column("signal_id", sa.BigInteger(), sa.ForeignKey("signals_log.id"), primary_key=True),
        sa.Column("horizon", sa.String(2), primary_key=True),
        sa.Column("value", RATIO, nullable=False),
        sa.Column("recorded_at", TZ, nullable=False, server_default=NOW),
        sa.CheckConstraint("horizon IN ('1m', '3m', '6m')", name="ck_signal_outcomes_horizon"),
    )
    op.execute(APPEND_ONLY_FN)
    for t in APPEND_ONLY_TABLES:
        op.execute(APPEND_ONLY_TRIGGERS.format(t=t))
    op.create_table(
        "ingestion_runs",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("source", sa.String(32), nullable=False),
        sa.Column("run_at", TZ, nullable=False, server_default=NOW),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("rows", sa.Integer(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
    )
    op.create_index(op.f("ix_ingestion_runs_source"), "ingestion_runs", ["source"])
    op.create_table(
        "doc_chunks",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("chunk", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(1536), nullable=False),
        sa.Column("ingested_at", TZ, nullable=False, server_default=NOW),
    )


def downgrade() -> None:
    for table in (
        "doc_chunks",
        "ingestion_runs",
        "signal_outcomes",
        "signals_log",
        "stock_scores",
        "sector_scores",
        "commodities_daily",
        "fund_data",
        "flows_daily",
        "macro_series",
        "prices_daily",
        "instruments",
        "sectors",
    ):
        op.drop_table(table)
    op.execute("DROP FUNCTION append_only()")
    op.execute("DROP EXTENSION IF EXISTS vector")
    op.execute("DROP EXTENSION IF EXISTS timescaledb")
