import datetime as dt
from pathlib import Path

import pytest

from pipeline.reference.instruments import (
    ListedInstrument,
    apply_shariah,
    instrument_rows,
    read_listing_csv,
    validate,
)
from pipeline.tests.sample_instruments import LISTING, SHARIAH

AS_OF = dt.date(2026, 12, 19)


@pytest.mark.parametrize("ticker", ["ogdc", "", "HB L", "ENGRO-H", "A" * 17])
def test_rejects_bad_ticker(ticker: str) -> None:
    with pytest.raises(ValueError, match="bad ticker"):
        ListedInstrument(ticker, "Name", "CEMENT")


@pytest.mark.parametrize(("name", "sector"), [("", "CEMENT"), ("X", ""), ("X", " CEMENT")])
def test_rejects_empty_or_untrimmed_text(name: str, sector: str) -> None:
    with pytest.raises(ValueError, match="trimmed"):
        ListedInstrument("ENGROH", name, sector)


def test_rejects_duplicates_and_empty_list() -> None:
    with pytest.raises(ValueError, match="duplicate tickers: HBL"):
        validate([*LISTING, ListedInstrument("HBL", "Habib Bank", "COMMERCIAL BANKS")])
    with pytest.raises(ValueError, match="empty"):
        validate([])


def test_shariah_flag_and_unknown_tickers() -> None:
    flagged, unknown = apply_shariah(LISTING, SHARIAH | {"NOPE"})
    assert {r.ticker for r in flagged if r.is_shariah} == SHARIAH
    assert unknown == ["NOPE"]
    # The list is authoritative: a stale True from the source is cleared.
    flagged, _ = apply_shariah(
        [ListedInstrument("HBL", "Habib Bank", "COMMERCIAL BANKS", True)], {"MEBL"}
    )
    assert not flagged[0].is_shariah


def test_empty_shariah_list_is_rejected() -> None:
    with pytest.raises(ValueError, match="empty shariah"):
        apply_shariah(LISTING, set())


def test_every_instrument_has_a_sector() -> None:
    ids = {name: i for i, name in enumerate(sorted({r.sector for r in LISTING}), 1)}
    rows = instrument_rows(LISTING, ids, AS_OF)
    assert len(rows) == len(LISTING)
    assert all(row["sector_id"] in ids.values() for row in rows)
    assert rows[0] == {
        "ticker": "OGDC",
        "name": "Oil & Gas Development Company",
        "sector_id": ids["OIL & GAS EXPLORATION COMPANIES"],
        "is_shariah": False,
        "listed": True,
        "delisted_at": None,
    }
    with pytest.raises(KeyError):
        instrument_rows(LISTING, {}, AS_OF)


def test_delisted_record_gets_as_of_date() -> None:
    rec = ListedInstrument("TRG", "TRG Pakistan", "TECHNOLOGY & COMMUNICATION", listed=False)
    assert (
        instrument_rows([rec], {"TECHNOLOGY & COMMUNICATION": 1}, AS_OF)[0]["delisted_at"] == AS_OF
    )


def test_read_listing_csv_unescapes_and_trims(tmp_path: Path) -> None:
    path = tmp_path / "listing.csv"
    path.write_text(
        "symbol,name,sector,is_shariah\n"
        "OGDC, Oil &amp; Gas Development Company ,OIL &amp; GAS EXPLORATION COMPANIES,true\n"
        "HBL,Habib Bank,COMMERCIAL BANKS,\n",
        encoding="utf-8",
    )
    assert read_listing_csv(path, tmp_path / "q") == [
        ListedInstrument(
            "OGDC", "Oil & Gas Development Company", "OIL & GAS EXPLORATION COMPANIES", True
        ),
        ListedInstrument("HBL", "Habib Bank", "COMMERCIAL BANKS", False),
    ]
