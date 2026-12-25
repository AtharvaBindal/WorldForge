"""Authoritative Seven-Pass Chapter Intelligence Registry.

IMPORTANT: Pass numbers, keys, and order are explicitly established by the user.
Do NOT rename, replace, or reorder these stages without explicit approval.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

PassKey = Literal[
    "reading",
    "extraction",
    "classification",
    "entity_resolution",
    "continuity",
    "validation",
    "export",
]


@dataclass(frozen=True)
class PassDefinition:
    number: int
    key: PassKey
    label: str
    description: str
    task_tier: Literal["lightweight", "efficient", "reasoning", "structured", "backend"]
    output_schema: str
    requires_prior_context: bool
    requires_approval_gate: bool
    default_timeout_seconds: int = 120
    max_retries: int = 3
    depends_on: tuple[PassKey, ...] = field(default_factory=tuple)


SEVEN_PASS_REGISTRY: tuple[PassDefinition, ...] = (
    PassDefinition(
        number=1,
        key="reading",
        label="Reading",
        description="Understand the chapter and its context (boundaries, POV, setting, beats, chronology cues).",
        task_tier="lightweight",
        output_schema="ReadingPassOutput",
        requires_prior_context=True,
        requires_approval_gate=False,
        default_timeout_seconds=120,
        depends_on=(),
    ),
    PassDefinition(
        number=2,
        key="extraction",
        label="Extraction",
        description="Extract characters, locations, factions, events, items, lore, relationships, and concrete facts.",
        task_tier="efficient",
        output_schema="ExtractionPassOutput",
        requires_prior_context=False,
        requires_approval_gate=False,
        default_timeout_seconds=180,
        depends_on=("reading",),
    ),
    PassDefinition(
        number=3,
        key="classification",
        label="Classification",
        description="Classify extracted information as new, changed, historical, rumours, beliefs, or contradictions.",
        task_tier="structured",
        output_schema="ClassificationPassOutput",
        requires_prior_context=True,
        requires_approval_gate=False,
        default_timeout_seconds=150,
        depends_on=("extraction",),
    ),
    PassDefinition(
        number=4,
        key="entity_resolution",
        label="Entity Resolution",
        description="Determine whether each extracted entity already exists in the world database or is genuinely new.",
        task_tier="reasoning",
        output_schema="EntityResolutionPassOutput",
        requires_prior_context=True,
        requires_approval_gate=False,
        default_timeout_seconds=150,
        depends_on=("classification",),
    ),
    PassDefinition(
        number=5,
        key="continuity",
        label="Continuity",
        description="Check extracted information against established canon, timelines, deaths, bloodlines, and rules.",
        task_tier="reasoning",
        output_schema="ContinuityPassOutput",
        requires_prior_context=True,
        requires_approval_gate=False,
        default_timeout_seconds=210,
        depends_on=("entity_resolution",),
    ),
    PassDefinition(
        number=6,
        key="validation",
        label="Validation",
        description="Apply approval requirements, confidence scores, epistemic status, and uncertainty flags.",
        task_tier="structured",
        output_schema="ValidationPassOutput",
        requires_prior_context=False,
        requires_approval_gate=True,
        default_timeout_seconds=90,
        depends_on=("continuity",),
    ),
    PassDefinition(
        number=7,
        key="export",
        label="Export",
        description="Convert approved intelligence into WorldForge-compatible structured records with provenance.",
        task_tier="backend",
        output_schema="ExportPassOutput",
        requires_prior_context=False,
        requires_approval_gate=False,
        default_timeout_seconds=90,
        depends_on=("validation",),
    ),
)

_BY_KEY: dict[str, PassDefinition] = {p.key: p for p in SEVEN_PASS_REGISTRY}
_BY_NUMBER: dict[int, PassDefinition] = {p.number: p for p in SEVEN_PASS_REGISTRY}


def get_pass(key_or_number: str | int) -> PassDefinition:
    if isinstance(key_or_number, int):
        if key_or_number not in _BY_NUMBER:
            raise ValueError(f"Unknown pass number: {key_or_number}. Expected 1..7.")
        return _BY_NUMBER[key_or_number]
    if key_or_number not in _BY_KEY:
        raise ValueError(f"Unknown pass key: '{key_or_number}'.")
    return _BY_KEY[key_or_number]


def list_passes() -> list[PassDefinition]:
    return list(SEVEN_PASS_REGISTRY)


def get_next_pass(current: str | int) -> PassDefinition | None:
    p = get_pass(current)
    return _BY_NUMBER.get(p.number + 1)
