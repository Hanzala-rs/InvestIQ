import datetime as dt
from pathlib import Path

import pytest

from pipeline.connectors.open_macro import SOURCES, check_csv, download

GOOD = b"FREQ,TIME_PERIOD,OBS_VALUE\nM,2026-10,276.85\n"
DAY = dt.date(2026, 12, 19)


def test_one_failed_source_does_not_stop_the_others(tmp_path: Path) -> None:
    broken = "imf/cpi_index_monthly.csv"

    def get(url: str) -> bytes:
        if url == SOURCES[broken]:
            raise OSError("down")
        return GOOD

    assert download(tmp_path, DAY, get) == [broken]
    saved = {p.relative_to(tmp_path).as_posix() for p in tmp_path.rglob("*.csv")}
    assert saved == {n.replace("/", "/2026-12-19/") for n in SOURCES if n != broken}


@pytest.mark.parametrize(
    "body",
    [
        b"<html>blocked</html>",
        b"",
        b"TIME_PERIOD,OBS_VALUE\n2026-10,NaN\n",
        b"TIME_PERIOD,OBS_VALUE\n2026-10,1.5\n2026-11\n",  # short row
        b"TIME_PERIOD,OBS_VALUE\n2026-10,1.5\n,2.0\n",  # blank period
        b"TIME_PERIOD,OBS_VALUE\n2026-10,inf\n",
        b"TIME_PERIOD,OBS_VALUE\n2026-10,n/a\n",
    ],
)
def test_rejects_non_data(body: bytes) -> None:
    with pytest.raises(ValueError):
        check_csv(body)


def test_documented_blanks_are_skipped() -> None:
    check_csv(b"TIME_PERIOD,OBS_VALUE\n2026-09,\n2026-10,NaN\n2026-11,1.5\n")


@pytest.mark.parametrize("bad_row", [b"2026-10", b"   ,1", b"2026-10,1,2"])
def test_malformed_retry_keeps_existing_csv(tmp_path: Path, bad_row: bytes) -> None:
    short = "imf/cpi_index_monthly.csv"
    fresh = GOOD.replace(b"276.85", b"280.00")
    download(tmp_path, DAY, lambda url: GOOD)

    def get(url: str) -> bytes:
        return b"TIME_PERIOD,OBS_VALUE\n" + bad_row + b"\n" if url == SOURCES[short] else fresh

    assert download(tmp_path, DAY, get) == [short]
    assert (tmp_path / "imf" / "2026-12-19" / "cpi_index_monthly.csv").read_bytes() == GOOD
    assert len(list(tmp_path.rglob("*.csv"))) == len(SOURCES)


def test_invalid_body_is_quarantined_and_alerted(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    bad_name = "imf/cpi_index_monthly.csv"
    bad = b"<html>blocked</html>"
    download(tmp_path, DAY, lambda url: GOOD)
    caplog.clear()

    assert download(tmp_path, DAY, lambda url: bad if url == SOURCES[bad_name] else GOOD) == [
        bad_name
    ]
    [quarantined] = [p for p in (tmp_path / "quarantine").rglob("*") if p.is_file()]
    assert quarantined.relative_to(tmp_path / "quarantine").as_posix().startswith(bad_name + ".")
    assert quarantined.read_bytes() == bad
    assert (tmp_path / "imf" / "2026-12-19" / "cpi_index_monthly.csv").read_bytes() == GOOD
    assert len(list(tmp_path.rglob("*.csv"))) == len(SOURCES)  # later sources still saved
    alerts = [r.getMessage() for r in caplog.records if r.name == "investiq.alerts"]
    assert len(alerts) == 1 and bad_name in alerts[0] and "quarantined" in alerts[0]


def test_fetch_error_alerts_without_quarantine(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    def get(url: str) -> bytes:
        raise OSError("down")

    assert len(download(tmp_path, DAY, get)) == len(SOURCES)
    assert not (tmp_path / "quarantine").exists()
    alerts = [r for r in caplog.records if r.name == "investiq.alerts"]
    assert len(alerts) == len(SOURCES)


def test_good_run_has_no_quarantine_or_alert(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    assert download(tmp_path, DAY, lambda url: GOOD) == []
    assert not (tmp_path / "quarantine").exists()
    assert not [r for r in caplog.records if r.name == "investiq.alerts"]


def test_quarantine_write_failure_alerts_and_continues(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    bad = "imf/cpi_index_monthly.csv"
    (tmp_path / "quarantine").write_text("not a folder")  # makes every quarantine write fail

    def get(url: str) -> bytes:
        return b"<html>blocked</html>" if url == SOURCES[bad] else GOOD

    assert download(tmp_path, DAY, get) == [bad]
    alerts = [r.getMessage() for r in caplog.records if r.name == "investiq.alerts"]
    assert len(alerts) == 1 and "quarantine failed" in alerts[0]
    assert len(list(tmp_path.rglob("*.csv"))) == len(SOURCES) - 1  # later sources still saved
    saved = {p.relative_to(tmp_path).as_posix(): p.read_bytes() for p in tmp_path.rglob("*.csv")}
    assert saved == {n.replace("/", "/2026-12-19/"): GOOD if n == short else fresh for n in SOURCES}
