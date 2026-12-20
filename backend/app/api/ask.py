"""'Ask the economy' chat (P4.5): one question in, a cited answer from indexed SBP/PBS docs out."""

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_session
from app.llm.ask import MAX_QUESTION, ask, clean_question

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]


class AskIn(BaseModel):
    question: str = Field(min_length=1, max_length=MAX_QUESTION)
    lang: Literal["en", "ur-roman"] = "en"


class Citation(BaseModel):
    n: int
    title: str
    url: str | None
    published: dt.date | None


class AskOut(BaseModel):
    answer: str
    citations: list[Citation]
    used_fallback: bool


@router.post(
    "/ask",
    response_model=AskOut,
    summary="Answer a question from indexed SBP/PBS documents, citing them as [n]",
)
def post_ask(body: AskIn, session: SessionDep) -> object:
    # shortcut: no rate limit yet; add one before public launch.
    if not clean_question(body.question):
        raise HTTPException(422, "empty question")
    return ask(session, body.question, body.lang)
