"""Market, macro, flows and fund data (handoff §10).

Composite primary keys make loads idempotent (upsert on the key)."""

import datetime as dt
from decimal import Decimal

from sqlalchemy import BigInteger, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

Money = Numeric(20, 4)


class Sector(Base):
    __tablename__ = "sectors"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(128), unique=True)
    rule_group: Mapped[str] = mapped_column(String(64))


class Instrument(Base):
    __tablename__ = "instruments"

    ticker: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(256))
    sector_id: Mapped[int] = mapped_column(ForeignKey("sectors.id"), index=True)
    is_shariah: Mapped[bool] = mapped_column(default=False, server_default="false")
    listed: Mapped[bool] = mapped_column(default=True, server_default="true")
    delisted_at: Mapped[dt.date | None]


class PriceDaily(Base):
    """TimescaleDB hypertable on `date` (created in the migration)."""

    __tablename__ = "prices_daily"

    ticker: Mapped[str] = mapped_column(ForeignKey("instruments.ticker"), primary_key=True)
    date: Mapped[dt.date] = mapped_column(primary_key=True)
    open: Mapped[Decimal] = mapped_column(Money)
    high: Mapped[Decimal] = mapped_column(Money)
    low: Mapped[Decimal] = mapped_column(Money)
    close: Mapped[Decimal] = mapped_column(Money)
    volume: Mapped[int] = mapped_column(BigInteger)


class MacroSeries(Base):
    """Point-in-time: every row has `period` and `release_date`; revisions are new rows."""

    __tablename__ = "macro_series"

    series_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    period: Mapped[dt.date] = mapped_column(primary_key=True)
    release_date: Mapped[dt.date] = mapped_column(primary_key=True)
    value: Mapped[Decimal] = mapped_column(Numeric(24, 6))
    unit: Mapped[str] = mapped_column(String(32))
    source: Mapped[str] = mapped_column(String(32))


class FlowDaily(Base):
    __tablename__ = "flows_daily"

    date: Mapped[dt.date] = mapped_column(primary_key=True)
    sector_id: Mapped[int] = mapped_column(ForeignKey("sectors.id"), primary_key=True)
    investor_type: Mapped[str] = mapped_column(String(64), primary_key=True)
    net_usd: Mapped[Decimal] = mapped_column(Money)
    net_pkr: Mapped[Decimal | None] = mapped_column(Money)


class FundData(Base):
    __tablename__ = "fund_data"

    fund_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    date: Mapped[dt.date] = mapped_column(primary_key=True)
    nav: Mapped[Decimal] = mapped_column(Money)
    return_1m: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))
    expense_ratio: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))
    category: Mapped[str] = mapped_column(String(64))


class CommodityDaily(Base):
    __tablename__ = "commodities_daily"

    symbol: Mapped[str] = mapped_column(String(32), primary_key=True)
    date: Mapped[dt.date] = mapped_column(primary_key=True)
    settle_price: Mapped[Decimal] = mapped_column(Money)
