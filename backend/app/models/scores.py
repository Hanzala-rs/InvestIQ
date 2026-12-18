"""Scores, the append-only signals log, ingestion runs and RAG chunks (handoff §10)."""

import datetime as dt
from decimal import Decimal
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import BigInteger, ForeignKey, Identity, Numeric, String, Text, func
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
    """Append-only. A DB trigger (initial migration) blocks DELETE/TRUNCATE and any UPDATE
    except filling a NULL outcome_* column once. See ADR-003."""

    __tablename__ = "signals_log"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())
    entity: Mapped[str] = mapped_column(String(64), index=True)
    signal: Mapped[str] = mapped_column(String(32))
    score: Mapped[Decimal] = mapped_column(Score)
    rule_version: Mapped[str] = mapped_column(String(32))
    outcome_1m: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))
    outcome_3m: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))
    outcome_6m: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))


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
