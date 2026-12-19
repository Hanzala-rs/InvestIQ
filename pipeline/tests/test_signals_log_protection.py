"""signals_log / signal_outcomes are append-only at the DB level (handoff §4.4), on a fresh DB."""

from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from app.models.scores import SignalLog, SignalOutcome

pytestmark = pytest.mark.db

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"
SNAPSHOT = sa.text(
    "SELECT s.id, s.entity, s.signal, s.score, s.rule_version, o.horizon, o.value "
    "FROM signals_log s JOIN signal_outcomes o ON o.signal_id = s.id ORDER BY s.id"
)


@pytest.fixture
def engine(scratch_db_url: str) -> Iterator[sa.Engine]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    eng = sa.create_engine(scratch_db_url)
    with Session(eng) as s:
        sig = SignalLog(
            entity="banks", signal="tailwind", score=Decimal("61.25"), rule_version="t1"
        )
        s.add(sig)
        s.flush()
        s.add(SignalOutcome(signal_id=sig.id, horizon="1m", value=Decimal("0.012345")))
        s.commit()
    try:
        yield eng
    finally:
        eng.dispose()


def _snapshot(engine: sa.Engine) -> list[sa.Row[Any]]:
    with engine.connect() as conn:  # new connection: sees only committed state
        return list(conn.execute(SNAPSHOT))


def test_insert_persists(engine: sa.Engine) -> None:
    rows = _snapshot(engine)
    assert len(rows) == 1
    assert tuple(rows[0])[1:] == (
        "banks",
        "tailwind",
        Decimal("61.25"),
        "t1",
        "1m",
        Decimal("0.012345"),
    )


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE signals_log SET score = 1",
        "DELETE FROM signals_log",
        "TRUNCATE signals_log",
        "TRUNCATE signals_log CASCADE",
        "UPDATE signal_outcomes SET value = 1",
        "DELETE FROM signal_outcomes",
        "TRUNCATE signal_outcomes",
    ],
)
def test_raw_sql_mutation_rejected(engine: sa.Engine, sql: str) -> None:
    before = _snapshot(engine)
    # Plain TRUNCATE signals_log hits the FK check before the trigger; any DB error blocks it.
    with pytest.raises(sa.exc.DBAPIError), engine.begin() as conn:
        conn.execute(sa.text(sql))
    assert _snapshot(engine) == before


def test_orm_update_and_delete_rejected(engine: sa.Engine) -> None:
    before = _snapshot(engine)
    with Session(engine) as s:
        row = s.scalars(sa.select(SignalLog)).one()
        row.score = Decimal("1")
        with pytest.raises(sa.exc.DBAPIError, match="append-only"):
            s.flush()
        s.rollback()
        assert s.scalars(sa.select(SignalLog.score)).one() == Decimal("61.25")
        outcome = s.scalars(sa.select(SignalOutcome)).one()
        s.delete(outcome)
        with pytest.raises(sa.exc.DBAPIError, match="append-only"):
            s.flush()
        s.rollback()
        s.delete(s.scalars(sa.select(SignalLog)).one())
        with pytest.raises(sa.exc.DBAPIError, match="append-only"):  # BEFORE trigger beats FK
            s.flush()
    assert _snapshot(engine) == before


def test_outcome_constraints(engine: sa.Engine) -> None:
    sig_id = _snapshot(engine)[0][0]
    with pytest.raises(sa.exc.IntegrityError), engine.begin() as conn:
        conn.execute(sa.insert(SignalOutcome).values(signal_id=sig_id, horizon="1m", value=1))
    with (
        pytest.raises(sa.exc.IntegrityError, match="ck_signal_outcomes_horizon"),
        engine.begin() as conn,
    ):
        conn.execute(sa.insert(SignalOutcome).values(signal_id=sig_id, horizon="x", value=1))
