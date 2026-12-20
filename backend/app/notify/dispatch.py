"""Fan an `alerts` stream entry out to watchlist users on their chosen channels, once each."""

import logging
from collections.abc import Mapping

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.auth import NotificationPrefs, NotificationSent, PushSubscription, User, Watchlist
from app.notify.email import EmailSender, smtp_send
from app.notify.push import PushSender, webpush_send

log = logging.getLogger(__name__)


def alert_id(alert: Mapping[str, str]) -> str:
    return f"{alert['rule_id']}:{alert['ticker']}:{alert['ts']}"


def alert_text(alert: Mapping[str, str]) -> str:
    msg = alert["message"]
    return msg if "(mock feed)" in msg else f"{msg} (mock feed)"


def dispatch(
    session: Session,
    alert: Mapping[str, str],
    send_email: EmailSender = smtp_send,
    send_push: PushSender = webpush_send,
) -> int:
    """Returns how many users were notified. Rows are recorded even with no channel on,
    so the morning brief can list yesterday's alerts."""
    aid, text = alert_id(alert), alert_text(alert)
    users = session.execute(
        select(User.id, User.email, NotificationPrefs.email, NotificationPrefs.push)
        .join(Watchlist, Watchlist.user_id == User.id)
        .join(NotificationPrefs, NotificationPrefs.user_id == User.id)
        .where(Watchlist.ticker == alert["ticker"], NotificationPrefs.alerts_for == "watchlist")
    ).all()
    sent = 0
    for uid, addr, want_email, want_push in users:
        new = session.scalar(
            insert(NotificationSent)
            .values(user_id=uid, alert_id=aid, ticker=alert["ticker"], message=text)
            .on_conflict_do_nothing()
            .returning(NotificationSent.user_id)
        )
        session.commit()  # record before sending: at-most-once beats duplicate alerts
        if new is None:
            continue
        try:
            if want_email and addr:
                send_email(addr, f"InvestIQ alert: {alert['ticker']}", text)
            if want_push:
                for sub in session.scalars(
                    select(PushSubscription).where(PushSubscription.user_id == uid)
                ):
                    send_push(sub, text)
        except Exception:
            log.exception("notification to user %s failed", uid)
            continue
        sent += 1
    return sent
