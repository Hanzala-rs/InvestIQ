import datetime as dt
from zoneinfo import ZoneInfo

PKT = ZoneInfo("Asia/Karachi")


def today_pkt() -> dt.date:
    """Default 'today' for date filters: PSX trading dates are Karachi dates."""
    return dt.datetime.now(PKT).date()
