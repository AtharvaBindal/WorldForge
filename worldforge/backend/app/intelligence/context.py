"""Retrieval-based prior context builder for the 7-pass pipeline.

Never dumps an entire book/universe into every prompt. Selects only relevant
existing entities, recent reading-order chapter summaries, and overlapping facts.
"""

from __future__ import annotations

import json
import re

from sqlalchemy.orm import Session

from app.models import Document
from app.models_intelligence import ChapterPassRun, ImportDocument
from app.schemas import safe_json_loads


def _keywords(text: str, limit: int = 30) -> set[str]:
    words = re.findall(r"\b[A-Z][a-zA-Z]{2,}\b", text[:4000])
    freq: dict[str, int] = {}
    for w in words:
        wl = w.lower()
        if wl in ("the", "and", "but", "for", "with", "that", "this", "from", "when", "then", "into", "chapter"):
            continue
        freq[wl] = freq.get(wl, 0) + 1
    ranked = sorted(freq.items(), key=lambda kv: -kv[1])
    return {k for k, _ in ranked[:limit]}


def build_prior_context(
    db: Session,
    world_id: str,
    current_doc: ImportDocument,
    chapter_text: str,
    max_entities: int = 25,
    max_prior_chapters: int = 5,
) -> str:
    """Build a compact, relevant prior-context string for AI passes."""
    sections: list[str] = []
    kws = _keywords(chapter_text)

    # 1. Existing world entities matching keywords (plus aliases)
    docs = (
        db.query(Document)
        .filter(Document.world_id == world_id, Document.archived_at.is_(None))
        .all()
    )
    matched: list[Document] = []
    for d in docs:
        terms = [d.title.lower()] + [str(a).lower() for a in safe_json_loads(d.aliases_json, [])]
        if any(any(kw in t or t in chapter_text.lower() for kw in kws) for t in terms if len(t) >= 3):
            matched.append(d)
    if not matched:
        matched = docs[:12]

    if matched:
        lines = ["Existing World Entities (for resolution & continuity):"]
        for d in matched[:max_entities]:
            aliases = safe_json_loads(d.aliases_json, [])
            alias_str = f" [aliases: {', '.join(aliases)}]" if aliases else ""
            lines.append(f"- id={d.id} | {d.title} ({d.doc_type}){alias_str}: {d.summary[:120]}")
        sections.append("\n".join(lines))

    # 2. Recent prior chapter summaries from Pass 1 (reading order < current)
    if current_doc.reading_order_index is not None:
        priors = (
            db.query(ImportDocument)
            .filter(
                ImportDocument.job_id == current_doc.job_id,
                ImportDocument.reading_order_index.is_not(None),
                ImportDocument.reading_order_index < current_doc.reading_order_index,
            )
            .order_by(ImportDocument.reading_order_index.desc())
            .limit(max_prior_chapters)
            .all()
        )
        prior_lines: list[str] = []
        for pdoc in reversed(priors):
            run = (
                db.query(ChapterPassRun)
                .filter(
                    ChapterPassRun.import_doc_id == pdoc.id,
                    ChapterPassRun.pass_number == 1,
                    ChapterPassRun.status == "completed",
                )
                .first()
            )
            if run:
                out = safe_json_loads(run.output_json, {})
                summary = out.get("chapter_summary", "")
                if summary:
                    prior_lines.append(f"- Ch #{pdoc.reading_order_index} ({pdoc.filename}): {summary[:220]}")
        if prior_lines:
            sections.append("Recent Prior Chapters:\n" + "\n".join(prior_lines))

    return "\n\n".join(sections)[:6000]
