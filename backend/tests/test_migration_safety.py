"""Regression for PR #2 P0: DATABASE_URL alone must never enable the migration round trip."""

import pytest
import test_migrations


def test_database_url_alone_does_not_enable_migration_tests(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://app:secret@prod-db:5432/investiq")
    monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    assert test_migrations.server_url() is None


def test_migration_tests_are_gated_on_test_database_url() -> None:
    skip = next(m for m in test_migrations.pytestmark if m.name == "skipif")
    assert skip.kwargs["reason"] == "TEST_DATABASE_URL not set"
