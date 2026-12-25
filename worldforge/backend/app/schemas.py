import json
import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

AccentColor = Literal["indigo", "cyan", "emerald", "amber", "rose"]
PropertyType = Literal["text", "choice", "number", "date", "card_link"]


def strip_html(text: str) -> str:
    if not text:
        return ""
    if "<" in text and ">" in text:
        return re.sub(r"<[^>]+>", " ", text)
    return text


def compute_word_count(text: str) -> int:
    cleaned = strip_html(text)
    if not cleaned:
        return 0
    return len(cleaned.split())


def safe_json_loads(raw: str | None, fallback: Any):
    if not raw:
        return fallback
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return fallback


# ---------- Worlds ----------

class WorldCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=140)
    description: str = Field(default="", max_length=2000)
    genre: str = Field(default="Original", max_length=80)
    accent_color: AccentColor = "indigo"
    settings: dict[str, Any] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("World name cannot be empty.")
        return s


class WorldUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    description: str | None = Field(default=None, max_length=2000)
    genre: str | None = Field(default=None, max_length=80)
    accent_color: AccentColor | None = None
    settings: dict[str, Any] | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = v.strip()
        if not s:
            raise ValueError("World name cannot be empty.")
        return s


class WorldStats(BaseModel):
    document_count: int
    folder_count: int
    total_words: int
    type_counts: dict[str, int]
    link_count: int = 0
    archived_count: int = 0


class WorldOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str
    genre: str
    accent_color: str
    settings: dict[str, Any]
    created_at: datetime
    updated_at: datetime
    stats: WorldStats | None = None


# ---------- Folders ----------

class FolderCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=140)
    parent_folder_id: str | None = None
    sort_order: int = 0

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Folder name cannot be empty.")
        return s


class FolderUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    parent_folder_id: str | None = None
    move_to_root: bool = False
    sort_order: int | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = v.strip()
        if not s:
            raise ValueError("Folder name cannot be empty.")
        return s


class FolderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    world_id: str
    parent_folder_id: str | None
    name: str
    sort_order: int
    created_at: datetime
    updated_at: datetime


class FolderDeleteResult(BaseModel):
    deleted_id: str
    reparented_folders: int
    reparented_documents: int


# ---------- Documents / Cards ----------

class CardProperty(BaseModel):
    id: str
    name: str
    prop_type: PropertyType = "text"
    value: Any = ""
    options: list[str] = Field(default_factory=list)


class DocumentCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    doc_type: str = Field(default="document", min_length=1, max_length=60)
    subtype: str = Field(default="", max_length=80)
    folder_id: str | None = None
    summary: str = Field(default="", max_length=1000)
    aliases: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    properties: list[dict[str, Any]] = Field(default_factory=list)
    image_url: str = Field(default="")
    image_crop: dict[str, Any] = Field(default_factory=dict)
    hide_from_wiki: bool = False
    spoiler_year: int | None = None
    content: dict[str, Any] = Field(default_factory=lambda: {"body": ""})
    sort_order: int = 0

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Document title cannot be empty.")
        return s


class DocumentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    doc_type: str | None = Field(default=None, min_length=1, max_length=60)
    subtype: str | None = Field(default=None, max_length=80)
    folder_id: str | None = None
    move_to_root: bool = False
    summary: str | None = Field(default=None, max_length=1000)
    aliases: list[str] | None = None
    tags: list[str] | None = None
    properties: list[dict[str, Any]] | None = None
    image_url: str | None = None
    image_crop: dict[str, Any] | None = None
    hide_from_wiki: bool | None = None
    spoiler_year: int | None = None
    content: dict[str, Any] | None = None
    sort_order: int | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = v.strip()
        if not s:
            raise ValueError("Document title cannot be empty.")
        return s


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    world_id: str
    folder_id: str | None
    title: str
    doc_type: str
    subtype: str = ""
    summary: str
    aliases: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    properties: list[dict[str, Any]] = Field(default_factory=list)
    image_url: str = ""
    image_crop: dict[str, Any] = Field(default_factory=dict)
    hide_from_wiki: bool = False
    spoiler_year: int | None = None
    archived_at: datetime | None = None
    content: dict[str, Any]
    word_count: int
    sort_order: int
    created_at: datetime
    updated_at: datetime


# ---------- Entity Types ----------

class EntityTypeCreate(BaseModel):
    label: str = Field(..., min_length=1, max_length=80)
    color: str = Field(default="#6366f1", max_length=24)
    subtypes: list[str] = Field(default_factory=list)
    default_image_mode: str = Field(default="portrait", max_length=24)
    hidden_from_pickers: bool = False


class EntityTypeUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=80)
    color: str | None = Field(default=None, max_length=24)
    subtypes: list[str] | None = None
    default_image_mode: str | None = None
    hidden_from_pickers: bool | None = None


class EntityTypeOut(BaseModel):
    id: str
    world_id: str
    slug: str
    label: str
    color: str
    subtypes: list[str]
    default_image_mode: str
    hidden_from_pickers: bool
    is_builtin: bool


# ---------- Links / Backlinks ----------

class CardLinkCreate(BaseModel):
    source_doc_id: str
    target_doc_id: str
    relation_label: str = Field(default="related to", max_length=120)
    kind: str = Field(default="relation", max_length=32)
    since_year: int | None = None
    until_year: int | None = None
    notes: str = Field(default="", max_length=1000)


class CardLinkUpdate(BaseModel):
    relation_label: str | None = Field(default=None, max_length=120)
    kind: str | None = Field(default=None, max_length=32)
    since_year: int | None = None
    until_year: int | None = None
    notes: str | None = None


class CardLinkOut(BaseModel):
    id: str
    world_id: str
    source_doc_id: str
    target_doc_id: str
    relation_label: str
    kind: str
    since_year: int | None
    until_year: int | None
    notes: str
    created_at: datetime


# ---------- Templates / Versions / Comments ----------

class TemplateCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    doc_type: str = Field(default="character", max_length=40)
    description: str = Field(default="", max_length=500)
    properties: list[dict[str, Any]] = Field(default_factory=list)
    body_template: str = Field(default="")


class TemplateOut(BaseModel):
    id: str
    world_id: str
    name: str
    doc_type: str
    description: str
    properties: list[dict[str, Any]]
    body_template: str
    is_builtin: bool
    created_at: datetime


class VersionCreate(BaseModel):
    label: str = Field(default="Manual Snapshot", max_length=120)


class VersionOut(BaseModel):
    id: str
    document_id: str
    label: str
    title: str
    summary: str
    content: dict[str, Any]
    properties: list[dict[str, Any]]
    word_count: int
    created_at: datetime


class CommentCreate(BaseModel):
    author: str = Field(default="Author", max_length=80)
    body: str = Field(..., min_length=1, max_length=2000)


class CommentUpdate(BaseModel):
    resolved: bool


class CommentOut(BaseModel):
    id: str
    document_id: str
    author: str
    body: str
    resolved: bool
    created_at: datetime


# ---------- Timelines & Maps ----------

class TimelineCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=140)
    description: str = Field(default="")
    calendar: dict[str, Any] | None = None


class TimelineUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    calendar: dict[str, Any] | None = None


class TimelineEventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    kind: str = Field(default="event")
    start_year: int = 0
    end_year: int | None = None
    month_label: str = ""
    day_num: int | None = None
    color: str = "#06b6d4"
    summary: str = ""
    linked_doc_ids: list[str] = Field(default_factory=list)
    caused_by_event_id: str | None = None


class TimelineEventUpdate(BaseModel):
    title: str | None = None
    kind: str | None = None
    start_year: int | None = None
    end_year: int | None = None
    month_label: str | None = None
    day_num: int | None = None
    color: str | None = None
    summary: str | None = None
    linked_doc_ids: list[str] | None = None
    caused_by_event_id: str | None = None


class MapCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=140)
    description: str = ""
    image_url: str = ""
    theme: str = "orbital"
    scale_km_per_100: float = 120.0
    layers: list[str] = Field(default_factory=lambda: ["Settlements", "Routes", "Hazards"])
    version_year: int | None = None


class MapUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    image_url: str | None = None
    theme: str | None = None
    scale_km_per_100: float | None = None
    layers: list[str] | None = None
    version_year: int | None = None


class MapMarkerCreate(BaseModel):
    label: str = Field(..., min_length=1, max_length=120)
    x: float = Field(default=50.0, ge=0, le=100)
    y: float = Field(default=50.0, ge=0, le=100)
    layer: str = "Settlements"
    icon_kind: str = "city"
    color: str = "#06b6d4"
    notes: str = ""
    linked_doc_id: str | None = None
    year_from: int | None = None
    year_until: int | None = None


class MapMarkerUpdate(BaseModel):
    label: str | None = None
    x: float | None = Field(default=None, ge=0, le=100)
    y: float | None = Field(default=None, ge=0, le=100)
    layer: str | None = None
    icon_kind: str | None = None
    color: str | None = None
    notes: str | None = None
    linked_doc_id: str | None = None
    year_from: int | None = None
    year_until: int | None = None


# ---------- Tool Records ----------

class ToolRecordCreate(BaseModel):
    tool_kind: str = Field(..., min_length=1, max_length=40)
    title: str = Field(..., min_length=1, max_length=200)
    data: dict[str, Any] = Field(default_factory=dict)
    linked_doc_id: str | None = None


class ToolRecordUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    data: dict[str, Any] | None = None
    linked_doc_id: str | None = None


class ToolRecordOut(BaseModel):
    id: str
    world_id: str
    tool_kind: str
    title: str
    data: dict[str, Any]
    linked_doc_id: str | None
    created_at: datetime
    updated_at: datetime


# ---------- Search ----------

class SearchResultDocument(BaseModel):
    id: str
    world_id: str
    folder_id: str | None
    title: str
    doc_type: str
    summary: str
    snippet: str
    word_count: int
    updated_at: datetime


class SearchResultFolder(BaseModel):
    id: str
    world_id: str
    parent_folder_id: str | None
    name: str


class SearchResponse(BaseModel):
    query: str
    documents: list[SearchResultDocument]
    folders: list[SearchResultFolder]


# ---------- Preferences ----------

class PreferenceUpsert(BaseModel):
    value: Any


class PreferenceOut(BaseModel):
    key: str
    world_id: str | None
    value: Any
    updated_at: datetime
