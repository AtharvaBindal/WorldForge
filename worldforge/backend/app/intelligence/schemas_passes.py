"""Pydantic v2 output schemas for the EXACT established 7-pass pipeline."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

ContinuityClass = Literal[
    "confirmed_contradiction",
    "possible_contradiction",
    "unresolved_mystery",
    "intentional_ambiguity",
    "insufficient_information",
]

FactClass = Literal[
    "new",
    "changed",
    "historical",
    "rumour",
    "belief",
    "contradiction",
    "mystery",
    "ambiguous",
]


# Pass 1 — Reading
class ReadingPassOutput(BaseModel):
    chapter_summary: str = ""
    pov_character: str = ""
    primary_location: str = ""
    time_anchor: str = ""
    key_developments: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)


# Pass 2 — Extraction
class ExtractedEntity(BaseModel):
    name: str
    entity_type: str = "character"
    aliases: list[str] = Field(default_factory=list)
    description: str = ""
    attributes: dict[str, Any] = Field(default_factory=dict)
    evidence_quote: str = ""
    page_ref: str = ""


class ExtractedRelation(BaseModel):
    source_name: str
    target_name: str
    relation_label: str
    kind: str = "relation"
    since_year: int | None = None
    until_year: int | None = None
    evidence_quote: str = ""


class ExtractedEvent(BaseModel):
    title: str
    summary: str = ""
    participants: list[str] = Field(default_factory=list)
    location: str = ""
    year: int | None = None
    relative_timing: str = ""
    caused_by_title: str = ""
    evidence_quote: str = ""


class ExtractedFact(BaseModel):
    subject: str
    claim: str
    evidence_quote: str = ""
    page_ref: str = ""


class ExtractionPassOutput(BaseModel):
    entities: list[ExtractedEntity] = Field(default_factory=list)
    relationships: list[ExtractedRelation] = Field(default_factory=list)
    events: list[ExtractedEvent] = Field(default_factory=list)
    facts: list[ExtractedFact] = Field(default_factory=list)
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)


# Pass 3 — Classification
class ClassifiedFact(BaseModel):
    subject: str
    claim: str
    fact_class: FactClass = "new"
    source_perspective: str = "narrator"  # narrator | character_belief | historical_record | rumour
    rationale: str = ""
    evidence_quote: str = ""


class ClassificationPassOutput(BaseModel):
    classified_facts: list[ClassifiedFact] = Field(default_factory=list)
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)


# Pass 4 — Entity Resolution
class EntityResolutionItem(BaseModel):
    extracted_name: str
    entity_type: str = "character"
    matched_doc_id: str | None = None
    matched_title: str = ""
    resolution: Literal["existing_match", "new_entity", "uncertain_match"] = "new_entity"
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)
    note: str = ""


class EntityResolutionPassOutput(BaseModel):
    resolutions: list[EntityResolutionItem] = Field(default_factory=list)
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)


# Pass 5 — Continuity
class ContinuityFinding(BaseModel):
    classification: ContinuityClass = "possible_contradiction"
    description: str
    entity_names: list[str] = Field(default_factory=list)
    evidence_quotes: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.6, ge=0.0, le=1.0)
    suggested_resolution: str = ""


class ContinuityPassOutput(BaseModel):
    findings: list[ContinuityFinding] = Field(default_factory=list)
    confidence: float = Field(default=0.7, ge=0.0, le=1.0)


# Pass 6 — Validation
class ValidationDecision(BaseModel):
    item_label: str
    item_kind: Literal["entity", "link", "event", "fact", "continuity"] = "entity"
    approved: bool = True
    requires_user_review: bool = False
    epistemic_status: Literal[
        "source_text",
        "ai_interpretation",
        "inferred",
        "uncertain",
        "confirmed_canon",
        "user_correction",
    ] = "ai_interpretation"
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)
    uncertainty_note: str = ""


class ValidationPassOutput(BaseModel):
    decisions: list[ValidationDecision] = Field(default_factory=list)
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)


# Pass 7 — Export
class ExportPassOutput(BaseModel):
    created_documents: int = 0
    updated_documents: int = 0
    created_links: int = 0
    created_events: int = 0
    provenance_records: int = 0
    continuity_issues_created: int = 0
    staged_conflicts: int = 0
    confidence: float = 1.0


PASS_SCHEMAS = {
    "reading": ReadingPassOutput,
    "extraction": ExtractionPassOutput,
    "classification": ClassificationPassOutput,
    "entity_resolution": EntityResolutionPassOutput,
    "continuity": ContinuityPassOutput,
    "validation": ValidationPassOutput,
    "export": ExportPassOutput,
}
