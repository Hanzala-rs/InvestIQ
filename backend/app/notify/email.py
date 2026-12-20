"""SMTP email from EMAIL_SERVER (same URL as web sign-in; Mailpit in dev)."""

import os
import smtplib
from collections.abc import Callable
from email.message import EmailMessage
from urllib.parse import unquote, urlsplit

# §1 disclaimer, required in every email.
DISCLAIMER = "Educational information, not investment advice."

EmailSender = Callable[[str, str, str], None]  # (to, subject, body)


def body_with_disclaimer(text: str) -> str:
    return f"{text}\n\n—\n{DISCLAIMER}\n"


def smtp_send(to: str, subject: str, body: str) -> None:
    url = urlsplit(os.environ["EMAIL_SERVER"])
    msg = EmailMessage()
    msg["From"] = os.environ.get("EMAIL_FROM", "InvestIQ <no-reply@localhost>")
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body_with_disclaimer(body))
    cls = smtplib.SMTP_SSL if url.scheme == "smtps" else smtplib.SMTP
    with cls(url.hostname or "localhost", url.port or 25, timeout=10) as s:
        if url.username:
            if cls is smtplib.SMTP:
                s.starttls()
            s.login(unquote(url.username), unquote(url.password or ""))
        s.send_message(msg)
