import json
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Document, Folder, World
from app.schemas import WorldCreate, WorldOut, WorldStats, WorldUpdate, safe_json_loads

router = APIRouter(prefix="/api/worlds", tags=["worlds"])


def serialize_world(world: World, db: Session, include_stats: bool = True) -> WorldOut:
    stats = None
    if include_stats:
        docs = db.query(Document.doc_type, Document.word_count).filter(Document.world_id == world.id).all()
        folder_count = db.query(Folder.id).filter(Folder.world_id == world.id).count()
        type_counts = dict(Counter(row.doc_type for row in docs))
        total_words = sum(row.word_count or 0 for row in docs)
        stats = WorldStats(
            document_count=len(docs),
            folder_count=folder_count,
            total_words=total_words,
            type_counts=type_counts,
        )
    return WorldOut(
        id=world.id,
        name=world.name,
        description=world.description,
        genre=world.genre,
        accent_color=world.accent_color,
        settings=safe_json_loads(world.settings_json, {}),
        created_at=world.created_at,
        updated_at=world.updated_at,
        stats=stats,
    )


@router.get("", response_model=list[WorldOut])
def list_worlds(db: Session = Depends(get_db)):
    worlds = db.query(World).order_by(World.updated_at.desc(), World.created_at.asc()).all()
    return [serialize_world(w, db) for w in worlds]


@router.post("", response_model=WorldOut, status_code=status.HTTP_201_CREATED)
def create_world(payload: WorldCreate, db: Session = Depends(get_db)):
    world = World(
        name=payload.name,
        description=payload.description.strip(),
        genre=payload.genre.strip() or "Original",
        accent_color=payload.accent_color,
        settings_json=json.dumps(payload.settings or {}),
    )
    db.add(world)
    db.commit()
    db.refresh(world)
    return serialize_world(world, db)


@router.get("/{world_id}", response_model=WorldOut)
def get_world(world_id: str, db: Session = Depends(get_db)):
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")
    return serialize_world(world, db)


@router.patch("/{world_id}", response_model=WorldOut)
def update_world(world_id: str, payload: WorldUpdate, db: Session = Depends(get_db)):
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")

    if payload.name is not None:
        world.name = payload.name
    if payload.description is not None:
        world.description = payload.description.strip()
    if payload.genre is not None:
        world.genre = payload.genre.strip() or "Original"
    if payload.accent_color is not None:
        world.accent_color = payload.accent_color
    if payload.settings is not None:
        current = safe_json_loads(world.settings_json, {})
        current.update(payload.settings)
        world.settings_json = json.dumps(current)

    db.commit()
    db.refresh(world)
    return serialize_world(world, db)


@router.delete("/{world_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_world(world_id: str, db: Session = Depends(get_db)):
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")
    db.delete(world)
    db.commit()
    return None
