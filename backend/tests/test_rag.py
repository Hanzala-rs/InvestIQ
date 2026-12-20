"""RAG index (P4.4): chunking, fake embeddings, per-file re-ingestion."""

from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from app.llm.client import embed
from app.rag.chunk import chunk_csv, chunk_text
from app.rag.ingest import ingest_dir
from app.rag.search import search


def test_chunks_respect_size_and_overlap() -> None:
    text = "\n\n".join(f"Paragraph {i} talks about inflation and rates." for i in range(40))
    chunks = chunk_text(text, max_chars=200, overlap=50)
    assert len(chunks) > 5 and all(len(c) <= 200 for c in chunks)
    assert chunks[1].split()[0] in chunks[0][-50:]  # next chunk starts inside the overlap
    assert chunks[0].startswith("Paragraph 0") and "Paragraph 39" in chunks[-1]


def test_fake_embed_is_deterministic_unit_vector(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "fake")
    monkeypatch.setenv("EMBED_DIM", "8")
    a, b, c = embed(["cpi", "cpi", "policy rate"])
    assert a == b != c and len(a) == 8
    assert abs(sum(x * x for x in a) - 1) < 1e-9


def test_catalogue_rows_become_one_chunk_each() -> None:
    csv_text = "Series,Unit,Frequency,Link\nCPI YoY,%,Monthly,https://x/cpi\nM2,PKR mn,,\n"
    assert chunk_csv(csv_text) == [
        "Series: CPI YoY; Unit: %; Frequency: Monthly; Link: https://x/cpi",
        "Series: M2; Unit: PKR mn",
    ]


@pytest.mark.db
def test_reingest_touches_only_the_changed_file(
    scratch_db_url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "fake")
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    (tmp_path / "sbp").mkdir()
    (tmp_path / "pbs").mkdir()
    report = tmp_path / "sbp" / "mps.txt"
    report.write_text("Policy rate held steady.\n\nInflation eased.")
    (tmp_path / "pbs" / "cpi.md").write_text("CPI rose 4 percent.")
    engine = sa.create_engine(scratch_db_url)

    def chunk_ids(s: Session) -> set[int]:
        return set(s.scalars(sa.text("SELECT id FROM rag_chunks")))

    try:
        with Session(engine) as s:
            assert set(ingest_dir(s, tmp_path).values()) == {"added"}
            before = chunk_ids(s)
            assert set(ingest_dir(s, tmp_path).values()) == {"unchanged"}
            report.write_text("Policy rate cut by 100 bps.")
            out = ingest_dir(s, tmp_path)
            assert sorted(out.values()) == ["unchanged", "updated"]
            after = chunk_ids(s)
            assert len(before - after) == 1 and len(after - before) == 1  # only mps.txt redone
            assert search(s, "Policy rate cut by 100 bps.", k=1)[0].title == "mps"
    finally:
        engine.dispose()
