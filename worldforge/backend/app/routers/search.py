from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Document, Folder, World
from app.schemas import (
    SearchResponse,
    SearchResultDocument,
    SearchResultFolder,
    safe_json_loads,
    strip_html,
)

router = APIRouter(prefix="/api", tags=["search"])


def _build_snippet(query: str, summary: str, body: str) -> str:
    plain_body = strip_html(body)
    q_low = query.lower()
    source = summary or plain_body
    idx = plain_body.lower().find(q_low) if (plain_body and q_low) else -1
    if idx >= 0:
        start = max(0, idx - 45)
        end = min(len(plain_body), idx + len(query) + 75)
        prefix = "…" if start > 0 else ""
        suffix = "…" if end < len(plain_body) else ""
        return f"{prefix}{plain_body[start:end].replace(chr(10), ' ').strip()}{suffix}"
    clean = source.replace("\n", " ").strip()
    return (clean[:115] + "…") if len(clean) > 115 else clean


@router.get("/worlds/{world_id}/search", response_model=SearchResponse)
def search_world(
    world_id: str,
    q: str = Query(default="", max_length=200),
    doc_type: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")

    cleaned = q.strip()
    if not cleaned:
        docs = (
            db.query(Document)
            .filter(Document.world_id == world_id, Document.archived_at.is_(None))
            .order_by(Document.updated_at.desc())
            .limit(min(limit, 12))
            .all()
        )
        return SearchResponse(
            query="",
            documents=[
                SearchResultDocument(
                    id=d.id,
                    world_id=d.world_id,
                    folder_id=d.folder_id,
                    title=d.title,
                    doc_type=d.doc_type,
                    summary=d.summary,
                    snippet=_build_snippet("", d.summary, safe_json_loads(d.content_json, {}).get("body", "")),
                    word_count=d.word_count,
                    updated_at=d.updated_at,
                )
                for d in docs
            ],
            folders=[],
        )

    pattern = f"%{cleaned}%"
    doc_query = db.query(Document).filter(
        Document.world_id == world_id,
        Document.archived_at.is_(None),
        or_(
            Document.title.ilike(pattern),
            Document.summary.ilike(pattern),
            Document.aliases_json.ilike(pattern),
            Document.tags_json.ilike(pattern),
            Document.properties_json.ilike(pattern),
            Document.content_json.ilike(pattern),
            Document.doc_type.ilike(pattern),
        ),
    )
    if doc_type:
        doc_query = doc_query.filter(Document.doc_type == doc_type)
    matched_docs = doc_query.order_by(Document.updated_at.desc()).limit(limit).all()

    q_low = cleaned.lower()
    matched_docs.sort(
        key=lambda d: (
            0 if q_low == d.title.lower() else 1 if q_low in d.title.lower() else 2,
            -d.updated_at.timestamp() if d.updated_at else 0,
        )
    )

    matched_folders = (
        db.query(Folder)
        .filter(Folder.world_id == world_id, Folder.name.ilike(pattern))
        .order_by(Folder.name.asc())
        .limit(15)
        .all()
    )

    return SearchResponse(
        query=cleaned,
        documents=[
            SearchResultDocument(
                id=d.id,
                world_id=d.world_id,
                folder_id=d.folder_id,
                title=d.title,
                doc_type=d.doc_type,
                summary=d.summary,
                snippet=_build_snippet(
                    cleaned,
                    d.summary,
                    str(safe_json_loads(d.content_json, {}).get("body", "")),
                ),
                word_count=d.word_count,
                updated_at=d.updated_at,
            )
            for d in matched_docs
        ],
        folders=[
            SearchResultFolder(
                id=f.id,
                world_id=f.world_id,
                parent_folder_id=f.parent_folder_id,
                name=f.name,
            )
            for f in matched_folders
        ],
    )
