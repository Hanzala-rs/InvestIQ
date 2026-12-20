"""Explanation cards for one score row (P4.2). Text only explains the stored score."""

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.llm.explain import ScoreNotFound, explain
from app.models.scores import SectorScore, StockScore

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]


class ExplanationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: str
    subject: str
    date: dt.date
    rule_version: str
    lang: str
    text: str
    used_fallback: bool
    prompt_version: str


@router.get(
    "/explanations/{kind}/{subject}",
    response_model=ExplanationOut,
    summary="Short EN or Roman Urdu explanation of one score row (cached)",
    responses={404: {"description": "No score for this subject, date and rule version"}},
)
def get_explanation(
    kind: Literal["sector", "stock"],
    subject: str,
    session: SessionDep,
    rule_version: str = "v1",
    lang: Literal["en", "ur-roman"] = "en",
    date: dt.date | None = None,
) -> object:
    if date is None:  # latest score of this version on or before today (PKT)
        if kind == "sector":
            if not subject.isdigit():
                raise HTTPException(404, "no score")
            q = select(func.max(SectorScore.date)).where(
                SectorScore.sector_id == int(subject), SectorScore.rule_version == rule_version
            )
            date = session.scalar(q.where(SectorScore.date <= today_pkt()))
        else:
            q = select(func.max(StockScore.date)).where(
                StockScore.ticker == subject, StockScore.rule_version == rule_version
            )
            date = session.scalar(q.where(StockScore.date <= today_pkt()))
        if date is None:
            raise HTTPException(404, "no score")
    try:
        return explain(session, kind, subject, date, rule_version, lang)
    except ScoreNotFound as e:
        raise HTTPException(404, str(e)) from e
