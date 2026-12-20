"""Web push with VAPID keys from env. pywebpush is optional (not a dependency yet)."""

import importlib
import json
import logging
import os
from collections.abc import Callable

from app.models.auth import PushSubscription

log = logging.getLogger(__name__)

PushSender = Callable[[PushSubscription, str], None]  # (subscription, text)


def webpush_send(sub: PushSubscription, text: str) -> None:
    # shortcut: push needs `pywebpush` (pulls cryptography + http-ece); add it when push goes live.
    try:
        webpush = importlib.import_module("pywebpush").webpush
    except ImportError:
        log.warning("pywebpush not installed; push skipped")
        return
    webpush(
        subscription_info={
            "endpoint": sub.endpoint,
            "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
        },
        data=json.dumps({"title": "InvestIQ", "body": text}),
        vapid_private_key=os.environ["VAPID_PRIVATE_KEY"],
        vapid_claims={"sub": os.environ["VAPID_SUBJECT"]},
        timeout=10,
    )
