from app.models import Base

EXPECTED_TABLES = {
    "sectors",
    "instruments",
    "prices_daily",
    "macro_series",
    "flows_daily",
    "fund_data",
    "commodities_daily",
    "sector_scores",
    "stock_scores",
    "signals_log",
    "signal_outcomes",
    "ingestion_runs",
    "rag_documents",
    "rag_chunks",
    "users",
    "accounts",
    "signin_throttle",
    "sessions",
    "verification_token",
    "user_profiles",
    "watchlist",
    "notification_prefs",
    "push_subscriptions",
    "notifications_sent",
    "score_explanations",
}


def pk(table: str) -> list[str]:
    return [c.name for c in Base.metadata.tables[table].primary_key.columns]


def test_all_core_tables_present() -> None:
    assert set(Base.metadata.tables) == EXPECTED_TABLES


def test_macro_series_is_point_in_time() -> None:
    cols = Base.metadata.tables["macro_series"].c
    assert not cols.period.nullable
    assert not cols.release_date.nullable
    # A revised value for the same period is a new row, not an overwrite.
    assert pk("macro_series") == ["series_id", "period", "release_date"]


def test_score_rows_carry_rule_version() -> None:
    for table in ("sector_scores", "stock_scores", "signals_log"):
        assert not Base.metadata.tables[table].c.rule_version.nullable, table
    assert "rule_version" in pk("sector_scores")
    assert "rule_version" in pk("stock_scores")


def test_idempotent_load_keys() -> None:
    assert pk("prices_daily") == ["ticker", "date"]
    assert pk("commodities_daily") == ["symbol", "date"]
    assert pk("fund_data") == ["fund_id", "date"]
    assert pk("flows_daily") == ["date", "sector_id", "investor_type"]


def test_timestamps_are_timezone_aware() -> None:
    for table in Base.metadata.tables.values():
        for col in table.c:
            if col.type.python_type.__name__ == "datetime":
                assert col.type.timezone, f"{table.name}.{col.name}"  # type: ignore[attr-defined]
