"""Nearest chunks by cosine distance, with what P4.5 needs to cite them."""

import datetime as dt
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.llm.client import embed
from app.models import RagChunk, RagDocument


@dataclass(frozen=True)
class Hit:
    title: str
    url: str | None
    path: str
    published: dt.date | None
    text: str
    score: float  # cosine similarity, 1 = identical


def search(session: Session, query: str, k: int = 5) -> list[Hit]:
    distance = RagChunk.embedding.cosine_distance(embed([query])[0])
    rows = session.execute(
        select(RagDocument, RagChunk.text, distance)
        .join(RagDocument, RagDocument.id == RagChunk.document_id)
        .order_by(distance)
        .limit(k)
    )
    return [
        Hit(doc.title, doc.url, doc.path, doc.published, text, 1 - float(dist))
        for doc, text, dist in rows
    ]
