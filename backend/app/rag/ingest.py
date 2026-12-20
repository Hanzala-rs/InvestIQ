"""Ingest local files into the RAG index; one file at a time, no full rebuild (ADR-015).

Reads only files someone placed on disk (default `RAG_DATA_DIR`); never downloads.
CLI: `python -m app.rag.ingest <dir> [--source sbp|pbs|datamatrix]`.
"""

import argparse
import datetime as dt
import hashlib
import logging
import os
from pathlib import Path
from typing import Literal

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.llm.client import embed
from app.models import RagChunk, RagDocument
from app.rag.chunk import chunk_csv, chunk_text

log = logging.getLogger("investiq.rag")

Outcome = Literal["added", "updated", "unchanged", "skipped"]
SOURCES = ("sbp", "pbs", "datamatrix")
EMBED_BATCH = 64


def ingest_file(
    session: Session,
    path: Path,
    source: str,
    *,
    title: str | None = None,
    url: str | None = None,
    published: dt.date | None = None,
) -> Outcome:
    """Index one file. Same path + same sha256 → no work. Caller commits."""
    if source not in SOURCES:
        raise ValueError(f"unknown source {source!r}")
    suffix = path.suffix.lower()
    if suffix not in (".txt", ".md", ".csv"):
        # shortcut: PDFs are skipped (no pypdf dep yet); add it when real reports arrive.
        log.info("rag_skip path=%s reason=unsupported_type", path)
        return "skipped"
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    key = path.resolve().as_posix()
    doc = session.scalar(select(RagDocument).where(RagDocument.path == key))
    if doc is not None and doc.sha256 == digest:
        return "unchanged"

    text = data.decode("utf-8-sig", errors="replace")
    chunks = chunk_csv(text) if suffix == ".csv" else chunk_text(text)
    outcome: Outcome = "updated" if doc else "added"
    if doc is None:
        doc = RagDocument(path=key)
        session.add(doc)
    else:
        session.execute(delete(RagChunk).where(RagChunk.document_id == doc.id))
    doc.source, doc.sha256 = source, digest
    doc.title = title or doc.title or path.stem
    doc.url = url or doc.url
    doc.published = published or doc.published
    doc.ingested_at = dt.datetime.now(dt.UTC)
    session.flush()

    for start in range(0, len(chunks), EMBED_BATCH):
        batch = chunks[start : start + EMBED_BATCH]
        for i, (chunk, vec) in enumerate(zip(batch, embed(batch), strict=True)):
            session.add(RagChunk(document_id=doc.id, ord=start + i, text=chunk, embedding=vec))
    session.flush()
    log.info("rag_ingest path=%s outcome=%s chunks=%d", key, outcome, len(chunks))
    return outcome


def ingest_dir(session: Session, root: Path, source: str | None = None) -> dict[str, Outcome]:
    """Walk `root`. Source = `source`, else the first folder under root (sbp/pbs/datamatrix)."""
    results: dict[str, Outcome] = {}
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        src = source or path.relative_to(root).parts[0]
        if src not in SOURCES:
            log.info("rag_skip path=%s reason=no_source", path)
            continue
        results[str(path)] = ingest_file(session, path, src)
        session.commit()  # per file: a failure later keeps earlier files indexed
    return results


def main() -> None:
    from app.db import engine

    parser = argparse.ArgumentParser(description="Index local SBP/PBS/Data Matrix files.")
    parser.add_argument("dir", nargs="?", default=os.environ.get("RAG_DATA_DIR", "data/rag"))
    parser.add_argument("--source", choices=SOURCES)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    with Session(engine()) as session:
        results = ingest_dir(session, Path(args.dir), args.source)
    for outcome in ("added", "updated", "unchanged", "skipped"):
        print(outcome, sum(1 for o in results.values() if o == outcome))


if __name__ == "__main__":
    main()
