"""SQLAlchemy models for the Autonomous Story Intelligence Engine (Phase 1).

All tables attach to the existing `app.database.Base` and are strictly additive:
zero existing tables or columns are modified or dropped.
"""

from __future__ import annotations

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

from app.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    """Account foundation for future authentication & multi-user isolation."""

    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=_uuid)
    email = Column(String(255), nullable=False, unique=True, index=True)
    display_name = Column(String(120), nullable=False, default="Author")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)


class ImportJob(Base):
    """Durable background import job tracking one ZIP/document universe import."""

    __tablename__ = "import_jobs"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    archive_ref = Column(Text, nullable=False, default="")
    archive_filename = Column(String(255), nullable=False, default="")
    archive_sha256 = Column(String(64), nullable=False, default="", index=True)
    archive_size_bytes = Column(Integer, nullable=False, default=0)
    auto_mode = Column(Boolean, nullable=False, default=False)
    status = Column(String(32), nullable=False, default="uploaded", index=True)
    current_stage = Column(String(60), nullable=False, default="uploaded")
    current_book = Column(String(200), nullable=False, default="")
    current_chapter_id = Column(String(36), nullable=True)
    current_pass = Column(Integer, nullable=True)
    total_chapters = Column(Integer, nullable=False, default=0)
    completed_chapters = Column(Integer, nullable=False, default=0)
    failed_chapters = Column(Integer, nullable=False, default=0)
    retry_count = Column(Integer, nullable=False, default=0)
    routing_mode = Column(String(32), nullable=False, default="local_first")
    worker_id = Column(String(120), nullable=True)
    locked_at = Column(DateTime(timezone=True), nullable=True)
    max_cost_usd = Column(Float, nullable=True)
    estimated_cost_usd = Column(Float, nullable=False, default=0.0)
    manifest_json = Column(Text, nullable=False, default="{}")
    activity_log_json = Column(Text, nullable=False, default="[]")
    error_message = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)


class ImportDocument(Base):
    """Scanned document entry inside an import manifest.

    Explicitly separates `reading_order_index` (publication/reader order)
    from `chronology_hint` / `chronology_year` (in-universe event order).
    """

    __tablename__ = "import_documents"

    id = Column(String(36), primary_key=True, default=_uuid)
    job_id = Column(String(36), ForeignKey("import_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    source_path = Column(Text, nullable=False)
    filename = Column(String(255), nullable=False)
    ext = Column(String(24), nullable=False, default="")
    sha256 = Column(String(64), nullable=False, default="", index=True)
    size_bytes = Column(Integer, nullable=False, default=0)
    doc_kind = Column(String(48), nullable=False, default="unclassified", index=True)
    book_title = Column(String(200), nullable=False, default="")
    book_number = Column(Integer, nullable=True)
    chapter_number = Column(Integer, nullable=True)
    reading_order_index = Column(Integer, nullable=True, index=True)
    order_confidence = Column(Float, nullable=False, default=0.5)
    order_uncertainty_note = Column(Text, nullable=False, default="")
    chronology_hint = Column(String(200), nullable=False, default="")
    chronology_year = Column(Integer, nullable=True)
    page_count = Column(Integer, nullable=True)
    word_count = Column(Integer, nullable=False, default=0)
    is_duplicate_of = Column(String(36), nullable=True)
    processing_version = Column(Integer, nullable=False, default=1)
    status = Column(String(32), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)


class ImportChunk(Base):
    """Retrieval-ready chunk preserving document, heading, and page provenance."""

    __tablename__ = "import_chunks"

    id = Column(String(36), primary_key=True, default=_uuid)
    import_doc_id = Column(String(36), ForeignKey("import_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    page_start = Column(Integer, nullable=True)
    page_end = Column(Integer, nullable=True)
    heading = Column(String(255), nullable=False, default="")
    text = Column(Text, nullable=False)
    token_estimate = Column(Integer, nullable=False, default=0)


class ChapterPassRun(Base):
    """Persisted intermediate result for one of the 7 established intelligence passes."""

    __tablename__ = "chapter_pass_runs"
    __table_args__ = (
        UniqueConstraint("import_doc_id", "pass_number", "prompt_version", name="uq_pass_doc_num_ver"),
    )

    id = Column(String(36), primary_key=True, default=_uuid)
    job_id = Column(String(36), ForeignKey("import_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    import_doc_id = Column(String(36), ForeignKey("import_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    pass_number = Column(Integer, nullable=False)
    pass_key = Column(String(40), nullable=False)
    status = Column(String(32), nullable=False, default="pending", index=True)
    provider = Column(String(60), nullable=False, default="")
    model = Column(String(120), nullable=False, default="")
    execution_location = Column(String(16), nullable=False, default="local")
    input_tokens = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)
    estimated_cost_usd = Column(Float, nullable=True)
    confidence = Column(Float, nullable=True)
    output_json = Column(Text, nullable=False, default="{}")
    error_message = Column(Text, nullable=False, default="")
    attempt = Column(Integer, nullable=False, default=0)
    prompt_version = Column(Integer, nullable=False, default=1)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)


class EntityProvenance(Base):
    """Traceability linking extracted canon claims back to source doc/chapter/page."""

    __tablename__ = "entity_provenance"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    entity_doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    import_doc_id = Column(String(36), ForeignKey("import_documents.id", ondelete="SET NULL"), nullable=True)
    field_path = Column(String(120), nullable=False, default="body")
    claim_text = Column(Text, nullable=False)
    epistemic_status = Column(String(32), nullable=False, default="ai_interpretation")
    chapter_label = Column(String(200), nullable=False, default="")
    page_ref = Column(String(60), nullable=False, default="")
    confidence = Column(Float, nullable=False, default=0.7)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)


class ContinuityIssue(Base):
    """Reviewable continuity & canon finding (never auto-rewrites author canon)."""

    __tablename__ = "continuity_issues"

    id = Column(String(36), primary_key=True, default=_uuid)
    world_id = Column(String(36), ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(String(36), ForeignKey("import_jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    classification = Column(String(40), nullable=False, index=True)
    # confirmed_contradiction | possible_contradiction | unresolved_mystery | intentional_ambiguity | insufficient_information
    description = Column(Text, nullable=False)
    entity_ids_json = Column(Text, nullable=False, default="[]")
    evidence_json = Column(Text, nullable=False, default="[]")
    confidence = Column(Float, nullable=False, default=0.5)
    suggested_resolution = Column(Text, nullable=False, default="")
    review_status = Column(String(24), nullable=False, default="open", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)


class AIProviderConfig(Base):
    """Provider-level settings (local Ollama or cloud provider adapters)."""

    __tablename__ = "ai_providers"
    __table_args__ = (UniqueConstraint("user_id", "provider_name", name="uq_ai_provider_user_name"),)

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    provider_name = Column(String(60), nullable=False)  # ollama | openai | gemini | anthropic | openrouter
    enabled = Column(Boolean, nullable=False, default=True)
    priority = Column(Integer, nullable=False, default=10)
    endpoint_url = Column(Text, nullable=False, default="")
    preferred_model = Column(String(120), nullable=False, default="")
    is_local = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc, onupdate=_now_utc)


class AIApiKey(Base):
    """Encrypted server-side API key record. Plaintext keys never leave the backend."""

    __tablename__ = "ai_api_keys"

    id = Column(String(36), primary_key=True, default=_uuid)
    provider_id = Column(String(36), ForeignKey("ai_providers.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(120), nullable=False, default="Default Key")
    encrypted_key = Column(Text, nullable=False)
    last4 = Column(String(8), nullable=False, default="")
    enabled = Column(Boolean, nullable=False, default=True)
    priority = Column(Integer, nullable=False, default=10)
    cooldown_until = Column(DateTime(timezone=True), nullable=True)
    last_error = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)


class AIRoutingRule(Base):
    """Task-specific model routing preferences."""

    __tablename__ = "ai_routing_rules"
    __table_args__ = (UniqueConstraint("user_id", "task_type", name="uq_ai_routing_user_task"),)

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    task_type = Column(String(60), nullable=False)
    routing_mode = Column(String(32), nullable=False, default="automatic")
    preferred_provider = Column(String(60), nullable=False, default="")
    preferred_model = Column(String(120), nullable=False, default="")
    max_cost_usd_per_job = Column(Float, nullable=True)


class AIUsageLog(Base):
    """Per-request usage & cost ledger (distinguishes estimated vs reported cost)."""

    __tablename__ = "ai_usage_logs"

    id = Column(String(36), primary_key=True, default=_uuid)
    job_id = Column(String(36), ForeignKey("import_jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    provider = Column(String(60), nullable=False)
    model = Column(String(120), nullable=False)
    task_type = Column(String(60), nullable=False)
    execution_location = Column(String(16), nullable=False, default="local")
    input_tokens = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)
    estimated_cost_usd = Column(Float, nullable=True)
    cost_is_reported = Column(Boolean, nullable=False, default=False)
    success = Column(Boolean, nullable=False, default=True)
    error_kind = Column(String(40), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now_utc)
