import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    CardLink,
    Document,
    DocumentComment,
    DocumentVersion,
    MapMarker,
    Template,
    Timeline,
    TimelineEvent,
    World,
    WorldMap,
)
from app.routers.documents import serialize_document
from app.schemas import (
    CardLinkCreate,
    CardLinkOut,
    CardLinkUpdate,
    CommentCreate,
    CommentOut,
    CommentUpdate,
    TemplateCreate,
    TemplateOut,
    VersionCreate,
    VersionOut,
    safe_json_loads,
)

router = APIRouter(prefix="/api", tags=["links"])


def _ser_link(link: CardLink) -> CardLinkOut:
    return CardLinkOut(
        id=link.id,
        world_id=link.world_id,
        source_doc_id=link.source_doc_id,
        target_doc_id=link.target_doc_id,
        relation_label=link.relation_label,
        kind=link.kind,
        since_year=link.since_year,
        until_year=link.until_year,
        notes=link.notes,
        created_at=link.created_at,
    )


def _ser_template(t: Template) -> TemplateOut:
    return TemplateOut(
        id=t.id,
        world_id=t.world_id,
        name=t.name,
        doc_type=t.doc_type,
        description=t.description,
        properties=safe_json_loads(t.properties_json, []),
        body_template=t.body_template,
        is_builtin=bool(t.is_builtin),
        created_at=t.created_at,
    )


def _ser_version(v: DocumentVersion) -> VersionOut:
    return VersionOut(
        id=v.id,
        document_id=v.document_id,
        label=v.label,
        title=v.title,
        summary=v.summary,
        content=safe_json_loads(v.content_json, {"body": ""}),
        properties=safe_json_loads(v.properties_json, []),
        word_count=v.word_count,
        created_at=v.created_at,
    )


# ---------- Links ----------

@router.get("/worlds/{world_id}/links", response_model=list[CardLinkOut])
def list_links(world_id: str, db: Session = Depends(get_db)):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    rows = db.query(CardLink).filter(CardLink.world_id == world_id).all()
    return [_ser_link(r) for r in rows]


@router.post("/worlds/{world_id}/links", response_model=CardLinkOut, status_code=status.HTTP_201_CREATED)
def create_link(world_id: str, payload: CardLinkCreate, db: Session = Depends(get_db)):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    if payload.source_doc_id == payload.target_doc_id:
        raise HTTPException(status_code=400, detail="Cannot link a document to itself.")
    for did in (payload.source_doc_id, payload.target_doc_id):
        if not db.query(Document.id).filter(Document.id == did, Document.world_id == world_id).first():
            raise HTTPException(status_code=404, detail="Referenced document not found in this world.")
    row = CardLink(
        world_id=world_id,
        source_doc_id=payload.source_doc_id,
        target_doc_id=payload.target_doc_id,
        relation_label=payload.relation_label.strip() or "related to",
        kind=payload.kind,
        since_year=payload.since_year,
        until_year=payload.until_year,
        notes=payload.notes.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _ser_link(row)


@router.patch("/links/{link_id}", response_model=CardLinkOut)
def update_link(link_id: str, payload: CardLinkUpdate, db: Session = Depends(get_db)):
    row = db.query(CardLink).filter(CardLink.id == link_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Link not found.")
    if payload.relation_label is not None:
        row.relation_label = payload.relation_label.strip() or "related to"
    if payload.kind is not None:
        row.kind = payload.kind
    row.since_year = payload.since_year
    row.until_year = payload.until_year
    if payload.notes is not None:
        row.notes = payload.notes.strip()
    db.commit()
    db.refresh(row)
    return _ser_link(row)


@router.delete("/links/{link_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_link(link_id: str, db: Session = Depends(get_db)):
    row = db.query(CardLink).filter(CardLink.id == link_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Link not found.")
    db.delete(row)
    db.commit()
    return None


@router.get("/documents/{doc_id}/backlinks")
def get_backlinks(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    all_docs = (
        db.query(Document)
        .filter(Document.world_id == doc.world_id, Document.archived_at.is_(None))
        .all()
    )
    doc_map = {d.id: d for d in all_docs}

    outgoing_links = db.query(CardLink).filter(CardLink.source_doc_id == doc_id).all()
    incoming_links = db.query(CardLink).filter(CardLink.target_doc_id == doc_id).all()

    # Detect prose mentions of this doc's title/aliases in other documents
    needles = [doc.title] + [a for a in safe_json_loads(doc.aliases_json, []) if len(str(a).strip()) >= 3]
    mentions = []
    for other in all_docs:
        if other.id == doc.id:
            continue
        hay = f"{other.summary} {safe_json_loads(other.content_json, {}).get('body', '')}".lower()
        for needle in needles:
            n_low = str(needle).strip().lower()
            if len(n_low) >= 3 and n_low in hay:
                mentions.append(
                    {
                        "doc_id": other.id,
                        "title": other.title,
                        "doc_type": other.doc_type,
                        "matched": needle,
                    }
                )
                break

    # Check timeline events linking this doc
    tl_ids = [t.id for t in db.query(Timeline.id).filter(Timeline.world_id == doc.world_id).all()]
    timeline_refs = []
    if tl_ids:
        for ev in db.query(TimelineEvent).filter(TimelineEvent.timeline_id.in_(tl_ids)).all():
            linked = safe_json_loads(ev.linked_doc_ids_json, [])
            if doc_id in linked:
                timeline_refs.append({"event_id": ev.id, "title": ev.title, "start_year": ev.start_year})

    # Check map markers linking this doc
    map_ids = [m.id for m in db.query(WorldMap.id).filter(WorldMap.world_id == doc.world_id).all()]
    map_refs = []
    if map_ids:
        for mk in db.query(MapMarker).filter(MapMarker.map_id.in_(map_ids), MapMarker.linked_doc_id == doc_id).all():
            map_refs.append({"marker_id": mk.id, "map_id": mk.map_id, "label": mk.label})

    return {
        "outgoing": [
            {
                **_ser_link(lk).model_dump(),
                "peer_title": doc_map[lk.target_doc_id].title if lk.target_doc_id in doc_map else "Deleted",
                "peer_type": doc_map[lk.target_doc_id].doc_type if lk.target_doc_id in doc_map else "document",
            }
            for lk in outgoing_links
        ],
        "incoming": [
            {
                **_ser_link(lk).model_dump(),
                "peer_title": doc_map[lk.source_doc_id].title if lk.source_doc_id in doc_map else "Deleted",
                "peer_type": doc_map[lk.source_doc_id].doc_type if lk.source_doc_id in doc_map else "document",
            }
            for lk in incoming_links
        ],
        "mentions": mentions,
        "timeline_events": timeline_refs,
        "map_markers": map_refs,
    }


@router.get("/worlds/{world_id}/graph")
def get_world_graph(
    world_id: str,
    year: int | None = Query(default=None),
    include_mentions: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    docs = (
        db.query(Document)
        .filter(Document.world_id == world_id, Document.archived_at.is_(None))
        .all()
    )
    doc_ids = {d.id for d in docs}
    links = db.query(CardLink).filter(CardLink.world_id == world_id).all()

    nodes = [
        {
            "id": d.id,
            "label": d.title,
            "doc_type": d.doc_type,
            "subtype": d.subtype,
            "word_count": d.word_count,
            "hide_from_wiki": bool(d.hide_from_wiki),
            "tags": safe_json_loads(d.tags_json, []),
        }
        for d in docs
    ]

    edges = []
    seen_pairs: set[tuple[str, str, str]] = set()
    for lk in links:
        if lk.source_doc_id not in doc_ids or lk.target_doc_id not in doc_ids:
            continue
        if year is not None:
            if lk.since_year is not None and year < lk.since_year:
                continue
            if lk.until_year is not None and year > lk.until_year:
                continue
        key = (lk.source_doc_id, lk.target_doc_id, lk.relation_label)
        seen_pairs.add((lk.source_doc_id, lk.target_doc_id, ""))
        edges.append(
            {
                "id": lk.id,
                "source": lk.source_doc_id,
                "target": lk.target_doc_id,
                "label": lk.relation_label,
                "kind": lk.kind,
                "since_year": lk.since_year,
                "until_year": lk.until_year,
            }
        )

    if include_mentions:
        # Derive lightweight mention edges automatically
        terms = []
        for d in docs:
            t_list = [d.title] + safe_json_loads(d.aliases_json, [])
            for t in t_list:
                tl = str(t).strip().lower()
                if len(tl) >= 4:
                    terms.append((d.id, tl))
        for src in docs:
            hay = f"{src.summary} {safe_json_loads(src.content_json, {}).get('body', '')}".lower()
            for target_id, term in terms:
                if target_id == src.id:
                    continue
                if (src.id, target_id, "") in seen_pairs:
                    continue
                if term in hay:
                    seen_pairs.add((src.id, target_id, ""))
                    edges.append(
                        {
                            "id": f"m:{src.id}:{target_id}",
                            "source": src.id,
                            "target": target_id,
                            "label": "mentions",
                            "kind": "mention",
                            "since_year": None,
                            "until_year": None,
                        }
                    )

    return {"nodes": nodes, "edges": edges}


# ---------- Templates ----------

BUILTIN_TEMPLATES = [
    (
        "Character Dossier",
        "character",
        "Structured character card with role, origin, motivation, and flaws.",
        [
            {"id": "p_role", "name": "Role / Title", "prop_type": "text", "value": "", "options": []},
            {"id": "p_origin", "name": "Origin", "prop_type": "text", "value": "", "options": []},
            {"id": "p_status", "name": "Status", "prop_type": "choice", "value": "Alive", "options": ["Alive", "Deceased", "Missing", "Unknown"]},
            {"id": "p_born", "name": "Birth Year", "prop_type": "number", "value": "", "options": []},
        ],
        "<h2>Appearance & Presence</h2><p>Describe silhouette, mannerisms, and first impression.</p><h2>Goals & Conflicts</h2><p>What do they want, and what stands in their way?</p><h2>Secrets & Backstory</h2><p></p>",
    ),
    (
        "Location Atlas Card",
        "location",
        "Place template for cities, stations, kingdoms, and landmarks.",
        [
            {"id": "p_region", "name": "Region", "prop_type": "text", "value": "", "options": []},
            {"id": "p_pop", "name": "Population", "prop_type": "number", "value": "", "options": []},
            {"id": "p_climate", "name": "Climate / Environment", "prop_type": "text", "value": "", "options": []},
        ],
        "<h2>Overview</h2><p>What makes this place unmistakable at first glance?</p><h2>Districts & Landmarks</h2><ul><li><strong>Heart:</strong> </li></ul><h2>Local Tension</h2><p></p>",
    ),
    (
        "Faction Dossier",
        "faction",
        "Organization, guild, empire, or syndicate profile.",
        [
            {"id": "p_align", "name": "Stance", "prop_type": "choice", "value": "Neutral", "options": ["Allied", "Neutral", "Rival", "Hostile"]},
            {"id": "p_hq", "name": "Headquarters", "prop_type": "text", "value": "", "options": []},
        ],
        "<h2>Charter & Mandate</h2><p></p><h2>Resources & Leverage</h2><p></p><h2>Key Members</h2><p></p>",
    ),
    (
        "Historical Event",
        "event",
        "Chronological turning point with causes and aftermath.",
        [
            {"id": "p_year", "name": "Year", "prop_type": "number", "value": "", "options": []},
            {"id": "p_outcome", "name": "Outcome", "prop_type": "text", "value": "", "options": []},
        ],
        "<h2>Prelude</h2><p></p><h2>What Happened</h2><p></p><h2>Lasting Consequences</h2><p></p>",
    ),
]


def seed_world_templates(world_id: str, db: Session):
    if db.query(Template.id).filter(Template.world_id == world_id).count() > 0:
        return
    for name, dtype, desc, props, body in BUILTIN_TEMPLATES:
        db.add(
            Template(
                world_id=world_id,
                name=name,
                doc_type=dtype,
                description=desc,
                properties_json=json.dumps(props),
                body_template=body,
                is_builtin=True,
            )
        )
    db.commit()


@router.get("/worlds/{world_id}/templates", response_model=list[TemplateOut])
def list_templates(world_id: str, db: Session = Depends(get_db)):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    seed_world_templates(world_id, db)
    rows = db.query(Template).filter(Template.world_id == world_id).order_by(Template.is_builtin.desc(), Template.name.asc()).all()
    return [_ser_template(r) for r in rows]


@router.post("/worlds/{world_id}/templates", response_model=TemplateOut, status_code=status.HTTP_201_CREATED)
def create_template(world_id: str, payload: TemplateCreate, db: Session = Depends(get_db)):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    row = Template(
        world_id=world_id,
        name=payload.name.strip(),
        doc_type=payload.doc_type,
        description=payload.description.strip(),
        properties_json=json.dumps(payload.properties),
        body_template=payload.body_template,
        is_builtin=False,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _ser_template(row)


@router.delete("/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(template_id: str, db: Session = Depends(get_db)):
    row = db.query(Template).filter(Template.id == template_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Template not found.")
    db.delete(row)
    db.commit()
    return None


# ---------- Version History ----------

@router.get("/documents/{doc_id}/versions", response_model=list[VersionOut])
def list_versions(doc_id: str, db: Session = Depends(get_db)):
    if not db.query(Document.id).filter(Document.id == doc_id).first():
        raise HTTPException(status_code=404, detail="Document not found.")
    rows = (
        db.query(DocumentVersion)
        .filter(DocumentVersion.document_id == doc_id)
        .order_by(DocumentVersion.created_at.desc())
        .limit(40)
        .all()
    )
    return [_ser_version(r) for r in rows]


@router.post("/documents/{doc_id}/versions", response_model=VersionOut, status_code=status.HTTP_201_CREATED)
def create_version(doc_id: str, payload: VersionCreate, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    ver = DocumentVersion(
        document_id=doc.id,
        label=payload.label.strip() or "Snapshot",
        title=doc.title,
        summary=doc.summary,
        content_json=doc.content_json,
        properties_json=doc.properties_json,
        word_count=doc.word_count,
    )
    db.add(ver)
    db.commit()
    db.refresh(ver)
    return _ser_version(ver)


@router.post("/documents/{doc_id}/versions/{version_id}/restore")
def restore_version(doc_id: str, version_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    ver = (
        db.query(DocumentVersion)
        .filter(DocumentVersion.id == version_id, DocumentVersion.document_id == doc_id)
        .first()
    )
    if not ver:
        raise HTTPException(status_code=404, detail="Version not found.")
    # Save safety snapshot of current state first
    db.add(
        DocumentVersion(
            document_id=doc.id,
            label="Before restore",
            title=doc.title,
            summary=doc.summary,
            content_json=doc.content_json,
            properties_json=doc.properties_json,
            word_count=doc.word_count,
        )
    )
    doc.title = ver.title
    doc.summary = ver.summary
    doc.content_json = ver.content_json
    doc.properties_json = ver.properties_json
    doc.word_count = ver.word_count
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doc)
    return serialize_document(doc)


# ---------- Comments ----------

@router.get("/documents/{doc_id}/comments", response_model=list[CommentOut])
def list_comments(doc_id: str, db: Session = Depends(get_db)):
    if not db.query(Document.id).filter(Document.id == doc_id).first():
        raise HTTPException(status_code=404, detail="Document not found.")
    rows = (
        db.query(DocumentComment)
        .filter(DocumentComment.document_id == doc_id)
        .order_by(DocumentComment.created_at.desc())
        .all()
    )
    return [
        CommentOut(
            id=r.id,
            document_id=r.document_id,
            author=r.author,
            body=r.body,
            resolved=bool(r.resolved),
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/documents/{doc_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
def create_comment(doc_id: str, payload: CommentCreate, db: Session = Depends(get_db)):
    if not db.query(Document.id).filter(Document.id == doc_id).first():
        raise HTTPException(status_code=404, detail="Document not found.")
    row = DocumentComment(document_id=doc_id, author=payload.author.strip() or "Author", body=payload.body.strip())
    db.add(row)
    db.commit()
    db.refresh(row)
    return CommentOut(
        id=row.id,
        document_id=row.document_id,
        author=row.author,
        body=row.body,
        resolved=bool(row.resolved),
        created_at=row.created_at,
    )


@router.patch("/comments/{comment_id}", response_model=CommentOut)
def update_comment(comment_id: str, payload: CommentUpdate, db: Session = Depends(get_db)):
    row = db.query(DocumentComment).filter(DocumentComment.id == comment_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Comment not found.")
    row.resolved = payload.resolved
    db.commit()
    db.refresh(row)
    return CommentOut(
        id=row.id,
        document_id=row.document_id,
        author=row.author,
        body=row.body,
        resolved=bool(row.resolved),
        created_at=row.created_at,
    )


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(comment_id: str, db: Session = Depends(get_db)):
    row = db.query(DocumentComment).filter(DocumentComment.id == comment_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Comment not found.")
    db.delete(row)
    db.commit()
    return None
