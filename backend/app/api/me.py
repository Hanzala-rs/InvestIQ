"""Signed-in user endpoints: who am I, and my risk/horizon/Shariah profile."""

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db import get_session
from app.models.auth import AuthSession, User, UserProfile

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]
# Auth.js database-session cookie; the __Secure- name is used over HTTPS.
COOKIES = ("__Secure-authjs.session-token", "authjs.session-token")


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


@router.get("/me", response_model=MeOut)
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


@router.put("/me/profile", response_model=ProfileIn)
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
