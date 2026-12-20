"""Assistant chat (P6): a short conversation in, a cited signal-style answer out."""

import time
from collections import defaultdict, deque
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_session
from app.llm.ask import clean_question
from app.llm.chat import MAX_CHARS, MAX_TURNS, chat

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]
LIMIT, WINDOW_S = 20, 60.0
_hits: defaultdict[str, deque[float]] = defaultdict(deque)


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_CHARS)


class ChatIn(BaseModel):
    messages: list[Turn] = Field(min_length=1, max_length=MAX_TURNS)
    lang: Literal["en", "ur-roman"] = "en"


class Citation(BaseModel):
    n: int
    title: str
    url: str | None


class ChatOut(BaseModel):
    answer: str
    citations: list[Citation]
    used_fallback: bool


def _rate_limit(ip: str) -> None:
    # shortcut: per-process memory, resets on restart and isn't shared across workers;
    # move to Redis before running more than one API worker.
    now, q = time.monotonic(), _hits[ip]
    while q and now - q[0] > WINDOW_S:
        q.popleft()
    if len(q) >= LIMIT:
        raise HTTPException(429, "too many messages, wait a minute")
    q.append(now)


@router.post(
    "/chat",
    response_model=ChatOut,
    summary="Chat with the assistant: answers from InvestIQ scores/data, citing them as [n]",
)
def post_chat(body: ChatIn, request: Request, session: SessionDep) -> object:
    _rate_limit(request.client.host if request.client else "unknown")
    if body.messages[-1].role != "user" or not clean_question(body.messages[-1].content):
        raise HTTPException(422, "the last message must be a non-empty user message")
    return chat(session, [t.model_dump() for t in body.messages], body.lang)
