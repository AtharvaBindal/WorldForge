from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Document, Folder, World
from app.schemas import FolderCreate, FolderDeleteResult, FolderOut, FolderUpdate

router = APIRouter(prefix="/api", tags=["folders"])


def _ensure_world(world_id: str, db: Session) -> World:
    world = db.query(World).filter(World.id == world_id).first()
    if not world:
        raise HTTPException(status_code=404, detail="World not found.")
    return world


def _creates_cycle(folder_id: str, new_parent_id: str | None, db: Session) -> bool:
    if new_parent_id is None:
        return False
    if new_parent_id == folder_id:
        return True
    visited: set[str] = set()
    cursor = new_parent_id
    while cursor is not None:
        if cursor == folder_id:
            return True
        if cursor in visited:
            return True
        visited.add(cursor)
        parent = db.query(Folder.parent_folder_id).filter(Folder.id == cursor).first()
        cursor = parent.parent_folder_id if parent else None
    return False


@router.get("/worlds/{world_id}/folders", response_model=list[FolderOut])
def list_folders(world_id: str, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    return (
        db.query(Folder)
        .filter(Folder.world_id == world_id)
        .order_by(Folder.sort_order.asc(), Folder.name.asc())
        .all()
    )


@router.post("/worlds/{world_id}/folders", response_model=FolderOut, status_code=status.HTTP_201_CREATED)
def create_folder(world_id: str, payload: FolderCreate, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    if payload.parent_folder_id:
        parent = (
            db.query(Folder)
            .filter(Folder.id == payload.parent_folder_id, Folder.world_id == world_id)
            .first()
        )
        if not parent:
            raise HTTPException(status_code=404, detail="Parent folder not found in this world.")

    folder = Folder(
        world_id=world_id,
        parent_folder_id=payload.parent_folder_id,
        name=payload.name,
        sort_order=payload.sort_order,
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


@router.patch("/folders/{folder_id}", response_model=FolderOut)
def update_folder(folder_id: str, payload: FolderUpdate, db: Session = Depends(get_db)):
    folder = db.query(Folder).filter(Folder.id == folder_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found.")

    if payload.name is not None:
        folder.name = payload.name
    if payload.sort_order is not None:
        folder.sort_order = payload.sort_order

    if payload.move_to_root:
        folder.parent_folder_id = None
    elif payload.parent_folder_id is not None:
        target = (
            db.query(Folder)
            .filter(Folder.id == payload.parent_folder_id, Folder.world_id == folder.world_id)
            .first()
        )
        if not target:
            raise HTTPException(status_code=404, detail="Target parent folder not found in this world.")
        if _creates_cycle(folder.id, payload.parent_folder_id, db):
            raise HTTPException(status_code=400, detail="Cannot move a folder inside itself or a descendant.")
        folder.parent_folder_id = payload.parent_folder_id

    db.commit()
    db.refresh(folder)
    return folder


@router.delete("/folders/{folder_id}", response_model=FolderDeleteResult)
def delete_folder(folder_id: str, db: Session = Depends(get_db)):
    """Safely delete a folder by reparenting child folders and documents to its parent."""
    folder = db.query(Folder).filter(Folder.id == folder_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found.")

    new_parent_id = folder.parent_folder_id

    child_folders = db.query(Folder).filter(Folder.parent_folder_id == folder_id).all()
    for child in child_folders:
        child.parent_folder_id = new_parent_id

    child_docs = db.query(Document).filter(Document.folder_id == folder_id).all()
    for doc in child_docs:
        doc.folder_id = new_parent_id

    db.delete(folder)
    db.commit()
    return FolderDeleteResult(
        deleted_id=folder_id,
        reparented_folders=len(child_folders),
        reparented_documents=len(child_docs),
    )
