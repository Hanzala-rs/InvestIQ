"""/api/me/watchlist against a fresh migrated scratch database."""

import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.api import me
from app.db import get_session
from app.main import app

pytestmark = pytest.mark.db
URL = "/api/me/watchlist"
SEED = (
    "INSERT INTO users (id, email) VALUES (1, 'a@example.com');"
    'INSERT INTO sessions ("userId", expires, "sessionToken") '
    "VALUES (1, now() + interval '1 day', 'good');"
    "INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement');"
    "INSERT INTO instruments (ticker, name, sector_id) VALUES "
    "('LUCK', 'Lucky Cement', 1), ('DGKC', 'DG Khan Cement', 1)"
)


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(sa.text(SEED))

    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


@pytest.fixture
def signed_in(client: TestClient) -> TestClient:
    client.cookies.set("authjs.session-token", "good")
    return client


def test_requires_sign_in(client: TestClient) -> None:
    assert client.get(URL).status_code == 401
    assert client.put(f"{URL}/LUCK").status_code == 401


def test_add_is_idempotent_and_unknown_is_404(signed_in: TestClient) -> None:
    signed_in.put(f"{URL}/LUCK")
    body = signed_in.put(f"{URL}/LUCK").json()
    assert [(r["ticker"], r["name"]) for r in body] == [("LUCK", "Lucky Cement")]
    assert signed_in.put(f"{URL}/NOPE").status_code == 404


def test_limit(signed_in: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(me, "MAX_WATCHLIST", 1)
    signed_in.put(f"{URL}/LUCK")
    assert signed_in.put(f"{URL}/DGKC").status_code == 409
    assert signed_in.put(f"{URL}/LUCK").status_code == 200  # already on it


def test_concurrent_adds_respect_limit(
    signed_in: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Each request gets its own pooled connection; the user-row lock must serialise them.
    monkeypatch.setattr(me, "MAX_WATCHLIST", 1)

    def slow_insert(*a: Any, **k: Any) -> Any:  # widen the read→insert race window
        time.sleep(0.3)
        return insert(*a, **k)

    monkeypatch.setattr(me, "insert", slow_insert)
    barrier, codes = threading.Barrier(2), []

    def add(ticker: str) -> None:
        c = TestClient(app, cookies={"authjs.session-token": "good"})
        barrier.wait()
        codes.append(c.put(f"{URL}/{ticker}").status_code)

    threads = [threading.Thread(target=add, args=(t,)) for t in ("LUCK", "DGKC")]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [200, 409]
    assert len(signed_in.get(URL).json()) == 1


def test_delete(signed_in: TestClient) -> None:
    signed_in.put(f"{URL}/LUCK")
    assert signed_in.delete(f"{URL}/LUCK").status_code == 204
    assert signed_in.delete(f"{URL}/LUCK").status_code == 204
    assert signed_in.get(URL).json() == []
