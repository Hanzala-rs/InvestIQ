"""Public track record (P5.5): signals_log joined to signal_outcomes. Read-only.

Result of one signal at a horizon (deterministic):
- no outcome recorded yet            -> 'pending' (shown, never hidden)
- tailwind and outcome > 0           -> 'hit';  tailwind and outcome <= 0 -> 'miss'
- headwind and outcome < 0           -> 'hit';  headwind and outcome >= 0 -> 'miss'
- neutral (with an outcome)          -> 'neutral' (no direction, so not counted in the hit rate)
hit_rate = hits / (hits + misses); avg_return is over every row with an outcome.
"""

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models.scores import SignalLog, SignalOutcome

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]
Result = Literal["hit", "miss", "neutral", "pending"]


class TrackItem(BaseModel):
    created_at: dt.datetime
    entity: str
    signal: str
    score: float
    outcome: float | None
    result: Result


class TrackSummary(BaseModel):
    count: int
    with_outcome: int
    hits: int
    misses: int
    hit_rate: float | None
    avg_return: float | None


class TrackRecordOut(BaseModel):
    rule_version: str
    horizon: str
    summary: TrackSummary
    items: list[TrackItem]


def result(signal: str, outcome: float | None) -> Result:
    if outcome is None:
        return "pending"
    if signal == "tailwind":
        return "hit" if outcome > 0 else "miss"
    if signal == "headwind":
        return "hit" if outcome < 0 else "miss"
    return "neutral"


@router.get("/track-record", response_model=TrackRecordOut)
def track_record(
    session: SessionDep,
    rule_version: str,
    horizon: Literal["1m", "3m", "6m"] = "3m",
    limit: Annotated[int, Query(ge=1, le=1000)] = 200,
) -> TrackRecordOut:
    rows = session.execute(
        select(SignalLog, SignalOutcome.value)
        .outerjoin(
            SignalOutcome,
            and_(SignalOutcome.signal_id == SignalLog.id, SignalOutcome.horizon == horizon),
        )
        .where(SignalLog.rule_version == rule_version)
        .order_by(SignalLog.created_at.desc(), SignalLog.id.desc())
        .limit(limit)
    )
    items = [
        TrackItem(
            created_at=s.created_at,
            entity=s.entity,
            signal=s.signal,
            score=float(s.score),
            outcome=None if v is None else float(v),
            result=result(s.signal, None if v is None else float(v)),
        )
        for s, v in rows
    ]
    done = [i.outcome for i in items if i.outcome is not None]
    hits = sum(i.result == "hit" for i in items)
    misses = sum(i.result == "miss" for i in items)
    summary = TrackSummary(
        count=len(items),
        with_outcome=len(done),
        hits=hits,
        misses=misses,
        hit_rate=hits / (hits + misses) if hits + misses else None,
        avg_return=sum(done) / len(done) if done else None,
    )
    return TrackRecordOut(rule_version=rule_version, horizon=horizon, summary=summary, items=items)
