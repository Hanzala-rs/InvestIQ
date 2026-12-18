"""Runs the real migrations in a throwaway database on the TEST_DATABASE_URL server.

Never uses DATABASE_URL: each run creates its own uniquely named database, migrates only
that one, and drops it afterwards, so an application database can't be downgraded.
"""

import os
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config


def server_url() -> str | None:
    return os.environ.get("TEST_DATABASE_URL")


pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not server_url(), reason="TEST_DATABASE_URL not set"),
]

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


@pytest.fixture
def scratch_url() -> Iterator[str]:
    server = sa.make_url(str(server_url()).replace("postgresql://", "postgresql+psycopg://", 1))
    name = f"investiq_test_{uuid.uuid4().hex[:12]}"
    admin = sa.create_engine(server, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(sa.text(f'CREATE DATABASE "{name}"'))
    try:
        yield server.set(database=name).render_as_string(hide_password=False)
    finally:
        with admin.connect() as conn:
            conn.execute(sa.text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        admin.dispose()


@pytest.fixture
def engine(scratch_url: str) -> Iterator[sa.Engine]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_url
    command.upgrade(cfg, "head")
    command.check(cfg)  # fails if the models and the migration drift apart
    eng = sa.create_engine(scratch_url)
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
