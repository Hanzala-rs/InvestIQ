"""Runs the real migrations against DATABASE_URL. Skipped when no database is configured."""

import os
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not os.environ.get("DATABASE_URL"), reason="DATABASE_URL not set"),
]

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


@pytest.fixture
def engine() -> Iterator[sa.Engine]:
    cfg = Config(str(ALEMBIC_INI))
    command.upgrade(cfg, "head")
    command.check(cfg)  # fails if the models and the migration drift apart
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://", 1)
    eng = sa.create_engine(url)
    yield eng
    eng.dispose()
    command.downgrade(cfg, "base")
    # Round trip: up again after down proves downgrade left nothing behind, then clean up.
    command.upgrade(cfg, "head")
    command.downgrade(cfg, "base")


def run(engine: sa.Engine, sql: str) -> None:
    with engine.begin() as conn:
        conn.execute(sa.text(sql))


def test_prices_daily_is_hypertable(engine: sa.Engine) -> None:
    with engine.connect() as conn:
        names = conn.execute(
            sa.text("SELECT hypertable_name FROM timescaledb_information.hypertables")
        ).scalars()
        assert "prices_daily" in list(names)


OUTCOME_SQL = (
    "INSERT INTO signal_outcomes (signal_id, horizon, value) SELECT id, '1m', {v} FROM signals_log"
)


def test_signals_log_and_outcomes_are_append_only(engine: sa.Engine) -> None:
    run(
        engine,
        "INSERT INTO signals_log (entity, signal, score, rule_version) "
        "VALUES ('OGDC', 'tailwind', 72.5, 'v1')",
    )
    # Outcomes arrive later as new rows, never as updates.
    run(engine, OUTCOME_SQL.format(v=0.031))
    for sql in (
        "UPDATE signals_log SET score = 10",
        "DELETE FROM signals_log",
        "TRUNCATE signals_log CASCADE",
        "UPDATE signal_outcomes SET value = 0.5",
        "DELETE FROM signal_outcomes",
        "TRUNCATE signal_outcomes",
    ):
        with pytest.raises(sa.exc.DBAPIError, match="append-only"):
            run(engine, sql)
    # One outcome per horizon: a second write for the same horizon is rejected.
    with pytest.raises(sa.exc.IntegrityError):
        run(engine, OUTCOME_SQL.format(v=0.5))
    with engine.connect() as conn:
        row = conn.execute(
            sa.text(
                "SELECT s.score, o.value FROM signals_log s "
                "JOIN signal_outcomes o ON o.signal_id = s.id"
            )
        ).one()
    assert (float(row.score), float(row.value)) == (72.5, 0.031)
