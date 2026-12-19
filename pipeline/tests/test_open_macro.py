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
    "body", [b"<html>blocked</html>", b"", b"TIME_PERIOD,OBS_VALUE\n2026-10,NaN\n"]
)
def test_rejects_non_data(body: bytes) -> None:
    with pytest.raises(ValueError):
        check_csv(body)
