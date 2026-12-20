"""Auth.js `@auth/pg-adapter` tables (exact names, camelCase columns) and user profiles."""

import datetime as dt

from sqlalchemy import CHAR, BigInteger, CheckConstraint, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


def user_fk() -> ForeignKey:
    return ForeignKey("users.id", ondelete="CASCADE")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str | None] = mapped_column(String(255))
    email: Mapped[str | None] = mapped_column(String(255), unique=True)
    email_verified: Mapped[dt.datetime | None] = mapped_column("emailVerified")
    image: Mapped[str | None] = mapped_column(Text)


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column("userId", user_fk())
    type: Mapped[str] = mapped_column(String(255))
    provider: Mapped[str] = mapped_column(String(255))
    provider_account_id: Mapped[str] = mapped_column("providerAccountId", String(255))
    refresh_token: Mapped[str | None] = mapped_column(Text)
    access_token: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[int | None] = mapped_column(BigInteger)
    id_token: Mapped[str | None] = mapped_column(Text)
    scope: Mapped[str | None] = mapped_column(Text)
    session_state: Mapped[str | None] = mapped_column(Text)
    token_type: Mapped[str | None] = mapped_column(Text)


class AuthSession(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column("userId", user_fk())
    expires: Mapped[dt.datetime]
    session_token: Mapped[str] = mapped_column("sessionToken", String(255), unique=True)


class VerificationToken(Base):
    __tablename__ = "verification_token"

    identifier: Mapped[str] = mapped_column(Text, primary_key=True)
    expires: Mapped[dt.datetime]
    token: Mapped[str] = mapped_column(Text, primary_key=True)


class UserProfile(Base):
    __tablename__ = "user_profiles"
    __table_args__ = (
        CheckConstraint("risk_level IN ('low', 'medium', 'high')", name="risk_level"),
        CheckConstraint("horizon IN ('short', 'medium', 'long')", name="horizon"),
    )

    user_id: Mapped[int] = mapped_column(user_fk(), primary_key=True)
    risk_level: Mapped[str] = mapped_column(String(8), server_default="medium")
    horizon: Mapped[str] = mapped_column(String(8), server_default="medium")
    shariah_only: Mapped[bool] = mapped_column(server_default="false")
    updated_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class SigninThrottle(Base):
    """Sign-in emails per address in a fixed 15-minute window (web/lib/signin-throttle.ts)."""

    __tablename__ = "signin_throttle"

    key: Mapped[str] = mapped_column(CHAR(64), primary_key=True)  # sha256 hex of the email
    window_start: Mapped[dt.datetime]
    sent: Mapped[int]


class Watchlist(Base):
    __tablename__ = "watchlist"

    user_id: Mapped[int] = mapped_column(user_fk(), primary_key=True)
    ticker: Mapped[str] = mapped_column(
        String(16), ForeignKey("instruments.ticker"), primary_key=True
    )
    added_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class NotificationPrefs(Base):
    """Per-user channels (P5.4). No row = everything off."""

    __tablename__ = "notification_prefs"
    __table_args__ = (CheckConstraint("alerts_for IN ('watchlist', 'off')", name="alerts_for"),)

    user_id: Mapped[int] = mapped_column(user_fk(), primary_key=True)
    email: Mapped[bool] = mapped_column(server_default="false")
    push: Mapped[bool] = mapped_column(server_default="false")
    morning_brief: Mapped[bool] = mapped_column(server_default="false")
    alerts_for: Mapped[str] = mapped_column(String(16), server_default="watchlist")
    updated_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    endpoint: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[int] = mapped_column(user_fk(), index=True)
    p256dh: Mapped[str] = mapped_column(Text)
    auth: Mapped[str] = mapped_column(Text)
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())


class NotificationSent(Base):
    """One row per (user, alert): dedupes sends and feeds the morning brief's alert list."""

    __tablename__ = "notifications_sent"

    user_id: Mapped[int] = mapped_column(user_fk(), primary_key=True)
    alert_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    ticker: Mapped[str] = mapped_column(String(16))
    message: Mapped[str] = mapped_column(Text)
    sent_at: Mapped[dt.datetime] = mapped_column(server_default=func.now(), index=True)
