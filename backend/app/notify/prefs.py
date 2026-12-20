"""Notification channel preferences: schema + load/save."""

from typing import Literal

from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.auth import NotificationPrefs


class Prefs(BaseModel):
    email: bool = False
    push: bool = False
    morning_brief: bool = False
    alerts_for: Literal["watchlist", "off"] = "watchlist"


def load(session: Session, user_id: int) -> Prefs:
    row = session.get(NotificationPrefs, user_id)
    if row is None:
        return Prefs()
    return Prefs.model_validate(row, from_attributes=True)


def save(session: Session, user_id: int, prefs: Prefs) -> None:
    values = prefs.model_dump()
    session.execute(
        insert(NotificationPrefs)
        .values(user_id=user_id, updated_at=func.now(), **values)
        .on_conflict_do_update(
            index_elements=[NotificationPrefs.user_id], set_={**values, "updated_at": func.now()}
        )
    )
    session.commit()
