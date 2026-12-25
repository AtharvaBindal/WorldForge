"""Data-contract bridge between Intelligence Pass 7 (Export) and existing WorldForge tables.

Verifies that exported entities, relationships, and events satisfy the exact
Pydantic schemas and fields consumed by the current WorldForge UI views:
- `documents` (Card Studio, Sidebar, Dashboard, Table, Wiki, Search)
- `card_links` (Backlinks Drawer, Cytoscape World Graph, Time Slider)
- `timelines` / `timeline_events` (Timelines & Calendar View)
- `entity_types` (Types & Colors Manager, Graph colors)
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from app.schemas import CardLinkCreate, DocumentCreate, TimelineEventCreate


class ExportedEntityPayload(BaseModel):
    """Payload validated against existing DocumentCreate schema before writing."""

    source_import_doc_id: str
    action: str = Field(pattern="^(create|update|stage_conflict)$")
    target_existing_doc_id: str | None = None
    document: DocumentCreate
    epistemic_status: str = Field(
        default="ai_interpretation",
        pattern="^(source_text|ai_interpretation|inferred|uncertain|confirmed_canon|user_correction)$",
    )
    confidence: float = Field(ge=0.0, le=1.0, default=0.7)
    page_ref: str = ""


class ExportedLinkPayload(BaseModel):
    """Payload validated against existing CardLinkCreate schema."""

    link: CardLinkCreate
    epistemic_status: str = "ai_interpretation"
    confidence: float = Field(ge=0.0, le=1.0, default=0.7)


class ExportedTimelineEventPayload(BaseModel):
    """Payload validated against existing TimelineEventCreate schema."""

    timeline_id: str
    event: TimelineEventCreate
    epistemic_status: str = "ai_interpretation"
    confidence: float = Field(ge=0.0, le=1.0, default=0.7)


class ExportPassBundle(BaseModel):
    """Complete output contract of Pass 7 (Export)."""

    world_id: str
    job_id: str
    import_doc_id: str
    entities: list[ExportedEntityPayload] = Field(default_factory=list)
    links: list[ExportedLinkPayload] = Field(default_factory=list)
    timeline_events: list[ExportedTimelineEventPayload] = Field(default_factory=list)
    staged_conflicts: list[dict[str, Any]] = Field(default_factory=list)
