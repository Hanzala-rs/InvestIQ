"""Signed-in user endpoints: who am I, and my risk/horizon/Shariah profile."""

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db import get_session
from app.models.auth import AuthSession, User, UserProfile, Watchlist
from app.models.market import Instrument

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]
# Auth.js database-session cookie; the __Secure- name is used over HTTPS.
COOKIES = ("__Secure-authjs.session-token", "authjs.session-token")
MAX_WATCHLIST = 50
NOT_SIGNED_IN: dict[int | str, dict[str, str]] = {401: {"description": "Not signed in"}}


def current_user(request: Request, session: SessionDep) -> User:
    token = next((request.cookies[c] for c in COOKIES if c in request.cookies), None)
    user = None
    if token:
        user = session.scalar(
            select(User)
            .join(AuthSession, AuthSession.user_id == User.id)
            .where(
                AuthSession.session_token == token,
                AuthSession.expires > dt.datetime.now(dt.UTC),
            )
        )
    if user is None:
        raise HTTPException(401, "not signed in")
    return user


UserDep = Annotated[User, Depends(current_user)]


class ProfileIn(BaseModel):
    risk_level: Literal["low", "medium", "high"]
    horizon: Literal["short", "medium", "long"]
    shariah_only: bool


class MeOut(BaseModel):
    id: int
    email: str | None
    name: str | None
    profile: ProfileIn


@router.get(
    "/me", response_model=MeOut, summary="Signed-in user and profile", responses=NOT_SIGNED_IN
)
def me(user: UserDep, session: SessionDep) -> MeOut:
    p = session.get(UserProfile, user.id)
    profile = (
        ProfileIn.model_validate(
            {"risk_level": p.risk_level, "horizon": p.horizon, "shariah_only": p.shariah_only}
        )
        if p
        else ProfileIn(risk_level="medium", horizon="medium", shariah_only=False)
    )
    return MeOut(id=user.id, email=user.email, name=user.name, profile=profile)


@router.put(
    "/me/profile", response_model=ProfileIn, summary="Save my profile", responses=NOT_SIGNED_IN
)
def put_profile(body: ProfileIn, user: UserDep, session: SessionDep) -> ProfileIn:
    values = body.model_dump()
    session.execute(
        insert(UserProfile)
        .values(user_id=user.id, updated_at=func.now(), **values)
        .on_conflict_do_update(
            index_elements=[UserProfile.user_id], set_={**values, "updated_at": func.now()}
        )
    )
    session.commit()
    return body


class WatchItem(BaseModel):
    ticker: str
    name: str
    added_at: dt.datetime


@router.get(
    "/me/watchlist", response_model=list[WatchItem], summary="My watchlist", responses=NOT_SIGNED_IN
)
def get_watchlist(user: UserDep, session: SessionDep) -> list[WatchItem]:
    rows = session.execute(
        select(Watchlist.ticker, Instrument.name, Watchlist.added_at)
        .join(Instrument, Instrument.ticker == Watchlist.ticker)
        .where(Watchlist.user_id == user.id)
        .order_by(Watchlist.added_at, Watchlist.ticker)
    )
    return [WatchItem(ticker=t, name=n, added_at=a) for t, n, a in rows]


@router.put(
    "/me/watchlist/{ticker}",
    response_model=list[WatchItem],
    summary="Add a ticker to my watchlist (idempotent)",
    responses={
        **NOT_SIGNED_IN,
        404: {"description": "Unknown ticker"},
        409: {"description": "Watchlist full"},
    },
)
def add_watch(ticker: str, user: UserDep, session: SessionDep) -> list[WatchItem]:
    if session.get(Instrument, ticker) is None:
        raise HTTPException(404, "unknown ticker")
    # Row lock held until commit serialises concurrent adds, so the cap can't be overshot.
    session.execute(select(User.id).where(User.id == user.id).with_for_update())
    mine = session.scalars(select(Watchlist.ticker).where(Watchlist.user_id == user.id)).all()
    if ticker not in mine and len(mine) >= MAX_WATCHLIST:
        raise HTTPException(409, f"watchlist is limited to {MAX_WATCHLIST} tickers")
    session.execute(
        insert(Watchlist).values(user_id=user.id, ticker=ticker).on_conflict_do_nothing()
    )
    session.commit()
    return get_watchlist(user, session)


@router.delete(
    "/me/watchlist/{ticker}",
    status_code=204,
    response_class=Response,
    summary="Remove a ticker from my watchlist (idempotent)",
    responses=NOT_SIGNED_IN,
)
def remove_watch(ticker: str, user: UserDep, session: SessionDep) -> None:
    session.execute(
        delete(Watchlist).where(Watchlist.user_id == user.id, Watchlist.ticker == ticker)
    )
    session.commit()
