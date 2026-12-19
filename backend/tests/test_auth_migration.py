"""Auth tables on a scratch DB: profile defaults and cascade delete from users."""

from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config

pytestmark = pytest.mark.db


def test_profile_defaults_and_user_cascade(scratch_db_url: str) -> None:
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    eng = sa.create_engine(scratch_db_url)
    with eng.begin() as c:
        uid = c.execute(
            sa.text("INSERT INTO users (email) VALUES ('a@x.pk') RETURNING id")
        ).scalar()
        c.execute(
            sa.text(
                """INSERT INTO sessions ("userId", expires, "sessionToken") """
                "VALUES (:u, now(), 't')"
            ),
            {"u": uid},
        )
        c.execute(sa.text("INSERT INTO user_profiles (user_id) VALUES (:u)"), {"u": uid})
        row = c.execute(
            sa.text("SELECT risk_level, horizon, shariah_only FROM user_profiles")
        ).one()
        assert tuple(row) == ("medium", "medium", False)
        c.execute(sa.text("DELETE FROM users"))
        left = c.execute(
            sa.text("SELECT (SELECT count(*) FROM sessions) + (SELECT count(*) FROM user_profiles)")
        )
        assert left.scalar() == 0
    eng.dispose()
