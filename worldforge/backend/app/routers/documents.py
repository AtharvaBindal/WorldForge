import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Document, Folder, World
from app.schemas import (
    DocumentCreate,
    DocumentOut,
    DocumentUpdate,
    compute_word_count,
    safe_json_loads,
)

router = APIRouter(prefix="/api", tags=["documents"])


def _ensure_world(world_id: str, db: Session) -> World:
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")
    return world


def _ensure_folder(folder_id: str | None, world_id: str, db: Session):
    if folder_id is None:
        return
    folder = db.query(Folder).filter(Folder.id == folder_id, Folder.world_id == world_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found in this world.")


def serialize_document(doc: Document) -> DocumentOut:
    content = safe_json_loads(doc.content_json, {"body": ""})
    if not isinstance(content, dict):
        content = {"body": str(content)}
    return DocumentOut(
        id=doc.id,
        world_id=doc.world_id,
        folder_id=doc.folder_id,
        title=doc.title,
        doc_type=doc.doc_type,
        subtype=doc.subtype or "",
        summary=doc.summary,
        aliases=safe_json_loads(doc.aliases_json, []),
        tags=safe_json_loads(doc.tags_json, []),
        properties=safe_json_loads(doc.properties_json, []),
        image_url=doc.image_url or "",
        image_crop=safe_json_loads(doc.image_crop_json, {}),
        hide_from_wiki=bool(doc.hide_from_wiki),
        spoiler_year=doc.spoiler_year,
        archived_at=doc.archived_at,
        content=content,
        word_count=doc.word_count,
        sort_order=doc.sort_order,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def _extract_word_count(summary: str, content: dict) -> int:
    body = content.get("body", "") if isinstance(content, dict) else ""
    extra_blocks = content.get("blocks", []) if isinstance(content, dict) else []
    block_text = " ".join(str(b.get("body", "")) for b in extra_blocks if isinstance(b, dict))
    return compute_word_count(f"{summary} {body} {block_text}".strip())


@router.get("/worlds/{world_id}/documents", response_model=list[DocumentOut])
def list_documents(
    world_id: str,
    doc_type: str | None = Query(default=None),
    folder_id: str | None = Query(default=None),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    _ensure_world(world_id, db)
    q = db.query(Document).filter(Document.world_id == world_id)
    if not include_archived:
        q = q.filter(Document.archived_at.is_(None))
    if doc_type:
        q = q.filter(Document.doc_type == doc_type)
    if folder_id == "root":
        q = q.filter(Document.folder_id.is_(None))
    elif folder_id:
        q = q.filter(Document.folder_id == folder_id)
    docs = q.order_by(Document.sort_order.asc(), Document.updated_at.desc()).all()
    return [serialize_document(d) for d in docs]


@router.post("/worlds/{world_id}/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def create_document(world_id: str, payload: DocumentCreate, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    _ensure_folder(payload.folder_id, world_id, db)

    content = payload.content if isinstance(payload.content, dict) else {"body": ""}
    if "body" not in content:
        content["body"] = ""

    doc = Document(
        world_id=world_id,
        folder_id=payload.folder_id,
        title=payload.title,
        doc_type=payload.doc_type,
        subtype=payload.subtype.strip(),
        summary=payload.summary.strip(),
        aliases_json=json.dumps([a.strip() for a in payload.aliases if str(a).strip()]),
        tags_json=json.dumps([t.strip() for t in payload.tags if str(t).strip()]),
        properties_json=json.dumps(payload.properties),
        image_url=payload.image_url,
        image_crop_json=json.dumps(payload.image_crop),
        hide_from_wiki=payload.hide_from_wiki,
        spoiler_year=payload.spoiler_year,
        content_json=json.dumps(content),
        word_count=_extract_word_count(payload.summary, content),
        sort_order=payload.sort_order,
    )
    db.add(doc)
    world = db.query(World).filter(World.id == world_id).first()
    if world:
        world.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doc)
    return serialize_document(doc)


@router.get("/documents/{doc_id}", response_model=DocumentOut)
def get_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    return serialize_document(doc)


@router.patch("/documents/{doc_id}", response_model=DocumentOut)
def update_document(doc_id: str, payload: DocumentUpdate, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    if payload.title is not None:
        doc.title = payload.title
    if payload.doc_type is not None:
        doc.doc_type = payload.doc_type
    if payload.subtype is not None:
        doc.subtype = payload.subtype.strip()
    if payload.summary is not None:
        doc.summary = payload.summary.strip()
    if payload.aliases is not None:
        doc.aliases_json = json.dumps([a.strip() for a in payload.aliases if str(a).strip()])
    if payload.tags is not None:
        doc.tags_json = json.dumps([t.strip() for t in payload.tags if str(t).strip()])
    if payload.properties is not None:
        doc.properties_json = json.dumps(payload.properties)
    if payload.image_url is not None:
        doc.image_url = payload.image_url
    if payload.image_crop is not None:
        doc.image_crop_json = json.dumps(payload.image_crop)
    if payload.hide_from_wiki is not None:
        doc.hide_from_wiki = payload.hide_from_wiki
    if "spoiler_year" in payload.model_fields_set:
        doc.spoiler_year = payload.spoiler_year
    if payload.sort_order is not None:
        doc.sort_order = payload.sort_order

    if payload.move_to_root:
        doc.folder_id = None
    elif payload.folder_id is not None:
        _ensure_folder(payload.folder_id, doc.world_id, db)
        doc.folder_id = payload.folder_id

    if payload.content is not None:
        merged = safe_json_loads(doc.content_json, {"body": ""})
        if not isinstance(merged, dict):
            merged = {"body": ""}
        merged.update(payload.content)
        doc.content_json = json.dumps(merged)

    current_content = safe_json_loads(doc.content_json, {"body": ""})
    doc.word_count = _extract_word_count(doc.summary, current_content)
    doc.updated_at = datetime.now(timezone.utc)

    world = db.query(World).filter(World.id == doc.world_id).first()
    if world:
        world.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(doc)
    return serialize_document(doc)


@router.post("/documents/{doc_id}/duplicate", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def duplicate_document(doc_id: str, db: Session = Depends(get_db)):
    src = db.query(Document).filter(Document.id == doc_id).first()
    if not src:
        raise HTTPException(status_code=404, detail="Document not found.")

    copy = Document(
        world_id=src.world_id,
        folder_id=src.folder_id,
        title=f"{src.title} (Copy)",
        doc_type=src.doc_type,
        subtype=src.subtype,
        summary=src.summary,
        aliases_json=src.aliases_json,
        tags_json=src.tags_json,
        properties_json=src.properties_json,
        image_url=src.image_url,
        image_crop_json=src.image_crop_json,
        hide_from_wiki=src.hide_from_wiki,
        spoiler_year=src.spoiler_year,
        content_json=src.content_json,
        word_count=src.word_count,
        sort_order=src.sort_order + 1,
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    return serialize_document(copy)


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    db.delete(doc)
    db.commit()
    return None
