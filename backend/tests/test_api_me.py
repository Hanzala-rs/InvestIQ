"""/api/me endpoints against a fresh migrated scratch database."""

from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import get_session
from app.main import app

pytestmark = pytest.mark.db

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO users (id, name, email) VALUES (1, 'A', 'a@example.com');"
                'INSERT INTO sessions ("userId", expires, "sessionToken") VALUES '
                "(1, now() + interval '1 day', 'good'), (1, now() - interval '1 day', 'old')"
            )
        )

    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_auth_and_defaults(client: TestClient) -> None:
    assert client.get("/api/me").status_code == 401
    client.cookies.set("authjs.session-token", "old")
    assert client.get("/api/me").status_code == 401
    client.cookies.set("authjs.session-token", "good")
    body = client.get("/api/me").json()
    assert body["email"] == "a@example.com"
    assert body["profile"] == {"risk_level": "medium", "horizon": "medium", "shariah_only": False}


def test_put_profile(client: TestClient) -> None:
    client.cookies.set("authjs.session-token", "good")
    profile = {"risk_level": "high", "horizon": "long", "shariah_only": True}
    assert client.put("/api/me/profile", json=profile).json() == profile
    assert client.put("/api/me/profile", json=profile).status_code == 200  # upsert path
    assert client.get("/api/me").json()["profile"] == profile
    bad = {**profile, "risk_level": "extreme"}
    assert client.put("/api/me/profile", json=bad).status_code == 422
