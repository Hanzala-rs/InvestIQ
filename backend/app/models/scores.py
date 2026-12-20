"""Scores, the append-only signals log, ingestion runs and RAG chunks (handoff §10)."""

import datetime as dt
from decimal import Decimal
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Identity,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

Score = Numeric(8, 4)
EMBEDDING_DIM = 1536  # Azure OpenAI text-embedding-3-small; see ADR-004


class SectorScore(Base):
    __tablename__ = "sector_scores"

    date: Mapped[dt.date] = mapped_column(primary_key=True)
    sector_id: Mapped[int] = mapped_column(ForeignKey("sectors.id"), primary_key=True)
    rule_version: Mapped[str] = mapped_column(String(32), primary_key=True)
    total: Mapped[Decimal] = mapped_column(Score)
    components: Mapped[dict[str, Any]] = mapped_column(JSONB)
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class StockScore(Base):
    __tablename__ = "stock_scores"

    date: Mapped[dt.date] = mapped_column(primary_key=True)
    ticker: Mapped[str] = mapped_column(ForeignKey("instruments.ticker"), primary_key=True)
    rule_version: Mapped[str] = mapped_column(String(32), primary_key=True)
    total: Mapped[Decimal] = mapped_column(Score)
    components: Mapped[dict[str, Any]] = mapped_column(JSONB)
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class SignalLog(Base):
    """Append-only: DB triggers (initial migration) block every UPDATE/DELETE/TRUNCATE."""

    __tablename__ = "signals_log"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())
    entity: Mapped[str] = mapped_column(String(64), index=True)
    signal: Mapped[str] = mapped_column(String(32))
    score: Mapped[Decimal] = mapped_column(Score)
    rule_version: Mapped[str] = mapped_column(String(32))


class SignalOutcome(Base):
    """Append-only, one row per (signal, horizon). Replaces §10's outcome_* columns (ADR-005)."""

    __tablename__ = "signal_outcomes"
    __table_args__ = (
        CheckConstraint("horizon IN ('1m', '3m', '6m')", name="ck_signal_outcomes_horizon"),
    )

    signal_id: Mapped[int] = mapped_column(ForeignKey("signals_log.id"), primary_key=True)
    horizon: Mapped[str] = mapped_column(String(2), primary_key=True)
    value: Mapped[Decimal] = mapped_column(Numeric(12, 6))
    recorded_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class IngestionRun(Base):
    __tablename__ = "ingestion_runs"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    source: Mapped[str] = mapped_column(String(32), index=True)
    run_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())
    status: Mapped[str] = mapped_column(String(16))
    rows: Mapped[int | None]
    error: Mapped[str | None] = mapped_column(Text)


class DocChunk(Base):
    __tablename__ = "doc_chunks"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    source_url: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    chunk: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIM))
    ingested_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class ScoreExplanation(Base):
    """Cached LLM text for one score row (ADR-014). A cache, not a signal; never changes scores."""

    __tablename__ = "score_explanations"
    __table_args__ = (
        CheckConstraint("kind IN ('sector', 'stock')", name="kind"),
        CheckConstraint("lang IN ('en', 'ur-roman')", name="lang"),
    )

    kind: Mapped[str] = mapped_column(String(8), primary_key=True)
    subject: Mapped[str] = mapped_column(String(32), primary_key=True)  # sector id or ticker
    date: Mapped[dt.date] = mapped_column(primary_key=True)
    rule_version: Mapped[str] = mapped_column(String(32), primary_key=True)
    lang: Mapped[str] = mapped_column(String(8), primary_key=True)
    prompt_version: Mapped[str] = mapped_column(String(16), primary_key=True)
    text: Mapped[str] = mapped_column(Text)
    used_fallback: Mapped[bool]
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())
