import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AppPreference, World
from app.schemas import PreferenceOut, PreferenceUpsert, safe_json_loads

router = APIRouter(prefix="/api/preferences", tags=["preferences"])


@router.get("", response_model=dict[str, object])
def get_preferences(world_id: str | None = Query(default=None), db: Session = Depends(get_db)):
    q = db.query(AppPreference)
    if world_id:
        q = q.filter(AppPreference.world_id == world_id)
    else:
        q = q.filter(AppPreference.world_id.is_(None))
    rows = q.all()
    return {row.key: safe_json_loads(row.value_json, {}) for row in rows}


@router.put("/{key}", response_model=PreferenceOut)
def upsert_preference(
    key: str,
    payload: PreferenceUpsert,
    world_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    if world_id:
        exists = db.query(World.id).filter(World.id == world_id).first()
        if not exists:
            raise HTTPException(status_code=404, detail="World not found.")

    q = db.query(AppPreference).filter(AppPreference.key == key)
    if world_id:
        q = q.filter(AppPreference.world_id == world_id)
    else:
        q = q.filter(AppPreference.world_id.is_(None))

    pref = q.first()
    if pref:
        pref.value_json = json.dumps(payload.value)
        pref.updated_at = datetime.now(timezone.utc)
    else:
        pref = AppPreference(
            world_id=world_id,
            key=key,
            value_json=json.dumps(payload.value),
        )
        db.add(pref)

    db.commit()
    db.refresh(pref)
    return PreferenceOut(
        key=pref.key,
        world_id=pref.world_id,
        value=safe_json_loads(pref.value_json, {}),
        updated_at=pref.updated_at,
    )
