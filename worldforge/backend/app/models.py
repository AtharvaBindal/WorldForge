import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class World(Base):
    __tablename__ = "worlds"

    id = Column(String(36), primary_key=True, default=_uuid)
    name = Column(String(140), nullable=False)
    description = Column(Text, nullable=False, default="")
    genre = Column(String(80), nullable=False, default="Original")
    accent_color = Column(String(24), nullable=False, default="indigo")
    settings_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    folders = relationship("Folder", back_populates="world", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="world", cascade="all, delete-orphan")
    preferences = relationship("AppPreference", back_populates="world", cascade="all, delete-orphan")


class Folder(Base):
    __tablename__ = "folders"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    parent_folder_id = Column(String(36), ForeignKey("folders.id", ondelete="SET NULL"), nullable=True, index=True)
    name = Column(String(140), nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    world = relationship("World", back_populates="folders")
    parent = relationship("Folder", remote_side=[id], backref="children")
    documents = relationship("Document", back_populates="folder")


class Document(Base):
    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    folder_id = Column(String(36), ForeignKey("folders.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    doc_type = Column(String(40), nullable=False, default="document")
    summary = Column(Text, nullable=False, default="")
    content_json = Column(Text, nullable=False, default='{"body":""}')
    word_count = Column(Integer, nullable=False, default=0)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    world = relationship("World", back_populates="documents")
    folder = relationship("Folder", back_populates="documents")


class AppPreference(Base):
    __tablename__ = "app_preferences"
    __table_args__ = (UniqueConstraint("world_id", "key", name="uq_pref_world_key"),)

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=True, index=True)
    key = Column(String(100), nullable=False)
    value_json = Column(Text, nullable=False, default="{}")
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    world = relationship("World", back_populates="preferences")
