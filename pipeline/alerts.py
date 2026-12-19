"""Failure alerts for pipeline sources: one call site so every connector reports the same way."""

import logging

log = logging.getLogger("investiq.alerts")


def alert(source: str, message: str) -> None:
    # shortcut: log-only; send to a real channel (Slack/email) once Hanzala picks one (P1.10).
    log.error("ALERT source=%s %s", source, message)
