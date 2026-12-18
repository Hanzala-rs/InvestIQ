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


def test_signals_log_is_append_only(engine: sa.Engine) -> None:
    run(
        engine,
        "INSERT INTO signals_log (entity, signal, score, rule_version) "
        "VALUES ('OGDC', 'tailwind', 72.5, 'v1')",
    )
    # Recording an outcome once is allowed.
    run(engine, "UPDATE signals_log SET outcome_1m = 0.031")
    for sql in (
        "UPDATE signals_log SET outcome_1m = 0.5",  # outcome already set
        "UPDATE signals_log SET score = 10",
        "UPDATE signals_log SET signal = 'headwind'",
        "DELETE FROM signals_log",
        "TRUNCATE signals_log",
    ):
        with pytest.raises(sa.exc.DBAPIError, match="append-only"):
            run(engine, sql)
    with engine.connect() as conn:
        row = conn.execute(sa.text("SELECT score, outcome_1m FROM signals_log")).one()
    assert (float(row.score), float(row.outcome_1m)) == (72.5, 0.031)
