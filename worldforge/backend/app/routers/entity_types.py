import json
import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import EntityType, World
from app.schemas import EntityTypeCreate, EntityTypeOut, EntityTypeUpdate, safe_json_loads

router = APIRouter(prefix="/api", tags=["types"])

DEFAULT_BUILTIN_TYPES = [
    ("character", "Character", "#6366f1", []),
    ("location", "Location", "#10b981", ["Planet", "Station", "Ship", "Outpost", "Colony", "City", "Region"]),
    ("faction", "Faction", "#f43f5e", ["Corporation", "Government", "Syndicate", "Guild", "Organization"]),
    ("item", "Item", "#0ea5e9", ["Weapon", "Armor", "Implant", "Vehicle", "Artifact", "Tech"]),
    ("event", "Event", "#8b5cf6", ["Mission", "Discovery", "Battle", "Treaty", "Contact"]),
    ("lore", "Lore", "#06b6d4", ["Technology", "Species", "Myth", "Magic", "Culture"]),
    ("ecology", "Ecology", "#84cc16", ["Flora", "Fauna", "Biome"]),
]


def seed_world_types(world_id: str, db: Session):
    existing = db.query(EntityType.slug).filter(EntityType.world_id == world_id).all()
    existing_slugs = {row.slug for row in existing}
    added = False
    for slug, label, color, subtypes in DEFAULT_BUILTIN_TYPES:
        if slug not in existing_slugs:
            db.add(
                EntityType(
                    world_id=world_id,
                    slug=slug,
                    label=label,
                    color=color,
                    subtypes_json=json.dumps(subtypes),
                    is_builtin=True,
                )
            )
            added = True
    if added:
        db.commit()


def _serialize(t: EntityType) -> EntityTypeOut:
    return EntityTypeOut(
        id=t.id,
        world_id=t.world_id,
        slug=t.slug,
        label=t.label,
        color=t.color,
        subtypes=safe_json_loads(t.subtypes_json, []),
        default_image_mode=t.default_image_mode,
        hidden_from_pickers=bool(t.hidden_from_pickers),
        is_builtin=bool(t.is_builtin),
    )


def _slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", name.lower().strip()).strip("_")
    return s[:50] or "custom_type"


@router.get("/worlds/{world_id}/types", response_model=list[EntityTypeOut])
def list_types(world_id: str, db: Session = Depends(get_db)):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    seed_world_types(world_id, db)
    rows = (
        db.query(EntityType)
        .filter(EntityType.world_id == world_id)
        .order_by(EntityType.is_builtin.desc(), EntityType.label.asc())
        .all()
    )
    return [_serialize(r) for r in rows]


@router.post("/worlds/{world_id}/types", response_model=EntityTypeOut, status_code=status.HTTP_201_CREATED)
def create_type(world_id: str, payload: EntityTypeCreate, db: Session = Depends(get_db)):
    if not db.query(World.id).filter(World.id == world_id).first():
        raise HTTPException(status_code=404, detail="World not found.")
    seed_world_types(world_id, db)
    slug = _slugify(payload.label)
    if db.query(EntityType).filter(EntityType.world_id == world_id, EntityType.slug == slug).first():
        raise HTTPException(status_code=400, detail=f"Type '{payload.label}' already exists.")
    row = EntityType(
        world_id=world_id,
        slug=slug,
        label=payload.label.strip(),
        color=payload.color.strip() or "#6366f1",
        subtypes_json=json.dumps([s.strip() for s in payload.subtypes if s.strip()]),
        default_image_mode=payload.default_image_mode,
        hidden_from_pickers=payload.hidden_from_pickers,
        is_builtin=False,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.patch("/types/{type_id}", response_model=EntityTypeOut)
def update_type(type_id: str, payload: EntityTypeUpdate, db: Session = Depends(get_db)):
    row = db.query(EntityType).filter(EntityType.id == type_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Entity type not found.")
    if payload.label is not None:
        row.label = payload.label.strip()
    if payload.color is not None:
        row.color = payload.color.strip()
    if payload.subtypes is not None:
        row.subtypes_json = json.dumps([s.strip() for s in payload.subtypes if s.strip()])
    if payload.default_image_mode is not None:
        row.default_image_mode = payload.default_image_mode
    if payload.hidden_from_pickers is not None:
        row.hidden_from_pickers = payload.hidden_from_pickers
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.delete("/types/{type_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_type(type_id: str, db: Session = Depends(get_db)):
    row = db.query(EntityType).filter(EntityType.id == type_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Entity type not found.")
    if row.is_builtin:
        raise HTTPException(status_code=400, detail="Built-in types cannot be deleted; hide them instead.")
    db.delete(row)
    db.commit()
    return None
