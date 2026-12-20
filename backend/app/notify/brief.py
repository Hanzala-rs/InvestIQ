"""Morning brief: deterministic template, no LLM.

python -m app.notify.brief --dry-run   # print each opted-in user's brief
python -m app.notify.brief             # email it (EMAIL_SERVER)
"""

import argparse
import datetime as dt
import os
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import engine
from app.models.auth import NotificationPrefs, NotificationSent, User, Watchlist
from app.models.market import MacroSeries, PriceDaily
from app.models.scores import StockScore
from app.notify.email import body_with_disclaimer, smtp_send

PKT = ZoneInfo("Asia/Karachi")


def build_brief(session: Session, user_id: int, today: dt.date, scores_public: bool) -> str:
    """Only rows dated before `today` (PKT) are read, so the brief never sees later data."""
    lines = [f"InvestIQ morning brief, {today:%d %b %Y}", "", "Your watchlist:"]
    tickers = session.scalars(
        select(Watchlist.ticker).where(Watchlist.user_id == user_id).order_by(Watchlist.ticker)
    ).all()
    for t in tickers:
        px = session.execute(
            select(PriceDaily.close, PriceDaily.date)
            .where(PriceDaily.ticker == t, PriceDaily.date < today)
            .order_by(PriceDaily.date.desc())
            .limit(1)
        ).first()
        line = f"- {t}: " + (
            f"last close PKR {px[0]:,.2f} ({px[1]:%d %b})" if px else "no price yet"
        )
        if scores_public:
            score = session.scalar(
                select(StockScore.total)
                .where(StockScore.ticker == t, StockScore.date < today)
                .order_by(StockScore.date.desc())
                .limit(1)
            )
            if score is not None:
                line += f", score {score:.1f}/100"
        lines.append(line)
    if not tickers:
        lines.append("- (empty) add tickers from any stock page")

    start = dt.datetime.combine(today - dt.timedelta(days=1), dt.time(), PKT)
    alerts = session.scalars(
        select(NotificationSent.message)
        .where(
            NotificationSent.user_id == user_id,
            NotificationSent.sent_at >= start,
            NotificationSent.sent_at < start + dt.timedelta(days=1),
        )
        .order_by(NotificationSent.sent_at)
    ).all()
    lines += ["", "Yesterday's alerts:", *(f"- {m}" for m in alerts or ["none"])]

    macro = session.execute(
        select(MacroSeries.series_id, MacroSeries.value, MacroSeries.unit, MacroSeries.release_date)
        .where(MacroSeries.release_date < today)
        .order_by(MacroSeries.release_date.desc(), MacroSeries.series_id)
        .limit(5)
    ).all()
    lines += ["", "Latest macro releases:"]
    lines += [f"- {s}: {v:,.2f} {u} (released {r:%d %b})" for s, v, u, r in macro] or ["- none"]
    return "\n".join(lines)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dry-run", action="store_true", help="print instead of emailing")
    args = p.parse_args()
    today = dt.datetime.now(PKT).date()
    public = os.environ.get("SCORES_PUBLIC") == "1"
    with Session(engine()) as s:
        users = s.execute(
            select(User.id, User.email)
            .join(NotificationPrefs, NotificationPrefs.user_id == User.id)
            .where(NotificationPrefs.morning_brief)
            .order_by(User.id)
        ).all()
        for uid, addr in users:
            text = build_brief(s, uid, today, public)
            if args.dry_run:
                print(f"=== user {uid} ===\n{body_with_disclaimer(text)}")
            elif addr:
                smtp_send(addr, "InvestIQ morning brief", text)


if __name__ == "__main__":
    main()
