"""Loader tests against a fresh migrated database (`scratch_db_url` from the root conftest)."""

import datetime as dt
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from pipeline.reference.instruments import ListedInstrument, load_instruments
from pipeline.tests.sample_instruments import LISTING, SHARIAH

pytestmark = pytest.mark.db

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"
D1, D2, D3 = dt.date(2026, 12, 1), dt.date(2026, 12, 2), dt.date(2026, 12, 3)


@pytest.fixture
def session(scratch_db_url: str) -> Iterator[Session]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    try:
        with Session(engine) as s:
            yield s
    finally:
        engine.dispose()


def snapshot(s: Session) -> list[tuple[object, ...]]:
    sql = (
        "SELECT i.ticker, i.name, s.id, s.name, s.rule_group, i.is_shariah, i.listed, "
        "i.delisted_at FROM instruments i JOIN sectors s ON s.id = i.sector_id ORDER BY 1"
    )
    return [tuple(r) for r in s.execute(sa.text(sql))]


def runs(s: Session) -> list[tuple[object, ...]]:
    sql = "SELECT status, rows, error FROM ingestion_runs ORDER BY id"
    return [tuple(r) for r in s.execute(sa.text(sql))]


def test_load_is_idempotent(session: Session) -> None:
    assert load_instruments(session, LISTING, SHARIAH, D1, "test") == []
    first = snapshot(session)
    assert len(first) == len(LISTING)
    assert {row[0] for row in first if row[5]} == SHARIAH
    assert all(row[4] == "unmapped" and row[6] for row in first)

    load_instruments(session, LISTING, SHARIAH, D2, "test")
    assert snapshot(session) == first
    assert runs(session) == [("ok", 8, None), ("ok", 8, None)]


def test_missing_ticker_is_delisted_not_deleted(session: Session) -> None:
    load_instruments(session, LISTING, SHARIAH, D1, "test")
    without_trg = [r for r in LISTING if r.ticker != "TRG"]
    # A genuine delisting is confirmed explicitly.
    load_instruments(session, without_trg, SHARIAH, D2, "test", max_delist=1)
    load_instruments(session, without_trg, SHARIAH, D3, "test")  # already delisted: no omission
    trg = next(row for row in snapshot(session) if row[0] == "TRG")
    assert (trg[6], trg[7]) == (False, D2)  # first delisting date is kept

    load_instruments(session, LISTING, SHARIAH, D3, "test")  # relisted
    trg = next(row for row in snapshot(session) if row[0] == "TRG")
    assert (trg[6], trg[7]) == (True, None)


def test_unknown_shariah_ticker_is_a_warning(session: Session) -> None:
    assert load_instruments(session, LISTING, SHARIAH | {"NOPE"}, D1, "test") == ["NOPE"]
    assert runs(session) == [("warning", 8, "unknown shariah tickers: NOPE")]


def test_bad_input_records_failed_run(session: Session, caplog: pytest.LogCaptureFixture) -> None:
    dup = ListedInstrument("HBL", "Habib Bank", "COMMERCIAL BANKS")
    with pytest.raises(ValueError):
        load_instruments(session, [*LISTING, dup], SHARIAH, D1, "test")
    assert snapshot(session) == []
    assert runs(session) == [("failed", 0, "duplicate tickers: HBL")]
    assert "ALERT source=instruments test: load failed" in caplog.text


def test_single_unconfirmed_omission_delists_nothing(session: Session) -> None:
    # 1 of 20 is exactly what a 5% allowance would have let through (PR #11 P2).
    twenty = [*LISTING, *(ListedInstrument(f"X{i}", f"Extra {i}", "CEMENT") for i in range(12))]
    load_instruments(session, twenty, SHARIAH, D1, "test")
    before = snapshot(session)
    with pytest.raises(ValueError, match="refusing to delist 1 of 20"):
        load_instruments(session, twenty[:-1], SHARIAH, D2, "test")
    assert snapshot(session) == before
    assert [row[6] for row in snapshot(session)] == [True] * 20  # all 20 still listed
    assert runs(session)[-1][:2] == ("failed", 0)


def test_truncated_listing_delists_nothing(session: Session) -> None:
    load_instruments(session, LISTING, SHARIAH, D1, "test")
    before = snapshot(session)
    with pytest.raises(ValueError, match="refusing to delist 4 of 8"):
        load_instruments(session, LISTING[:4], SHARIAH, D2, "test")
    assert snapshot(session) == before
    assert runs(session)[-1][:2] == ("failed", 0)


def test_empty_shariah_list_keeps_flags(session: Session) -> None:
    load_instruments(session, LISTING, SHARIAH, D1, "test")
    before = snapshot(session)
    with pytest.raises(ValueError, match="empty shariah"):
        load_instruments(session, LISTING, set(), D2, "test")
    assert snapshot(session) == before
    assert runs(session)[-1] == ("failed", 0, "empty shariah ticker list")
