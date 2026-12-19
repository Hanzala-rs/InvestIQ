"""Shared fixture: a throwaway Postgres database on the TEST_DATABASE_URL server.

Never reads DATABASE_URL. Each test gets its own empty `investiq_test_<hex>` database,
verified by `current_database()` before use and force-dropped afterwards, so tests can't
migrate, downgrade or truncate an application database.
"""

import os
import uuid
from collections.abc import Iterator
from contextlib import contextmanager

import pytest
import sqlalchemy as sa

SCRATCH_PREFIX = "investiq_test_"


def server_url() -> str | None:
    return os.environ.get("TEST_DATABASE_URL")


def parse_server_url(raw: str) -> sa.URL:
    url = sa.make_url(raw.replace("postgresql://", "postgresql+psycopg://", 1))
    # Query params (dbname, service, options, ...) survive URL.set(database=...) and libpq
    # would let them redirect the connection to another database (PR #4 P0).
    if url.query:
        raise ValueError(
            "TEST_DATABASE_URL must not contain query parameters "
            f"(got {sorted(url.query)}); use a plain postgresql://user:pass@host:port/db URL"
        )
    return url


def check_scratch_database(observed: str, expected: str) -> None:
    """Raise unless the live connection is on the throwaway database we created."""
    if observed != expected or not expected.startswith(SCRATCH_PREFIX):
        raise RuntimeError(
            f"refusing to run: connected to database {observed!r}, expected {expected!r}"
        )


def verify_scratch_database(url: str, expected: str) -> None:
    engine = sa.create_engine(url)
    try:
        with engine.connect() as conn:
            observed = conn.execute(sa.text("SELECT current_database()")).scalar_one()
    finally:
        engine.dispose()
    check_scratch_database(str(observed), expected)


@contextmanager
def scratch_database() -> Iterator[str]:
    raw = server_url()
    if not raw:
        pytest.skip("TEST_DATABASE_URL not set")
    server = parse_server_url(raw)
    name = f"{SCRATCH_PREFIX}{uuid.uuid4().hex[:12]}"
    admin = sa.create_engine(server, isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as conn:
            conn.execute(sa.text(f'CREATE DATABASE "{name}"'))
        try:
            url = server.set(database=name).render_as_string(hide_password=False)
            verify_scratch_database(url, name)
            yield url
        finally:
            with admin.connect() as conn:
                conn.execute(sa.text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
    finally:
        admin.dispose()


@pytest.fixture
def scratch_db_url() -> Iterator[str]:
    """`postgresql+psycopg://` URL of a fresh, empty, uniquely named throwaway database."""
    with scratch_database() as url:
        yield url
