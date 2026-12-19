"""Instrument + sector master with the Shariah flag (task P1.3).

Source-agnostic: the listing comes from a file or records (e.g. a seed CSV via
`read_listing_csv`), never fetched from PSX DPS (its terms forbid systematic retrieval).
The Shariah list is the KMI All Share (KMIALLSHR) constituents, passed in separately so its
source can change without touching the listing.
"""

import datetime as dt
import html
import logging
import re
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

import polars as pl
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import IngestionRun, Instrument, Sector
from pipeline.alerts import alert
from pipeline.validation.instruments import LISTING_SCHEMA

log = logging.getLogger(__name__)

TICKER = re.compile(r"[A-Z0-9]{1,16}")  # instruments.ticker is String(16)
# New sectors start here; the Phase 2 rules (pipeline/rules/*.yaml) assign real groups.
NEW_SECTOR_RULE_GROUP = "unmapped"


def _check_text(field: str, value: str, max_len: int, ticker: str) -> None:
    if not value or value != value.strip() or len(value) > max_len:
        raise ValueError(f"{ticker}: {field} must be 1-{max_len} chars, trimmed: {value!r}")


@dataclass(frozen=True)
class ListedInstrument:
    ticker: str
    name: str
    sector: str
    is_shariah: bool = False
    listed: bool = True

    def __post_init__(self) -> None:
        if not TICKER.fullmatch(self.ticker):
            raise ValueError(f"bad ticker {self.ticker!r}: expected 1-16 of A-Z, 0-9")
        _check_text("name", self.name, 256, self.ticker)
        _check_text("sector", self.sector, 128, self.ticker)


def read_listing_csv(path: Path, quarantine_dir: Path) -> list[ListedInstrument]:
    """Reads a `symbol,name,sector,is_shariah` CSV. Text is HTML-unescaped and trimmed
    (sources encode & as &amp;); PSX's uppercase sector names are kept as-is.

    The file must pass `LISTING_SCHEMA` as a whole. On any failure the raw file is copied
    unchanged to `quarantine_dir/instruments/`, an alert is sent, and the error is re-raised,
    so nothing from a bad file reaches `load_instruments`.
    """
    try:
        raw = path.read_bytes()
    except OSError as exc:
        alert("instruments", f"{path.name}: cannot read listing: {exc}")
        raise
    try:
        frame = pl.read_csv(raw, infer_schema=False).with_columns(
            pl.all().map_elements(lambda v: html.unescape(v).strip(), return_dtype=pl.String)
        )
        return [
            ListedInstrument(
                ticker=row["symbol"],
                name=row["name"],
                sector=row["sector"],
                is_shariah=(row["is_shariah"] or "").lower() in {"1", "true", "yes", "y"},
            )
            for row in LISTING_SCHEMA.validate(frame, lazy=True).iter_rows(named=True)
        ]
    except Exception as exc:
        stamp = dt.datetime.now(dt.UTC).strftime("%Y%m%dT%H%M%S%fZ")
        dest = quarantine_dir / "instruments" / f"{stamp}_{path.name}"
        try:
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(raw)
            where = f"quarantined to {dest}"
        except OSError as qerr:  # still alert, and keep the validation error as the one raised
            where = f"quarantine failed ({qerr})"
        alert("instruments", f"{path.name} failed validation, {where}: {exc}")
        raise exc from None


def validate(records: Iterable[ListedInstrument]) -> list[ListedInstrument]:
    """Rejects an empty list and duplicate tickers (field checks run on construction)."""
    out = list(records)
    if not out:
        # An empty listing from a broken source would otherwise delist every instrument.
        raise ValueError("empty instrument list")
    dupes = sorted(t for t, n in Counter(r.ticker for r in out).items() if n > 1)
    if dupes:
        raise ValueError(f"duplicate tickers: {', '.join(dupes)}")
    return out


def apply_shariah(
    records: Sequence[ListedInstrument], shariah_tickers: Iterable[str]
) -> tuple[list[ListedInstrument], list[str]]:
    """Sets `is_shariah` from the KMI All Share list. Returns the records and the list's tickers
    that are not in `records` (stale or mistyped list entries) so callers can report them."""
    flags = set(shariah_tickers)
    if not flags:
        # An empty list from a failed source would otherwise clear every Shariah flag.
        raise ValueError("empty shariah ticker list")
    unknown = sorted(flags - {r.ticker for r in records})
    return [replace(r, is_shariah=r.ticker in flags) for r in records], unknown


def instrument_rows(
    records: Sequence[ListedInstrument], sector_ids: Mapping[str, int], as_of: dt.date
) -> list[dict[str, Any]]:
    """Rows for `instruments`. Raises KeyError if a record's sector has no id."""
    return [
        {
            "ticker": r.ticker,
            "name": r.name,
            "sector_id": sector_ids[r.sector],
            "is_shariah": r.is_shariah,
            "listed": r.listed,
            "delisted_at": None if r.listed else as_of,
        }
        for r in records
    ]


def _check_omissions(
    session: Session,
    records: list[ListedInstrument],
    max_delist: int,
) -> None:
    """Refuses to delist more tickers than the caller confirmed; a truncated file looks like
    a delisting, so every omission needs explicit confirmation (PR #10 P0)."""
    listed = set(session.scalars(sa.select(Instrument.ticker).where(Instrument.listed)))
    omitted = listed - {r.ticker for r in records}
    if len(omitted) > max_delist:
        raise ValueError(
            f"refusing to delist {len(omitted)} of {len(listed)} listed tickers"
            f" (confirmed {max_delist}); pass max_delist to confirm a real delisting"
        )


def _upsert(session: Session, records: list[ListedInstrument], as_of: dt.date) -> None:
    names = sorted({r.sector for r in records})
    session.execute(
        insert(Sector)
        .values([{"name": n, "rule_group": NEW_SECTOR_RULE_GROUP} for n in names])
        .on_conflict_do_nothing(index_elements=["name"])  # keeps existing ids and rule groups
    )
    found = session.execute(sa.select(Sector.name, Sector.id).where(Sector.name.in_(names)))
    sector_ids = {name: sector_id for name, sector_id in found}
    stmt = insert(Instrument).values(instrument_rows(records, sector_ids, as_of))
    new = stmt.excluded
    session.execute(
        stmt.on_conflict_do_update(
            index_elements=["ticker"],
            set_={
                "name": new.name,
                "sector_id": new.sector_id,
                "is_shariah": new.is_shariah,
                "listed": new.listed,
                # Relisted -> clear; delisted -> keep the first delisting date.
                "delisted_at": sa.case(
                    (new.listed, sa.null()),
                    else_=sa.func.coalesce(Instrument.delisted_at, new.delisted_at),
                ),
            },
        )
    )
    # Missing from the listing: never delete (prices and scores reference it), mark delisted.
    session.execute(
        sa.update(Instrument)
        .where(Instrument.ticker.not_in([r.ticker for r in records]))
        .values(listed=False, delisted_at=sa.func.coalesce(Instrument.delisted_at, as_of))
    )


def load_instruments(
    session: Session,
    records: Iterable[ListedInstrument],
    shariah_tickers: Iterable[str],
    as_of: dt.date,
    source: str,
    max_delist: int = 0,
) -> list[str]:
    """Idempotent upsert of sectors + instruments; writes one `ingestion_runs` row and commits.

    Returns the unknown Shariah tickers (also logged and stored on the run as a warning).
    Fails (nothing written, `failed` run recorded) if the Shariah list is empty or the listing
    omits more listed tickers than `max_delist` (default 0: any delisting must be confirmed).
    """
    try:
        checked, unknown = apply_shariah(validate(records), shariah_tickers)
        _check_omissions(session, checked, max_delist)
        _upsert(session, checked, as_of)
    except Exception as exc:
        session.rollback()
        session.add(IngestionRun(source=source, status="failed", rows=0, error=str(exc)))
        session.commit()
        alert("instruments", f"{source}: load failed, nothing written: {exc}")
        raise
    error = f"unknown shariah tickers: {', '.join(unknown)}" if unknown else None
    if error:
        log.warning("%s: %s", source, error)
    status = "warning" if unknown else "ok"
    session.add(IngestionRun(source=source, status=status, rows=len(checked), error=error))
    session.commit()
    return unknown
