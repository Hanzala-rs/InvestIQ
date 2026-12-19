import logging
from pathlib import Path

import pandera.errors
import pytest

from pipeline.reference.instruments import ListedInstrument, read_listing_csv

HEADER = b"symbol,name,sector,is_shariah\n"


@pytest.mark.parametrize(
    ("body", "error"),
    [
        (b"ogdc,Oil,ENERGY,true\n", pandera.errors.SchemaErrors),  # bad ticker
        (b"HBL,Habib,BANKS,\nHBL,Habib,BANKS,\n", pandera.errors.SchemaErrors),  # duplicate
        (b"HBL,,BANKS,\n", pandera.errors.SchemaErrors),  # empty name
        (b"HBL,Habib,BANKS,maybe\n", pandera.errors.SchemaErrors),  # not boolean-ish
        (b"HBL,Habib," + b"S" * 129 + b",\n", ValueError),  # dataclass length check
    ],
)
def test_bad_file_is_quarantined_and_alerted(
    tmp_path: Path, caplog: pytest.LogCaptureFixture, body: bytes, error: type[Exception]
) -> None:
    src = tmp_path / "listing.csv"
    src.write_bytes(HEADER + body)
    with caplog.at_level(logging.ERROR, logger="investiq.alerts"), pytest.raises(error):
        read_listing_csv(src, tmp_path / "q")
    (copy,) = (tmp_path / "q" / "instruments").iterdir()
    assert copy.name.endswith("_listing.csv")
    assert copy.read_bytes() == src.read_bytes()
    assert "ALERT source=instruments listing.csv failed validation" in caplog.text


def test_missing_column_is_quarantined(tmp_path: Path) -> None:
    src = tmp_path / "listing.csv"
    src.write_bytes(b"symbol,name,sector\nHBL,Habib,BANKS\n")
    with pytest.raises(pandera.errors.SchemaErrors):
        read_listing_csv(src, tmp_path / "q")
    assert len(list((tmp_path / "q" / "instruments").iterdir())) == 1


def test_good_file_is_not_quarantined(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    src = tmp_path / "listing.csv"
    src.write_bytes(HEADER + b"MEBL,Meezan Bank,BANKS,Y\n")
    assert read_listing_csv(src, tmp_path / "q") == [
        ListedInstrument("MEBL", "Meezan Bank", "BANKS", True)
    ]
    assert not (tmp_path / "q").exists()
    assert "ALERT" not in caplog.text


def test_missing_file_alerts(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.ERROR, logger="investiq.alerts"), pytest.raises(OSError):
        read_listing_csv(tmp_path / "nope.csv", tmp_path / "q")
    assert "ALERT source=instruments nope.csv: cannot read listing" in caplog.text


def test_quarantine_failure_keeps_validation_error(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    src = tmp_path / "listing.csv"
    src.write_bytes(HEADER + b"ogdc,Oil,ENERGY,true\n")
    blocked = tmp_path / "q"
    blocked.write_text("not a folder")  # quarantine dir can't be created
    with (
        caplog.at_level(logging.ERROR, logger="investiq.alerts"),
        pytest.raises(pandera.errors.SchemaErrors),
    ):
        read_listing_csv(src, blocked)
    assert "failed validation, quarantine failed" in caplog.text
