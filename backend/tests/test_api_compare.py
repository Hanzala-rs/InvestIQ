"""Comparator endpoint against a migrated scratch DB (`scratch_db_url`, root conftest)."""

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
SEED = """
INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement');
INSERT INTO instruments (ticker, name, sector_id, is_shariah) VALUES
  ('LUCK', 'Lucky Cement', 1, true), ('DGKC', 'DG Khan Cement', 1, false),
  ('MLCF', 'Maple Leaf', 1, false);
INSERT INTO stock_scores (date, ticker, rule_version, total, components) VALUES
  ('2026-12-01', 'LUCK', 'v1', 50, '{"m": 1}'), ('2026-12-05', 'LUCK', 'v1', 60, '{"m": 2}'),
  ('2026-12-20', 'LUCK', 'v1', 99, '{}'), ('2026-12-06', 'LUCK', 'v2', 70, '{}'),
  ('2026-12-03', 'DGKC', 'v1', 40, '{}');
INSERT INTO prices_daily VALUES
  ('LUCK', '2026-12-02', 10, 12, 9, 11, 100), ('LUCK', '2026-12-20', 9, 10, 8, 99, 50);
"""


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.exec_driver_sql(SEED)

    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def _url(tickers: str) -> str:
    return f"/api/compare?tickers={tickers}&rule_version=v1&as_of=2026-12-10"


def test_latest_v1_on_or_before_as_of(client: TestClient) -> None:
    body = client.get(_url("luck,DGKC")).json()
    luck, dgkc = body["items"]
    assert (luck["ticker"], dgkc["ticker"]) == ("LUCK", "DGKC")  # request order kept
    assert luck["score"] == {"date": "2026-12-05", "total": 60.0, "components": {"m": 2}}
    assert luck["close"] == {"date": "2026-12-02", "close": 11.0}
    assert dgkc["score"]["total"] == 40.0


def test_missing_score_and_prices_are_null(client: TestClient) -> None:
    mlcf = client.get(_url("LUCK,MLCF")).json()["items"][1]
    assert (mlcf["score"], mlcf["close"]) == (None, None)


def test_bad_ticker_lists(client: TestClient) -> None:
    for bad in ("LUCK", "LUCK,DGKC,MLCF,A,B", "LUCK,luck"):
        assert client.get(_url(bad)).status_code == 422
    resp = client.get(_url("LUCK,NOPE"))
    assert resp.status_code == 404 and "NOPE" in resp.json()["detail"]


def test_openapi_declares_errors() -> None:
    paths = app.openapi()["paths"]
    assert "404" in paths["/api/compare"]["get"]["responses"]
    for path, method in [
        ("/api/me", "get"),
        ("/api/me/profile", "put"),
        ("/api/me/watchlist", "get"),
        ("/api/me/watchlist/{ticker}", "put"),
        ("/api/me/watchlist/{ticker}", "delete"),
    ]:
        assert "401" in paths[path][method]["responses"]
