"""Split documents into chunks: paragraphs/sentences for prose, one chunk per CSV row."""

import csv
import io
import re

_SENTENCE = re.compile(r"(?<=[.!?])\s+")


def chunk_text(text: str, max_chars: int = 1200, overlap: int = 150) -> list[str]:
    """Pack paragraphs (then sentences) into chunks of at most `max_chars`.

    Each chunk after the first starts with the last `overlap` chars of the previous one,
    cut forward to a word boundary. A single sentence longer than `max_chars` is hard-split.
    """
    pieces: list[str] = []
    for para in re.split(r"\n\s*\n", text):
        para = " ".join(para.split())
        if not para:
            continue
        units = [para] if len(para) <= max_chars else _SENTENCE.split(para)
        for unit in units:
            pieces += [unit[i : i + max_chars] for i in range(0, len(unit), max_chars)]

    chunks: list[str] = []
    current = ""
    for piece in pieces:
        if current and len(current) + 1 + len(piece) > max_chars:
            chunks.append(current)
            tail = current[-overlap:] if overlap else ""
            tail = tail[tail.find(" ") + 1 :] if " " in tail else tail
            current = tail if len(tail) + 1 + len(piece) <= max_chars else ""
        current = f"{current} {piece}" if current else piece
    if current:
        chunks.append(current)
    return chunks


def chunk_csv(text: str) -> list[str]:
    """One chunk per catalogue row: `column: value; ...` (series name, unit, frequency, link)."""
    rows = csv.DictReader(io.StringIO(text))
    out = []
    for row in rows:
        fields = [f"{k.strip()}: {v.strip()}" for k, v in row.items() if k and v and v.strip()]
        if fields:
            out.append("; ".join(fields))
    return out
