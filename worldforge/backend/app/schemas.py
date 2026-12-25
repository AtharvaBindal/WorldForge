import json
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

DocType = Literal[
    "document",
    "note",
    "character",
    "location",
    "faction",
    "item",
    "event",
    "lore",
    "ecology",
]

AccentColor = Literal["indigo", "cyan", "emerald", "amber", "rose"]


def compute_word_count(text: str) -> int:
    if not text:
        return 0
    return len(text.split())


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


# ---------- Documents ----------

class DocumentCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    doc_type: DocType = "document"
    folder_id: str | None = None
    summary: str = Field(default="", max_length=1000)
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
    doc_type: DocType | None = None
    folder_id: str | None = None
    move_to_root: bool = False
    summary: str | None = Field(default=None, max_length=1000)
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
    summary: str
    content: dict[str, Any]
    word_count: int
    sort_order: int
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
