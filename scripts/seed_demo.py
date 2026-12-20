"""DEMO data for a local look at the UI. Synthetic numbers, NOT real market data.

Wipes and refills prices, instruments, macro_series and sector_scores; refuses non-local databases.

Scores come from the real pipeline (macro_factor, compose, write_sector_scores, log_signals).
Run from the repo root (Linux/mac use backend:. ; Windows Git Bash use "backend;."):
    PYTHONPATH=backend:. \
    DATABASE_URL=postgresql+psycopg://investiq:change-me@localhost:5432/investiq \
        uv run python scripts/seed_demo.py
"""

import datetime as dt
import math
import os
import random
from decimal import Decimal

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.models.market import Instrument, MacroSeries, PriceDaily, Sector
from pipeline.rules.loader import V1, load_rules
from pipeline.scoring.composer import compose, write_sector_scores
from pipeline.scoring.macro import Observation, macro_factor
from pipeline.scoring.signals import log_signals

R = random.Random(7)
rules = load_rules(V1)
URL = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://", 1)
if sa.engine.make_url(URL).host not in ("localhost", "127.0.0.1"):
    raise SystemExit("seed_demo: refusing to write demo data to a non-local database")
engine = sa.create_engine(URL)
TODAY = dt.date.today()

TICKERS = {  # rule_group -> demo tickers (synthetic prices)
    "banks": [
        ("HBL", "Habib Bank", False),
        ("MEBL", "Meezan Bank", True),
        ("UBL", "United Bank", False),
    ],
    "cement": [("LUCK", "Lucky Cement", True), ("DGKC", "D.G. Khan Cement", True)],
    "fertilizer": [("ENGRO", "Engro Corporation", True), ("FFC", "Fauji Fertilizer", True)],
    "oil_gas_exploration": [
        ("OGDC", "Oil & Gas Development", True),
        ("PPL", "Pakistan Petroleum", True),
    ],
    "oil_marketing": [("PSO", "Pakistan State Oil", True)],
    "technology": [("SYS", "Systems Ltd", True)],
    "power": [("HUBC", "Hub Power", True)],
    "autos": [("INDU", "Indus Motor", True)],
    "textiles": [("NML", "Nishat Mills", True)],
}

# monthly macro paths (start, monthly drift, noise, unit, source)
MACRO = {
    "SBP_POLICY_RATE": (22.0, -0.30, 0.0, "pct", "SBP"),
    "PBS_CPI_INDEX": (250.0, 1.2, 0.6, "index", "PBS"),
    "SBP_USDPKR": (285.0, -0.15, 0.8, "pkr", "SBP"),
    "SBP_REMITTANCES": (2600.0, 25.0, 90.0, "usd_mn", "SBP"),
    "SBP_PRIVATE_CREDIT": (8800.0, 45.0, 60.0, "pkr_bn", "SBP"),
    "SBP_FX_RESERVES": (8000.0, 180.0, 150.0, "usd_mn", "SBP"),
    "BRENT_USD": (82.0, -0.3, 2.5, "usd", "ICE"),
}


def month_ends(n: int) -> list[dt.date]:
    first = TODAY.replace(day=1)
    out = []
    for i in range(n, 0, -1):
        y, m = divmod(first.year * 12 + first.month - 1 - i, 12)
        nxt = dt.date(y + (m + 1) // 12, (m + 1) % 12 + 1, 1)
        out.append(nxt - dt.timedelta(days=1))
    return out


with Session(engine) as s:
    s.execute(
        sa.text(
            "TRUNCATE prices_daily, instruments, sector_scores, macro_series"
            " RESTART IDENTITY CASCADE"
        )
    )
    existing = {x.name for x in s.scalars(sa.select(Sector))}
    next_id = (s.scalar(sa.select(sa.func.max(Sector.id))) or 0) + 1
    for name, group in rules.sector_map.items():
        if name not in existing:
            s.add(Sector(id=next_id, name=name, rule_group=group))
            next_id += 1
    s.flush()
    by_group: dict[str, Sector] = {}
    for sec in s.scalars(sa.select(Sector)):
        by_group.setdefault(sec.rule_group, sec)

    days = [TODAY - dt.timedelta(days=i) for i in range(190, 0, -1)]
    days = [d for d in days if d.weekday() < 5]
    for group, items in TICKERS.items():
        sec = by_group.get(group)
        if sec is None:
            continue
        for ticker, name, shariah in items:
            s.add(Instrument(ticker=ticker, name=name, sector_id=sec.id, is_shariah=shariah))
            s.flush()
            p = R.uniform(80, 900)
            for d in days:
                o = p
                p = max(5.0, p * (1 + R.gauss(0.0006, 0.017)))
                hi, lo = max(o, p) * (1 + R.random() * 0.01), min(o, p) * (1 - R.random() * 0.01)
                s.add(
                    PriceDaily(
                        ticker=ticker,
                        date=d,
                        open=Decimal(f"{o:.2f}"),
                        high=Decimal(f"{hi:.2f}"),
                        low=Decimal(f"{lo:.2f}"),
                        close=Decimal(f"{p:.2f}"),
                        volume=R.randint(50_000, 4_000_000),
                    )
                )

    for sid, (v, drift, noise, unit, src) in MACRO.items():
        for i, period in enumerate(month_ends(48)):
            v = (
                v
                + drift
                + R.gauss(0, noise)
                + (0.4 * math.sin(i / 4) if sid == "SBP_POLICY_RATE" else 0)
            )
            if sid == "SBP_POLICY_RATE":
                v = round(max(7.0, v) * 2) / 2
            s.add(
                MacroSeries(
                    series_id=sid,
                    period=period,
                    release_date=period + dt.timedelta(days=18),
                    value=Decimal(f"{v:.4f}"),
                    unit=unit,
                    source=src,
                )
            )
    s.flush()

    obs_all = [
        Observation(m.series_id, m.period, m.release_date, float(m.value))
        for m in s.scalars(sa.select(MacroSeries))
    ]
    for as_of in month_ends(8)[:-1] + [TODAY]:
        obs = [o for o in obs_all if o.release_date <= as_of]
        write_sector_scores(
            s, as_of, rules, compose(rules, {"macro": macro_factor(rules, obs, as_of)})
        )
    s.flush()
    n = log_signals(s, rules, compose(rules, {"macro": macro_factor(rules, obs_all, TODAY)}))
    s.commit()
    print("sectors", len(by_group), "| scored dates 8 | signals logged", n)
