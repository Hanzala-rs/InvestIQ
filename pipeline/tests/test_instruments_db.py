"""Loader tests against a throwaway database on the TEST_DATABASE_URL server."""

import datetime as dt
import os
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from pipeline.reference.instruments import ListedInstrument, load_instruments
from pipeline.tests.sample_instruments import LISTING, SHARIAH

pytestmark = [
    pytest.mark.db,
    pytest.mark.skip(
        reason="backend/alembic/env.py does not read cfg.attributes['url'] yet (P0 fix pending)"
    ),
    pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL not set"),
]

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"
D1, D2, D3 = dt.date(2026, 12, 1), dt.date(2026, 12, 2), dt.date(2026, 12, 3)


@pytest.fixture
def session() -> Iterator[Session]:
    server = sa.make_url(
        os.environ["TEST_DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://", 1)
    )
    name = f"test_p13_{uuid.uuid4().hex[:12]}"
    admin = sa.create_engine(server, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(sa.text(f'CREATE DATABASE "{name}"'))
    url = server.set(database=name)
    engine = sa.create_engine(url)
    try:
        cfg = Config(str(ALEMBIC_INI))
        cfg.attributes["url"] = url.render_as_string(hide_password=False)
        command.upgrade(cfg, "head")
        with Session(engine) as s:
            yield s
    finally:
        engine.dispose()
        with admin.connect() as conn:
            conn.execute(sa.text(f'DROP DATABASE "{name}" WITH (FORCE)'))
        admin.dispose()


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
    load_instruments(session, without_trg, SHARIAH, D2, "test")
    load_instruments(session, without_trg, SHARIAH, D3, "test")
    trg = next(row for row in snapshot(session) if row[0] == "TRG")
    assert (trg[6], trg[7]) == (False, D2)  # first delisting date is kept

    load_instruments(session, LISTING, SHARIAH, D3, "test")  # relisted
    trg = next(row for row in snapshot(session) if row[0] == "TRG")
    assert (trg[6], trg[7]) == (True, None)


def test_unknown_shariah_ticker_is_a_warning(session: Session) -> None:
    assert load_instruments(session, LISTING, SHARIAH | {"NOPE"}, D1, "test") == ["NOPE"]
    assert runs(session) == [("warning", 8, "unknown shariah tickers: NOPE")]


def test_bad_input_records_failed_run(session: Session) -> None:
    dup = ListedInstrument("HBL", "Habib Bank", "COMMERCIAL BANKS")
    with pytest.raises(ValueError):
        load_instruments(session, [*LISTING, dup], SHARIAH, D1, "test")
    assert snapshot(session) == []
    assert runs(session) == [("failed", 0, "duplicate tickers: HBL")]
