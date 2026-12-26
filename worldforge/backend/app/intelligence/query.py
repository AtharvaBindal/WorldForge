"""Source-backed Universe Intelligence Query Engine.

Retrieves matching cards, extracted chunks, links, timeline events, and continuity
issues from the database. When an AI provider is available, synthesizes a grounded
answer with source citations; when offline, returns exact retrieved passages honestly
without fabricating story facts.
"""

from __future__ import annotations

import re

from sqlalchemy.orm import Session

from app.intelligence.providers.base import AIRequest, RoutingMode, TaskType
from app.intelligence.router import AIRouter, NoAvailableProviderError
from app.models import CardLink, Document, Timeline, TimelineEvent
from app.models_intelligence import ContinuityIssue, ImportChunk, ImportDocument
from app.schemas import safe_json_loads, strip_html


def _tokenize_query(q: str) -> list[str]:
    stop = {"who", "what", "when", "where", "why", "how", "is", "are", "the", "and", "for", "with", "about", "does", "did", "show", "all", "known", "any", "there"}
    words = [w.lower() for w in re.findall(r"[a-zA-Z0-9']{2,}", q)]
    return [w for w in words if w not in stop][:12] or words[:6]


def retrieve_universe_evidence(db: Session, world_id: str, question: str) -> list[dict]:
    terms = _tokenize_query(question)
    hits: list[dict] = []

    docs = (
        db.query(Document)
        .filter(Document.world_id == world_id, Document.archived_at.is_(None))
        .all()
    )
    doc_map = {d.id: d for d in docs}
    for d in docs:
        plain = strip_html(str(safe_json_loads(d.content_json, {}).get("body", "")))
        hay = f"{d.title} {d.summary} {d.aliases_json} {plain}".lower()
        score = sum(3 if t in d.title.lower() else 1 for t in terms if t in hay)
        if score > 0:
            hits.append(
                {
                    "score": score,
                    "source_type": "card",
                    "doc_id": d.id,
                    "title": d.title,
                    "doc_type": d.doc_type,
                    "epistemic_status": "confirmed_canon",
                    "excerpt": (d.summary or plain)[:320],
                }
            )

    # Relationships
    for lk in db.query(CardLink).filter(CardLink.world_id == world_id).all():
        s = doc_map.get(lk.source_doc_id)
        t = doc_map.get(lk.target_doc_id)
        if not s or not t:
            continue
        hay = f"{s.title} {t.title} {lk.relation_label} {lk.notes}".lower()
        score = sum(1 for term in terms if term in hay)
        if score > 0:
            yr = f" ({lk.since_year or '…'}–{lk.until_year or 'now'})" if (lk.since_year or lk.until_year) else ""
            hits.append(
                {
                    "score": score,
                    "source_type": "relationship",
                    "doc_id": s.id,
                    "title": f"{s.title} → {t.title}",
                    "doc_type": "link",
                    "epistemic_status": "confirmed_canon",
                    "excerpt": f"{s.title} {lk.relation_label} {t.title}{yr}",
                }
            )

    # Timeline events
    tl_ids = [t.id for t in db.query(Timeline.id).filter(Timeline.world_id == world_id).all()]
    if tl_ids:
        for ev in db.query(TimelineEvent).filter(TimelineEvent.timeline_id.in_(tl_ids)).all():
            hay = f"{ev.title} {ev.summary}".lower()
            score = sum(1 for term in terms if term in hay)
            if score > 0:
                hits.append(
                    {
                        "score": score,
                        "source_type": "timeline_event",
                        "doc_id": None,
                        "title": f"{ev.title} (Year {ev.start_year})",
                        "doc_type": ev.kind,
                        "epistemic_status": "confirmed_canon",
                        "excerpt": ev.summary[:260],
                    }
                )

    # Imported document chunks
    imp_docs = {d.id: d for d in db.query(ImportDocument).filter(ImportDocument.world_id == world_id).all()}
    if imp_docs:
        for ch in db.query(ImportChunk).filter(ImportChunk.import_doc_id.in_(list(imp_docs.keys()))).limit(300).all():
            hay = ch.text.lower()
            score = sum(1 for term in terms if term in hay)
            if score > 0:
                parent = imp_docs[ch.import_doc_id]
                hits.append(
                    {
                        "score": score,
                        "source_type": "source_chunk",
                        "doc_id": None,
                        "title": f"{parent.filename} (p. {ch.page_start or '?'})",
                        "doc_type": parent.doc_kind,
                        "epistemic_status": "source_text",
                        "excerpt": ch.text[:320],
                    }
                )

    # Continuity issues
    for ci in db.query(ContinuityIssue).filter(ContinuityIssue.world_id == world_id).all():
        if any(term in ci.description.lower() for term in terms):
            hits.append(
                {
                    "score": 2,
                    "source_type": "continuity_issue",
                    "doc_id": None,
                    "title": ci.classification.replace("_", " ").title(),
                    "doc_type": "continuity",
                    "epistemic_status": "uncertain",
                    "excerpt": ci.description[:280],
                }
            )

    hits.sort(key=lambda h: -h["score"])
    return hits[:12]


async def answer_universe_question(
    db: Session,
    world_id: str,
    question: str,
    routing_mode: RoutingMode = RoutingMode.LOCAL_FIRST,
) -> dict:
    evidence = retrieve_universe_evidence(db, world_id, question)
    if not evidence:
        return {
            "question": question,
            "answer": "No matching information was found in the current universe database or imported source chunks.",
            "used_ai": False,
            "provider": None,
            "model": None,
            "sources": [],
        }

    evidence_text = "\n\n".join(
        f"[{i + 1}] ({e['source_type']} | {e['epistemic_status']}) {e['title']}: {e['excerpt']}"
        for i, e in enumerate(evidence)
    )
    router = AIRouter(db)
    try:
        res = await router.route(
            AIRequest(
                task=TaskType.SUMMARY,
                system_prompt=(
                    "Answer the user's question about their fictional universe strictly using the provided "
                    "source snippets. Cite source numbers like [1], [2]. Clearly distinguish confirmed canon "
                    "from rumours, beliefs, or uncertain items. Never invent facts not in the snippets."
                ),
                untrusted_content=f"Question: {question}\n\nRetrieved Evidence:\n{evidence_text}",
                max_tokens=900,
                temperature=0.1,
            ),
            routing_mode=routing_mode,
        )
        return {
            "question": question,
            "answer": res.raw_text,
            "used_ai": True,
            "provider": res.provider,
            "model": res.model,
            "sources": evidence,
        }
    except NoAvailableProviderError:
        return {
            "question": question,
            "answer": (
                "No AI provider (local Ollama or cloud API key) is currently reachable, so no synthesis was fabricated. "
                "Here are the exact matching source records retrieved from your database:"
            ),
            "used_ai": False,
            "provider": None,
            "model": None,
            "sources": evidence,
        }
