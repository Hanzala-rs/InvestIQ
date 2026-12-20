"""Rate simulator against a fresh migrated scratch database."""

import datetime as dt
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
URL = "/api/simulate/policy-rate"


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    # 24 months of policy rate with a wobble, so the 3-month change has a spread.
    rows = [
        {"p": dt.date(2025 + m // 12, m % 12 + 1, 1), "v": 12 + (m * 7 % 5) / 4} for m in range(24)
    ]
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement'), "
                "(2, 'COMMERCIAL BANKS', 'banks')"
            )
        )
        conn.execute(
            sa.text(
                "INSERT INTO macro_series (series_id, period, release_date, value, unit, source) "
                "VALUES ('SBP_POLICY_RATE', :p, :p, :v, 'pct', 'test')"
            ),
            rows,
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


def test_cut_moves_banks_and_cement_opposite_ways(client: TestClient) -> None:
    body = client.get(URL, params={"change_bp": -100, "as_of": "2027-01-15"}).json()
    assert body["rule_version"] == "v1" and "not a forecast" in body["note"]
    delta = {i["name"]: i["delta"] for i in body["items"]}
    assert delta["COMMERCIAL BANKS"] < 0 < delta["CEMENT"]  # banks: tailwind, cement: headwind


def test_zero_change_equals_base(client: TestClient) -> None:
    items = client.get(URL, params={"change_bp": 0, "as_of": "2027-01-15"}).json()["items"]
    assert items and all(i["simulated_total"] == i["base_total"] for i in items)


def test_out_of_range_or_off_step_is_422(client: TestClient) -> None:
    for bp in (-525, 510, 30):
        assert client.get(URL, params={"change_bp": bp}).status_code == 422
