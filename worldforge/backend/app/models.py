import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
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
    entity_types = relationship("EntityType", back_populates="world", cascade="all, delete-orphan")
    links = relationship("CardLink", back_populates="world", cascade="all, delete-orphan")
    templates = relationship("Template", back_populates="world", cascade="all, delete-orphan")
    timelines = relationship("Timeline", back_populates="world", cascade="all, delete-orphan")
    maps = relationship("WorldMap", back_populates="world", cascade="all, delete-orphan")
    tool_records = relationship("WorldToolRecord", back_populates="world", cascade="all, delete-orphan")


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
    subtype = Column(String(80), nullable=False, default="")
    summary = Column(Text, nullable=False, default="")
    aliases_json = Column(Text, nullable=False, default="[]")
    tags_json = Column(Text, nullable=False, default="[]")
    properties_json = Column(Text, nullable=False, default="[]")
    image_url = Column(Text, nullable=False, default="")
    image_crop_json = Column(Text, nullable=False, default="{}")
    hide_from_wiki = Column(Boolean, nullable=False, default=False)
    spoiler_year = Column(Integer, nullable=True)
    archived_at = Column(DateTime(timezone=True), nullable=True, index=True)
    content_json = Column(Text, nullable=False, default='{"body":""}')
    word_count = Column(Integer, nullable=False, default=0)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    world = relationship("World", back_populates="documents")
    folder = relationship("Folder", back_populates="documents")
    versions = relationship("DocumentVersion", back_populates="document", cascade="all, delete-orphan")
    comments = relationship("DocumentComment", back_populates="document", cascade="all, delete-orphan")


class EntityType(Base):
    __tablename__ = "entity_types"
    __table_args__ = (UniqueConstraint("world_id", "slug", name="uq_entity_type_world_slug"),)

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    slug = Column(String(60), nullable=False)
    label = Column(String(80), nullable=False)
    color = Column(String(24), nullable=False, default="#6366f1")
    subtypes_json = Column(Text, nullable=False, default="[]")
    default_image_mode = Column(String(24), nullable=False, default="portrait")
    hidden_from_pickers = Column(Boolean, nullable=False, default=False)
    is_builtin = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    world = relationship("World", back_populates="entity_types")


class CardLink(Base):
    __tablename__ = "card_links"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    source_doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    target_doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    relation_label = Column(String(120), nullable=False, default="related to")
    kind = Column(String(32), nullable=False, default="relation")  # relation | property | mention | cause_effect | family
    since_year = Column(Integer, nullable=True)
    until_year = Column(Integer, nullable=True)
    notes = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    world = relationship("World", back_populates="links")


class Template(Base):
    __tablename__ = "templates"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    doc_type = Column(String(40), nullable=False, default="character")
    description = Column(Text, nullable=False, default="")
    properties_json = Column(Text, nullable=False, default="[]")
    body_template = Column(Text, nullable=False, default="")
    is_builtin = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    world = relationship("World", back_populates="templates")


class DocumentVersion(Base):
    __tablename__ = "document_versions"

    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(120), nullable=False, default="Snapshot")
    title = Column(String(200), nullable=False)
    summary = Column(Text, nullable=False, default="")
    content_json = Column(Text, nullable=False, default='{"body":""}')
    properties_json = Column(Text, nullable=False, default="[]")
    word_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    document = relationship("Document", back_populates="versions")


class DocumentComment(Base):
    __tablename__ = "document_comments"

    id = Column(String(36), primary_key=True, default=_uuid)
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    author = Column(String(80), nullable=False, default="Author")
    body = Column(Text, nullable=False)
    resolved = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    document = relationship("Document", back_populates="comments")


class Timeline(Base):
    __tablename__ = "timelines"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(140), nullable=False)
    description = Column(Text, nullable=False, default="")
    calendar_json = Column(Text, nullable=False, default='{"unit":"Year","era_prefix":"AE","months":["First","Second","Third","Fourth","Fifth","Sixth"]}')
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    world = relationship("World", back_populates="timelines")
    events = relationship("TimelineEvent", back_populates="timeline", cascade="all, delete-orphan")


class TimelineEvent(Base):
    __tablename__ = "timeline_events"

    id = Column(String(36), primary_key=True, default=_uuid)
    timeline_id = Column(String(36), ForeignKey("timelines.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    kind = Column(String(24), nullable=False, default="event")  # event | era
    start_year = Column(Integer, nullable=False, default=0)
    end_year = Column(Integer, nullable=True)
    month_label = Column(String(40), nullable=False, default="")
    day_num = Column(Integer, nullable=True)
    color = Column(String(24), nullable=False, default="#06b6d4")
    summary = Column(Text, nullable=False, default="")
    linked_doc_ids_json = Column(Text, nullable=False, default="[]")
    caused_by_event_id = Column(String(36), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    timeline = relationship("Timeline", back_populates="events")


class WorldMap(Base):
    __tablename__ = "world_maps"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(140), nullable=False)
    description = Column(Text, nullable=False, default="")
    image_url = Column(Text, nullable=False, default="")
    theme = Column(String(32), nullable=False, default="orbital")  # orbital | parchment | ocean | terrain
    scale_km_per_100 = Column(Float, nullable=False, default=120.0)
    layers_json = Column(Text, nullable=False, default='["Settlements","Routes","Hazards"]')
    version_year = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    world = relationship("World", back_populates="maps")
    markers = relationship("MapMarker", back_populates="world_map", cascade="all, delete-orphan")


class MapMarker(Base):
    __tablename__ = "map_markers"

    id = Column(String(36), primary_key=True, default=_uuid)
    map_id = Column(String(36), ForeignKey("world_maps.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(120), nullable=False)
    x = Column(Float, nullable=False, default=50.0)  # percentage 0..100
    y = Column(Float, nullable=False, default=50.0)  # percentage 0..100
    layer = Column(String(60), nullable=False, default="Settlements")
    icon_kind = Column(String(32), nullable=False, default="city")  # city | station | hazard | site | route
    color = Column(String(24), nullable=False, default="#06b6d4")
    notes = Column(Text, nullable=False, default="")
    linked_doc_id = Column(String(36), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    year_from = Column(Integer, nullable=True)
    year_until = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)

    world_map = relationship("WorldMap", back_populates="markers")


class WorldToolRecord(Base):
    __tablename__ = "world_tool_records"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    tool_kind = Column(String(40), nullable=False, index=True)
    # tool_kind: tree | canvas | story | dialogue | dictionary | todo | plot_thread | knowledge | retcon | asset | brainstorm | letter | heraldry | rpg_sheet | embed | backup
    title = Column(String(200), nullable=False)
    data_json = Column(Text, nullable=False, default="{}")
    linked_doc_id = Column(String(36), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    world = relationship("World", back_populates="tool_records")


class AppPreference(Base):
    __tablename__ = "app_preferences"
    __table_args__ = (UniqueConstraint("world_id", "key", name="uq_pref_world_key"),)

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=True, index=True)
    key = Column(String(100), nullable=False)
    value_json = Column(Text, nullable=False, default="{}")
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)

    world = relationship("World", back_populates="preferences")
