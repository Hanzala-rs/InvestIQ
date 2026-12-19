"""Schema for the instrument listing CSV, checked as a whole before any row is loaded."""

import pandera.polars as pa

LISTING_SCHEMA = pa.DataFrameSchema(
    {
        "symbol": pa.Column(str, pa.Check.str_matches(r"^[A-Z0-9]{1,16}$"), unique=True),
        "name": pa.Column(str, pa.Check.str_length(min_value=1)),
        "sector": pa.Column(str, pa.Check.str_length(min_value=1)),
        # Empty means not Shariah; anything else must read as a boolean.
        "is_shariah": pa.Column(
            str, pa.Check.str_matches(r"(?i)^(|1|0|true|false|yes|no|y|n)$"), nullable=True
        ),
    }
)
