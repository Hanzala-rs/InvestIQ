"""My notification channels and browser push subscriptions (P5.4)."""

from typing import Annotated

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert

from app.api.me import NOT_SIGNED_IN, SessionDep, UserDep
from app.models.auth import PushSubscription
from app.notify import prefs
from app.notify.prefs import Prefs

router = APIRouter(prefix="/api/me")

# Browser push services are HTTPS; the server later POSTs to this URL, so nothing else is accepted.
Endpoint = Annotated[str, Field(pattern=r"^https://", max_length=2048)]


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=256)
    auth: str = Field(max_length=64)


class PushSubIn(BaseModel):
    endpoint: Endpoint
    keys: PushKeys


@router.get(
    "/notifications",
    response_model=Prefs,
    summary="My notification channels",
    responses=NOT_SIGNED_IN,
)
def get_prefs(user: UserDep, session: SessionDep) -> Prefs:
    return prefs.load(session, user.id)


@router.put(
    "/notifications",
    response_model=Prefs,
    summary="Save my notification channels",
    responses=NOT_SIGNED_IN,
)
def put_prefs(body: Prefs, user: UserDep, session: SessionDep) -> Prefs:
    prefs.save(session, user.id, body)
    return body


@router.post(
    "/push-subscriptions",
    status_code=204,
    response_class=Response,
    summary="Register this browser for push (idempotent)",
    responses=NOT_SIGNED_IN,
)
def add_push(body: PushSubIn, user: UserDep, session: SessionDep) -> None:
    values = {"user_id": user.id, "p256dh": body.keys.p256dh, "auth": body.keys.auth}
    session.execute(
        insert(PushSubscription)
        .values(endpoint=body.endpoint, **values)
        .on_conflict_do_update(index_elements=[PushSubscription.endpoint], set_=values)
    )
    session.commit()


@router.delete(
    "/push-subscriptions",
    status_code=204,
    response_class=Response,
    summary="Unregister a browser from push (idempotent)",
    responses=NOT_SIGNED_IN,
)
def remove_push(user: UserDep, session: SessionDep, endpoint: Annotated[str, Query()]) -> None:
    session.execute(
        delete(PushSubscription).where(
            PushSubscription.user_id == user.id, PushSubscription.endpoint == endpoint
        )
    )
    session.commit()
