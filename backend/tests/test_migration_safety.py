"""Regressions for PR #2 / PR #4 P0s: tests must never reach a persistent database. No DB needed."""

import pytest

from conftest import check_scratch_database, scratch_database, server_url


def test_database_url_alone_does_not_enable_db_tests(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://app:secret@prod-db:5432/investiq")
    monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    assert server_url() is None
    with pytest.raises(pytest.skip.Exception, match="TEST_DATABASE_URL not set"):
        with scratch_database():
            pass


@pytest.mark.parametrize(
    "query",
    [
        "dbname=investiq",
        "database=investiq",
        "service=prod",
        "options=-c%20search_path%3Dpublic",
        "sslmode=disable",
    ],
)
def test_query_overrides_are_rejected_before_connecting(
    monkeypatch: pytest.MonkeyPatch, query: str
) -> None:
    # Host is unroutable on purpose: the error must come before any connection attempt.
    monkeypatch.setenv("TEST_DATABASE_URL", f"postgresql://u:p@invalid.invalid:1/postgres?{query}")
    with pytest.raises(ValueError, match="must not contain query parameters"):
        with scratch_database():
            pass


def test_current_database_check_rejects_mismatch() -> None:
    with pytest.raises(RuntimeError, match="refusing to run"):
        check_scratch_database("investiq", "investiq_test_0123456789ab")


def test_current_database_check_rejects_non_scratch_name() -> None:
    with pytest.raises(RuntimeError, match="refusing to run"):
        check_scratch_database("investiq", "investiq")


def test_current_database_check_accepts_scratch_db() -> None:
    check_scratch_database("investiq_test_0123456789ab", "investiq_test_0123456789ab")
