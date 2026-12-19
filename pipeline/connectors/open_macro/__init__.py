"""Raw CSV download of Pakistan macro data from the public IMF and BIS data APIs.

Run: `uv run python -m pipeline.connectors.open_macro <output dir>`. See README.md here.
"""

import csv
import datetime as dt
import logging
import math
from collections.abc import Callable
from pathlib import Path
from urllib.request import Request, urlopen

from pipeline.alerts import alert

log = logging.getLogger(__name__)

IMF = "https://api.imf.org/external/sdmx/2.1/data"
BIS = "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_XRU/1.0"
IMF_CSV = "application/vnd.sdmx.data+csv"

SOURCES = {
    "imf/cpi_index_monthly.csv": f"{IMF}/CPI/PAK.CPI._T.IX.M",
    "imf/usdpkr_monthly.csv": f"{IMF}/ER/PAK.XDC_USD..M",
    "imf/interest_rates_monthly_to_2021.csv": f"{IMF}/MFS_IR/PAK..M",
    "imf/reserves_ex_gold_usd_monthly.csv": f"{IMF}/IL/PAK.RXF11_REVS.USD.M",
    "imf/private_sector_credit_pkr_monthly.csv": f"{IMF}/MFS_ODC/PAK.ODCORP_A_ACO_PS_ODCS.XDC.M",
    "imf/remittances_usd_quarterly.csv": f"{IMF}/BOP/PAK.CD_T.D752_S1W.USD.Q",
    "imf/commodities_usd_monthly.csv": f"{IMF}/PCPS/G001.PGOLD+POILBRE+PCOTTIND.USD.M",
    "bis/usdpkr_daily_to_2019.csv": f"{BIS}/D.PK?format=csv",
    "bis/usdpkr_monthly.csv": f"{BIS}/M.PK?format=csv",
}


def fetch(url: str) -> bytes:
    accept = IMF_CSV if url.startswith(IMF) else "*/*"
    request = Request(url, headers={"Accept": accept, "User-Agent": "InvestIQ-pipeline/0.1"})
    with urlopen(request, timeout=180) as response:
        body: bytes = response.read()
    return body


def check_csv(body: bytes) -> None:
    rows = csv.DictReader(body.decode("utf-8-sig").splitlines())
    if not {"TIME_PERIOD", "OBS_VALUE"} <= set(rows.fieldnames or []):
        raise ValueError("not an SDMX CSV")
    found = False
    for row in rows:
        value = row["OBS_VALUE"]
        # None key = surplus fields, None value = short row
        if None in row or None in row.values() or not row["TIME_PERIOD"].strip():
            raise ValueError(f"malformed row {row}")
        if value in ("", "NaN"):  # IMF/BIS mark missing observations this way
            continue
        if not math.isfinite(float(value)):  # float() raises on non-numeric
            raise ValueError(f"non-finite value {row}")
        found = True
    if not found:
        raise ValueError("no observations")


def download(out: Path, day: dt.date, get: Callable[[str], bytes] = fetch) -> list[str]:
    """Saves each source as <out>/<provider>/<day>/<file>; returns the ones that failed.

    Invalid bodies go to <out>/quarantine/<provider>/<file>.<UTC stamp>; every failure alerts.
    """
    failed = []
    for name, url in SOURCES.items():
        provider, filename = name.split("/")
        try:
            body = get(url)
        except Exception as error:  # one broken source must not stop the others
            log.exception("%s fetch failed", name)
            alert("open_macro", f"{name}: fetch failed: {error!r}")
            failed.append(name)
            continue
        try:
            check_csv(body)
        except Exception as error:  # csv.Error and UnicodeDecodeError too
            # No .csv suffix and a separate folder, so nothing globbing good data picks it up.
            stamp = dt.datetime.now(dt.UTC).strftime("%Y%m%dT%H%M%S%fZ")
            bad = out / "quarantine" / f"{name}.{stamp}"
            try:
                bad.parent.mkdir(parents=True, exist_ok=True)
                bad.write_bytes(body)
                where = f"quarantined at {bad}"
            except OSError as qerr:  # a storage error must not stop later sources
                where = f"quarantine failed ({qerr})"
            alert("open_macro", f"{name}: invalid body ({error}), {where}")
            failed.append(name)
            continue
        path = out / provider / day.isoformat() / filename
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(body)
        except OSError as error:
            alert("open_macro", f"{name}: save failed: {error}")
            failed.append(name)
            continue
        log.info("saved %s", path)
    return failed
