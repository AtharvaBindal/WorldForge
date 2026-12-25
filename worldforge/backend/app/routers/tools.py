import io
import json
import re
import zipfile
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    CardLink,
    Document,
    Folder,
    MapMarker,
    Timeline,
    TimelineEvent,
    World,
    WorldMap,
    WorldToolRecord,
)
from app.routers.documents import serialize_document
from app.schemas import (
    MapCreate,
    MapMarkerCreate,
    MapMarkerUpdate,
    MapUpdate,
    TimelineCreate,
    TimelineEventCreate,
    TimelineEventUpdate,
    TimelineUpdate,
    ToolRecordCreate,
    ToolRecordOut,
    ToolRecordUpdate,
    compute_word_count,
    safe_json_loads,
    strip_html,
)

router = APIRouter(prefix="/api", tags=["tools"])

DAILY_QUESTIONS = [
    "What everyday object do ordinary citizens in your world repair rather than replace?",
    "Which treaty or border looks calm on paper but secretly strains local trade?",
    "Who holds unofficial influence without ever appearing on an official roster?",
    "What rumor about the oldest ruin in your world is actually half-true?",
    "What happens when a traveler arrives ten minutes after curfew?",
    "Which faction benefits most when communication between two places breaks down?",
    "What food, scent, or song immediately tells someone they are home?",
]


def _ensure_world(world_id: str, db: Session) -> World:
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")
    return world


def _ser_timeline(tl: Timeline, db: Session):
    events = (
        db.query(TimelineEvent)
        .filter(TimelineEvent.timeline_id == tl.id)
        .order_by(TimelineEvent.start_year.asc(), TimelineEvent.title.asc())
        .all()
    )
    return {
        "id": tl.id,
        "world_id": tl.world_id,
        "name": tl.name,
        "description": tl.description,
        "calendar": safe_json_loads(tl.calendar_json, {}),
        "created_at": tl.created_at,
        "events": [
            {
                "id": e.id,
                "timeline_id": e.timeline_id,
                "title": e.title,
                "kind": e.kind,
                "start_year": e.start_year,
                "end_year": e.end_year,
                "month_label": e.month_label,
                "day_num": e.day_num,
                "color": e.color,
                "summary": e.summary,
                "linked_doc_ids": safe_json_loads(e.linked_doc_ids_json, []),
                "caused_by_event_id": e.caused_by_event_id,
            }
            for e in events
        ],
    }


def _ser_map(wm: WorldMap, db: Session):
    markers = db.query(MapMarker).filter(MapMarker.map_id == wm.id).all()
    return {
        "id": wm.id,
        "world_id": wm.world_id,
        "name": wm.name,
        "description": wm.description,
        "image_url": wm.image_url,
        "theme": wm.theme,
        "scale_km_per_100": wm.scale_km_per_100,
        "layers": safe_json_loads(wm.layers_json, ["Settlements", "Routes", "Hazards"]),
        "version_year": wm.version_year,
        "created_at": wm.created_at,
        "markers": [
            {
                "id": mk.id,
                "map_id": mk.map_id,
                "label": mk.label,
                "x": mk.x,
                "y": mk.y,
                "layer": mk.layer,
                "icon_kind": mk.icon_kind,
                "color": mk.color,
                "notes": mk.notes,
                "linked_doc_id": mk.linked_doc_id,
                "year_from": mk.year_from,
                "year_until": mk.year_until,
            }
            for mk in markers
        ],
    }


def _ser_tool(r: WorldToolRecord) -> ToolRecordOut:
    return ToolRecordOut(
        id=r.id,
        world_id=r.world_id,
        tool_kind=r.tool_kind,
        title=r.title,
        data=safe_json_loads(r.data_json, {}),
        linked_doc_id=r.linked_doc_id,
        created_at=r.created_at,
        updated_at=r.updated_at,
    )


# ---------- Timelines ----------

@router.get("/worlds/{world_id}/timelines")
def list_timelines(world_id: str, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    rows = db.query(Timeline).filter(Timeline.world_id == world_id).order_by(Timeline.created_at.asc()).all()
    return [_ser_timeline(t, db) for t in rows]


@router.post("/worlds/{world_id}/timelines", status_code=status.HTTP_201_CREATED)
def create_timeline(world_id: str, payload: TimelineCreate, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    cal = payload.calendar or {
        "unit": "Year",
        "era_prefix": "AE",
        "months": ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"],
    }
    tl = Timeline(world_id=world_id, name=payload.name.strip(), description=payload.description.strip(), calendar_json=json.dumps(cal))
    db.add(tl)
    db.commit()
    db.refresh(tl)
    return _ser_timeline(tl, db)


@router.patch("/timelines/{timeline_id}")
def update_timeline(timeline_id: str, payload: TimelineUpdate, db: Session = Depends(get_db)):
    tl = db.query(Timeline).filter(Timeline.id == timeline_id).first()
    if not tl:
        raise HTTPException(status_code=404, detail="Timeline not found.")
    if payload.name is not None:
        tl.name = payload.name.strip()
    if payload.description is not None:
        tl.description = payload.description.strip()
    if payload.calendar is not None:
        tl.calendar_json = json.dumps(payload.calendar)
    db.commit()
    db.refresh(tl)
    return _ser_timeline(tl, db)


@router.delete("/timelines/{timeline_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_timeline(timeline_id: str, db: Session = Depends(get_db)):
    tl = db.query(Timeline).filter(Timeline.id == timeline_id).first()
    if not tl:
        raise HTTPException(status_code=404, detail="Timeline not found.")
    db.delete(tl)
    db.commit()
    return None


@router.post("/timelines/{timeline_id}/events", status_code=status.HTTP_201_CREATED)
def create_timeline_event(timeline_id: str, payload: TimelineEventCreate, db: Session = Depends(get_db)):
    tl = db.query(Timeline).filter(Timeline.id == timeline_id).first()
    if not tl:
        raise HTTPException(status_code=404, detail="Timeline not found.")
    ev = TimelineEvent(
        timeline_id=timeline_id,
        title=payload.title.strip(),
        kind=payload.kind,
        start_year=payload.start_year,
        end_year=payload.end_year,
        month_label=payload.month_label,
        day_num=payload.day_num,
        color=payload.color,
        summary=payload.summary.strip(),
        linked_doc_ids_json=json.dumps(payload.linked_doc_ids),
        caused_by_event_id=payload.caused_by_event_id,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return {
        "id": ev.id,
        "timeline_id": ev.timeline_id,
        "title": ev.title,
        "kind": ev.kind,
        "start_year": ev.start_year,
        "end_year": ev.end_year,
        "month_label": ev.month_label,
        "day_num": ev.day_num,
        "color": ev.color,
        "summary": ev.summary,
        "linked_doc_ids": safe_json_loads(ev.linked_doc_ids_json, []),
        "caused_by_event_id": ev.caused_by_event_id,
    }


@router.patch("/timeline-events/{event_id}")
def update_timeline_event(event_id: str, payload: TimelineEventUpdate, db: Session = Depends(get_db)):
    ev = db.query(TimelineEvent).filter(TimelineEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    if payload.title is not None:
        ev.title = payload.title.strip()
    if payload.kind is not None:
        ev.kind = payload.kind
    if payload.start_year is not None:
        ev.start_year = payload.start_year
    if payload.end_year is not None:
        ev.end_year = payload.end_year
    if payload.month_label is not None:
        ev.month_label = payload.month_label
    if payload.day_num is not None:
        ev.day_num = payload.day_num
    if payload.color is not None:
        ev.color = payload.color
    if payload.summary is not None:
        ev.summary = payload.summary.strip()
    if payload.linked_doc_ids is not None:
        ev.linked_doc_ids_json = json.dumps(payload.linked_doc_ids)
    ev.caused_by_event_id = payload.caused_by_event_id
    db.commit()
    db.refresh(ev)
    return {
        "id": ev.id,
        "timeline_id": ev.timeline_id,
        "title": ev.title,
        "kind": ev.kind,
        "start_year": ev.start_year,
        "end_year": ev.end_year,
        "month_label": ev.month_label,
        "day_num": ev.day_num,
        "color": ev.color,
        "summary": ev.summary,
        "linked_doc_ids": safe_json_loads(ev.linked_doc_ids_json, []),
        "caused_by_event_id": ev.caused_by_event_id,
    }


@router.delete("/timeline-events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_timeline_event(event_id: str, db: Session = Depends(get_db)):
    ev = db.query(TimelineEvent).filter(TimelineEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    db.delete(ev)
    db.commit()
    return None


# ---------- Maps ----------

@router.get("/worlds/{world_id}/maps")
def list_maps(world_id: str, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    rows = db.query(WorldMap).filter(WorldMap.world_id == world_id).order_by(WorldMap.created_at.asc()).all()
    return [_ser_map(m, db) for m in rows]


@router.post("/worlds/{world_id}/maps", status_code=status.HTTP_201_CREATED)
def create_map(world_id: str, payload: MapCreate, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    wm = WorldMap(
        world_id=world_id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        image_url=payload.image_url,
        theme=payload.theme,
        scale_km_per_100=payload.scale_km_per_100,
        layers_json=json.dumps(payload.layers),
        version_year=payload.version_year,
    )
    db.add(wm)
    db.commit()
    db.refresh(wm)
    return _ser_map(wm, db)


@router.patch("/maps/{map_id}")
def update_map(map_id: str, payload: MapUpdate, db: Session = Depends(get_db)):
    wm = db.query(WorldMap).filter(WorldMap.id == map_id).first()
    if not wm:
        raise HTTPException(status_code=404, detail="Map not found.")
    if payload.name is not None:
        wm.name = payload.name.strip()
    if payload.description is not None:
        wm.description = payload.description.strip()
    if payload.image_url is not None:
        wm.image_url = payload.image_url
    if payload.theme is not None:
        wm.theme = payload.theme
    if payload.scale_km_per_100 is not None:
        wm.scale_km_per_100 = payload.scale_km_per_100
    if payload.layers is not None:
        wm.layers_json = json.dumps(payload.layers)
    wm.version_year = payload.version_year
    db.commit()
    db.refresh(wm)
    return _ser_map(wm, db)


@router.delete("/maps/{map_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_map(map_id: str, db: Session = Depends(get_db)):
    wm = db.query(WorldMap).filter(WorldMap.id == map_id).first()
    if not wm:
        raise HTTPException(status_code=404, detail="Map not found.")
    db.delete(wm)
    db.commit()
    return None


@router.post("/maps/{map_id}/markers", status_code=status.HTTP_201_CREATED)
def create_marker(map_id: str, payload: MapMarkerCreate, db: Session = Depends(get_db)):
    wm = db.query(WorldMap).filter(WorldMap.id == map_id).first()
    if not wm:
        raise HTTPException(status_code=404, detail="Map not found.")
    mk = MapMarker(
        map_id=map_id,
        label=payload.label.strip(),
        x=payload.x,
        y=payload.y,
        layer=payload.layer,
        icon_kind=payload.icon_kind,
        color=payload.color,
        notes=payload.notes.strip(),
        linked_doc_id=payload.linked_doc_id or None,
        year_from=payload.year_from,
        year_until=payload.year_until,
    )
    db.add(mk)
    db.commit()
    db.refresh(mk)
    return {
        "id": mk.id,
        "map_id": mk.map_id,
        "label": mk.label,
        "x": mk.x,
        "y": mk.y,
        "layer": mk.layer,
        "icon_kind": mk.icon_kind,
        "color": mk.color,
        "notes": mk.notes,
        "linked_doc_id": mk.linked_doc_id,
        "year_from": mk.year_from,
        "year_until": mk.year_until,
    }


@router.patch("/markers/{marker_id}")
def update_marker(marker_id: str, payload: MapMarkerUpdate, db: Session = Depends(get_db)):
    mk = db.query(MapMarker).filter(MapMarker.id == marker_id).first()
    if not mk:
        raise HTTPException(status_code=404, detail="Marker not found.")
    for field in ("label", "x", "y", "layer", "icon_kind", "color", "notes", "linked_doc_id", "year_from", "year_until"):
        val = getattr(payload, field)
        if val is not None:
            setattr(mk, field, val)
    db.commit()
    db.refresh(mk)
    return {
        "id": mk.id,
        "map_id": mk.map_id,
        "label": mk.label,
        "x": mk.x,
        "y": mk.y,
        "layer": mk.layer,
        "icon_kind": mk.icon_kind,
        "color": mk.color,
        "notes": mk.notes,
        "linked_doc_id": mk.linked_doc_id,
        "year_from": mk.year_from,
        "year_until": mk.year_until,
    }


@router.delete("/markers/{marker_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_marker(marker_id: str, db: Session = Depends(get_db)):
    mk = db.query(MapMarker).filter(MapMarker.id == marker_id).first()
    if not mk:
        raise HTTPException(status_code=404, detail="Marker not found.")
    db.delete(mk)
    db.commit()
    return None


# ---------- Polymorphic World Tool Records ----------

@router.get("/worlds/{world_id}/tool-records", response_model=list[ToolRecordOut])
def list_tool_records(
    world_id: str,
    tool_kind: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _ensure_world(world_id, db)
    q = db.query(WorldToolRecord).filter(WorldToolRecord.world_id == world_id)
    if tool_kind:
        q = q.filter(WorldToolRecord.tool_kind == tool_kind)
    rows = q.order_by(WorldToolRecord.updated_at.desc(), WorldToolRecord.created_at.desc()).all()
    return [_ser_tool(r) for r in rows]


@router.post("/worlds/{world_id}/tool-records", response_model=ToolRecordOut, status_code=status.HTTP_201_CREATED)
def create_tool_record(world_id: str, payload: ToolRecordCreate, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    row = WorldToolRecord(
        world_id=world_id,
        tool_kind=payload.tool_kind.strip(),
        title=payload.title.strip(),
        data_json=json.dumps(payload.data),
        linked_doc_id=payload.linked_doc_id or None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _ser_tool(row)


@router.patch("/tool-records/{record_id}", response_model=ToolRecordOut)
def update_tool_record(record_id: str, payload: ToolRecordUpdate, db: Session = Depends(get_db)):
    row = db.query(WorldToolRecord).filter(WorldToolRecord.id == record_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Record not found.")
    if payload.title is not None:
        row.title = payload.title.strip()
    if payload.data is not None:
        merged = safe_json_loads(row.data_json, {})
        if not isinstance(merged, dict):
            merged = {}
        merged.update(payload.data)
        row.data_json = json.dumps(merged)
    if payload.linked_doc_id is not None:
        row.linked_doc_id = payload.linked_doc_id or None
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return _ser_tool(row)


@router.delete("/tool-records/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tool_record(record_id: str, db: Session = Depends(get_db)):
    row = db.query(WorldToolRecord).filter(WorldToolRecord.id == record_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Record not found.")
    db.delete(row)
    db.commit()
    return None


# ---------- Archive (Soft Delete / Restore) ----------

@router.get("/worlds/{world_id}/archive")
def list_archived_documents(world_id: str, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    rows = (
        db.query(Document)
        .filter(Document.world_id == world_id, Document.archived_at.is_not(None))
        .order_by(Document.archived_at.desc())
        .all()
    )
    return [serialize_document(d) for d in rows]


@router.post("/documents/{doc_id}/archive")
def archive_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    doc.archived_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doc)
    return serialize_document(doc)


@router.post("/documents/{doc_id}/restore")
def restore_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    doc.archived_at = None
    db.commit()
    db.refresh(doc)
    return serialize_document(doc)


# ---------- Diagnostics: Gaps, Duplicates, Contradictions, Daily Question ----------

@router.get("/worlds/{world_id}/diagnostics")
def get_world_diagnostics(world_id: str, db: Session = Depends(get_db)):
    world = _ensure_world(world_id, db)
    docs = (
        db.query(Document)
        .filter(Document.world_id == world_id, Document.archived_at.is_(None))
        .all()
    )
    links = db.query(CardLink).filter(CardLink.world_id == world_id).all()
    connected_ids: set[str] = set()
    for lk in links:
        connected_ids.add(lk.source_doc_id)
        connected_ids.add(lk.target_doc_id)

    gaps = []
    name_owners: dict[str, list[dict]] = defaultdict(list)
    contradictions = []

    for d in docs:
        body = strip_html(str(safe_json_loads(d.content_json, {}).get("body", ""))).strip()
        props = safe_json_loads(d.properties_json, [])
        aliases = safe_json_loads(d.aliases_json, [])

        name_owners[d.title.strip().lower()].append({"id": d.id, "title": d.title, "reason": "Exact title"})
        for a in aliases:
            al = str(a).strip().lower()
            if al:
                name_owners[al].append({"id": d.id, "title": d.title, "reason": f"Alias '{a}'"})

        missing = []
        if not d.summary.strip():
            missing.append("No summary")
        if len(body) < 40:
            missing.append("Sparse body (<40 chars)")
        if d.id not in connected_ids:
            missing.append("No links yet")
        if not d.image_url and d.doc_type in ("character", "location", "faction"):
            missing.append("No image")
        if missing:
            gaps.append({"id": d.id, "title": d.title, "doc_type": d.doc_type, "issues": missing})

        # Check simple status/year contradiction: Deceased character with link starting after death year
        status_val = ""
        death_year = None
        for p in props:
            pname = str(p.get("name", "")).lower()
            if pname == "status":
                status_val = str(p.get("value", "")).lower()
            if "death" in pname and str(p.get("value", "")).lstrip("-").isdigit():
                death_year = int(p["value"])
        if status_val == "deceased" and death_year is not None:
            for lk in links:
                if (lk.source_doc_id == d.id or lk.target_doc_id == d.id) and lk.since_year and lk.since_year > death_year:
                    contradictions.append(
                        {
                            "doc_id": d.id,
                            "title": d.title,
                            "message": f"Relationship '{lk.relation_label}' starts in {lk.since_year}, after death year {death_year}.",
                        }
                    )

    duplicates = [
        {"key": k, "matches": owners}
        for k, owners in name_owners.items()
        if len({o["id"] for o in owners}) > 1
    ]

    day_idx = datetime.now(timezone.utc).toordinal() % len(DAILY_QUESTIONS)
    return {
        "world_name": world.name,
        "daily_question": DAILY_QUESTIONS[day_idx],
        "total_docs": len(docs),
        "orphan_count": sum(1 for d in docs if d.id not in connected_ids),
        "gaps": gaps[:25],
        "duplicates": duplicates,
        "contradictions": contradictions,
    }


# ---------- Export ZIP (Markdown + JSON Backup) ----------

def _safe_filename(text: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", text.strip()).strip("-")[:60] or "document"


@router.get("/worlds/{world_id}/export")
def export_world_zip(world_id: str, db: Session = Depends(get_db)):
    world = _ensure_world(world_id, db)
    folders = db.query(Folder).filter(Folder.world_id == world_id).all()
    docs = db.query(Document).filter(Document.world_id == world_id).all()
    links = db.query(CardLink).filter(CardLink.world_id == world_id).all()
    timelines = [_ser_timeline(t, db) for t in db.query(Timeline).filter(Timeline.world_id == world_id).all()]
    maps = [_ser_map(m, db) for m in db.query(WorldMap).filter(WorldMap.world_id == world_id).all()]
    tools = [_ser_tool(r).model_dump(mode="json") for r in db.query(WorldToolRecord).filter(WorldToolRecord.world_id == world_id).all()]

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        backup = {
            "format": "worldforge-backup-v1",
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "world": {
                "id": world.id,
                "name": world.name,
                "description": world.description,
                "genre": world.genre,
                "accent_color": world.accent_color,
            },
            "folders": [{"id": f.id, "name": f.name, "parent_folder_id": f.parent_folder_id} for f in folders],
            "documents": [serialize_document(d).model_dump(mode="json") for d in docs],
            "links": [
                {
                    "source_doc_id": l.source_doc_id,
                    "target_doc_id": l.target_doc_id,
                    "relation_label": l.relation_label,
                    "kind": l.kind,
                    "since_year": l.since_year,
                    "until_year": l.until_year,
                }
                for l in links
            ],
            "timelines": timelines,
            "maps": maps,
            "tool_records": tools,
        }
        zf.writestr("world.json", json.dumps(backup, indent=2, default=str))

        for d in docs:
            if d.archived_at is not None:
                continue
            body = str(safe_json_loads(d.content_json, {}).get("body", ""))
            aliases = safe_json_loads(d.aliases_json, [])
            tags = safe_json_loads(d.tags_json, [])
            frontmatter = [
                "---",
                f"title: {json.dumps(d.title)}",
                f"type: {d.doc_type}",
                f"subtype: {json.dumps(d.subtype)}",
                f"aliases: {json.dumps(aliases)}",
                f"tags: {json.dumps(tags)}",
                f"hide_from_wiki: {str(bool(d.hide_from_wiki)).lower()}",
                "---",
                "",
            ]
            if d.summary:
                frontmatter.append(f"> {d.summary}\n")
            md_text = "\n".join(frontmatter) + "\n" + body
            zf.writestr(f"documents/{d.doc_type}/{_safe_filename(d.title)}.md", md_text)

    buf.seek(0)
    filename = f"{_safe_filename(world.name)}-export.zip"
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------- Import Preview & Commit (Markdown / TXT / JSON) ----------

class ImportItem(BaseModel):
    title: str
    doc_type: str = "document"
    summary: str = ""
    body: str = ""
    aliases: list[str] = []
    tags: list[str] = []


class ImportRequest(BaseModel):
    items: list[ImportItem]
    commit: bool = False


@router.post("/worlds/{world_id}/import")
def import_items(world_id: str, payload: ImportRequest, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    existing_titles = {
        d.title.strip().lower()
        for d in db.query(Document.title).filter(Document.world_id == world_id, Document.archived_at.is_(None)).all()
    }
    preview = []
    created_ids = []
    for item in payload.items:
        title = item.title.strip() or "Imported Entry"
        is_dup = title.lower() in existing_titles
        preview.append(
            {
                "title": title,
                "doc_type": item.doc_type,
                "word_count": compute_word_count(f"{item.summary} {item.body}"),
                "duplicate": is_dup,
            }
        )
        if payload.commit:
            doc = Document(
                world_id=world_id,
                title=title,
                doc_type=item.doc_type or "document",
                summary=item.summary.strip(),
                aliases_json=json.dumps(item.aliases),
                tags_json=json.dumps(item.tags),
                content_json=json.dumps({"body": item.body}),
                word_count=compute_word_count(f"{item.summary} {item.body}"),
            )
            db.add(doc)
            db.flush()
            created_ids.append(doc.id)
            existing_titles.add(title.lower())
    if payload.commit:
        db.commit()
    return {
        "committed": payload.commit,
        "count": len(created_ids) if payload.commit else len(preview),
        "duplicate_count": sum(1 for p in preview if p["duplicate"]),
        "preview": preview,
        "created_ids": created_ids,
    }
