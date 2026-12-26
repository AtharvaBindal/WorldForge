"""Autonomous Document Organizer & Chunking Engine.

Classifies extracted files, detects book/part/chapter numbering without blindly
trusting alphabetical order, records ordering uncertainty, separates
Reading Order from In-Universe Chronology, detects duplicates, and chunks text
preserving page & heading provenance.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.intelligence.parsers import ExtractedPage, ParsedDocument

BOOK_RE = re.compile(r"\b(?:book|volume|vol\.?|part|season)\s*0*(\d+)\b", re.IGNORECASE)
CHAPTER_RE = re.compile(r"\b(?:chapter|ch\.?|ep\.?|episode)\s*0*(\d+)\b", re.IGNORECASE)
YEAR_HINT_RE = re.compile(
    r"\b(?:year|yr\.?)\s*(-?\d{1,6})(?:\s*(?:AE|AF|BC|AD|BCE|CE))?\b", re.IGNORECASE
)
LEADING_NUM_RE = re.compile(r"^0*(\d{1,4})[\s._-]+")

CLASSIFICATION_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("character_profile", ("character", "characters", "cast", "profile", "profiles", "bios", "biography", "protagonist", "dossier")),
    ("faction", ("faction", "factions", "guild", "guilds", "empire", "kingdom", "syndicate", "organization", "government", "house")),
    ("location", ("location", "locations", "atlas", "geography", "city", "cities", "planet", "station", "world map", "realm")),
    ("timeline", ("timeline", "chronology", "history", "historical", "era", "eras", "calendar")),
    ("chapter_bible", ("bible", "outline", "summary", "summaries", "recap", "beats", "chapter guide")),
    ("world_structure", ("worldbuilding", "world structure", "magic system", "power system", "rules", "technology", "species", "bloodline", "lore")),
    ("side_story", ("side story", "side stories", "interlude", "bonus", "extra", "novella", "vignette")),
    ("historical_record", ("archive", "record", "codex", "log", "journal", "diary", "letter", "treaty")),
    ("chapter", ("chapter", "chapters", "prologue", "epilogue", "book ", "manuscript", "draft")),
]


@dataclass
class OrganizedDocMeta:
    doc_kind: str
    book_title: str
    book_number: int | None
    chapter_number: int | None
    reading_order_index: int | None
    order_confidence: float
    order_uncertainty_note: str
    chronology_hint: str
    chronology_year: int | None


@dataclass
class ChunkSpec:
    chunk_index: int
    page_start: int | None
    page_end: int | None
    heading: str
    text: str
    token_estimate: int


def classify_document(source_path: str, filename: str, parsed: ParsedDocument) -> str:
    hay_path = f"{source_path} {filename}".lower().replace("_", " ").replace("-", " ")
    sample_head = " ".join(parsed.headings[:8]).lower()
    opening = parsed.full_text[:600].lower()

    # Check folder/filename signals first (strongest intent signal)
    for kind, keywords in CLASSIFICATION_RULES:
        if any(kw in hay_path for kw in keywords):
            # Distinguish explicit chapter inside a side-story folder
            if kind == "chapter" and "side stor" in hay_path:
                return "side_story"
            return kind

    # Check headings and opening text
    if CHAPTER_RE.search(sample_head) or "prologue" in sample_head or "epilogue" in sample_head:
        return "chapter"
    for kind, keywords in CLASSIFICATION_RULES:
        if any(kw in sample_head for kw in keywords):
            return kind

    # Long narrative prose heuristic (dialogue + paragraphs)
    if parsed.word_count >= 500 and (opening.count('"') >= 2 or opening.count("“") >= 2):
        return "chapter"

    if parsed.word_count == 0:
        return "unclassified"
    return "lore"


def extract_structure_metadata(source_path: str, filename: str, parsed: ParsedDocument) -> OrganizedDocMeta:
    doc_kind = classify_document(source_path, filename, parsed)
    combined_path = f"{source_path}".replace("_", " ").replace("-", " ")
    head_text = " ".join(parsed.headings[:6])

    # Book detection from folder path or headings
    book_number: int | None = None
    book_title = ""
    parts = source_path.split("/")
    for seg in parts[:-1]:
        m = BOOK_RE.search(seg.replace("_", " "))
        if m:
            book_number = int(m.group(1))
            book_title = seg
            break
    if book_number is None:
        m = BOOK_RE.search(f"{filename} {head_text}")
        if m:
            book_number = int(m.group(1))
            book_title = f"Book {book_number}"

    # Chapter number detection
    chapter_number: int | None = None
    order_confidence = 0.5
    uncertainty = ""

    ch_match = CHAPTER_RE.search(f"{filename} {head_text}")
    if ch_match:
        chapter_number = int(ch_match.group(1))
        order_confidence = 0.94
    elif "prologue" in f"{filename} {head_text}".lower():
        chapter_number = 0
        order_confidence = 0.9
    elif "epilogue" in f"{filename} {head_text}".lower():
        chapter_number = 9999
        order_confidence = 0.85
    else:
        lead = LEADING_NUM_RE.match(filename)
        if lead:
            chapter_number = int(lead.group(1))
            order_confidence = 0.72
            uncertainty = "Inferred from leading filename digits; verify reading order."
        elif doc_kind in ("chapter", "side_story"):
            order_confidence = 0.35
            uncertainty = "No explicit chapter number detected; ordered heuristically."

    # In-universe chronology cue (STRICTLY separate from reading order!)
    chron_hint = ""
    chron_year: int | None = None
    yr_match = YEAR_HINT_RE.search(f"{filename} {head_text} {parsed.full_text[:800]}")
    if yr_match:
        chron_hint = yr_match.group(0).strip()
        try:
            chron_year = int(yr_match.group(1))
        except ValueError:
            chron_year = None

    return OrganizedDocMeta(
        doc_kind=doc_kind,
        book_title=book_title,
        book_number=book_number,
        chapter_number=chapter_number,
        reading_order_index=None,  # Assigned globally across the manifest
        order_confidence=order_confidence,
        order_uncertainty_note=uncertainty,
        chronology_hint=chron_hint,
        chronology_year=chron_year,
    )


def assign_reading_order(items: list[tuple[str, OrganizedDocMeta]]) -> None:
    """Assign deterministic reading_order_index to narrative items in-place.

    Orders by (book_number, chapter_number, source_path) so Book 1 Ch 2 precedes
    Book 1 Ch 10 regardless of zero-padding or alphabetical filename quirks.
    """
    narrative = [
        (path, meta)
        for path, meta in items
        if meta.doc_kind in ("chapter", "side_story")
    ]
    narrative.sort(
        key=lambda pair: (
            0 if pair[1].doc_kind == "chapter" else 1,
            pair[1].book_number if pair[1].book_number is not None else 99999,
            pair[1].chapter_number if pair[1].chapter_number is not None else 99998,
            pair[0].lower(),
        )
    )
    for idx, (_path, meta) in enumerate(narrative, start=1):
        meta.reading_order_index = idx


def chunk_pages(
    pages: list[ExtractedPage],
    target_chars: int = 3800,
    overlap_chars: int = 350,
) -> list[ChunkSpec]:
    """Split document pages into retrieval-friendly chunks preserving page provenance."""
    if not pages:
        return []
    chunks: list[ChunkSpec] = []
    buf = ""
    start_page: int | None = None
    end_page: int | None = None
    current_heading = ""
    idx = 0

    def flush():
        nonlocal idx, buf, start_page, end_page
        clean = buf.strip()
        if not clean:
            return
        chunks.append(
            ChunkSpec(
                chunk_index=idx,
                page_start=start_page,
                page_end=end_page,
                heading=current_heading[:250],
                text=clean,
                token_estimate=max(1, len(clean) // 4),
            )
        )
        idx += 1
        buf = clean[-overlap_chars:] if overlap_chars > 0 and len(clean) > overlap_chars else ""

    for page in pages:
        paragraphs = [p.strip() for p in re.split(r"\n{2,}", page.text or "") if p.strip()]
        for para in paragraphs:
            if para.startswith("#") and len(para) < 120:
                current_heading = para.lstrip("#").strip()
            if start_page is None:
                start_page = page.page_number
            end_page = page.page_number

            if buf and (len(buf) + len(para) + 2) > target_chars:
                flush()
                start_page = page.page_number
                end_page = page.page_number

            buf = f"{buf}\n\n{para}" if buf else para
    flush()
    return chunks
