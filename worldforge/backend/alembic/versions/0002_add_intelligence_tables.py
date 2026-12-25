"""Add Phase 1 Story Intelligence tables (additive only).

Revision ID: 0002_intelligence
Revises: 0001_baseline
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_intelligence"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None


def _table_exists(name: str) -> bool:
    return name in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    if not _table_exists("users"):
        op.create_table(
            "users",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("email", sa.String(255), nullable=False, unique=True),
            sa.Column("display_name", sa.String(120), nullable=False, server_default="Author"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_users_email", "users", ["email"])

    if not _table_exists("import_jobs"):
        op.create_table(
            "import_jobs",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("world_id", sa.String(36), sa.ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False),
            sa.Column("archive_ref", sa.Text(), nullable=False, server_default=""),
            sa.Column("archive_filename", sa.String(255), nullable=False, server_default=""),
            sa.Column("archive_sha256", sa.String(64), nullable=False, server_default=""),
            sa.Column("archive_size_bytes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("auto_mode", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("status", sa.String(32), nullable=False, server_default="uploaded"),
            sa.Column("current_stage", sa.String(60), nullable=False, server_default="uploaded"),
            sa.Column("current_book", sa.String(200), nullable=False, server_default=""),
            sa.Column("current_chapter_id", sa.String(36), nullable=True),
            sa.Column("current_pass", sa.Integer(), nullable=True),
            sa.Column("total_chapters", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("completed_chapters", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("failed_chapters", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("routing_mode", sa.String(32), nullable=False, server_default="local_first"),
            sa.Column("worker_id", sa.String(120), nullable=True),
            sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("max_cost_usd", sa.Float(), nullable=True),
            sa.Column("estimated_cost_usd", sa.Float(), nullable=False, server_default="0"),
            sa.Column("manifest_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("activity_log_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("error_message", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_import_jobs_world_id", "import_jobs", ["world_id"])
        op.create_index("ix_import_jobs_status", "import_jobs", ["status"])

    if not _table_exists("import_documents"):
        op.create_table(
            "import_documents",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("import_jobs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("world_id", sa.String(36), sa.ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False),
            sa.Column("source_path", sa.Text(), nullable=False),
            sa.Column("filename", sa.String(255), nullable=False),
            sa.Column("ext", sa.String(24), nullable=False, server_default=""),
            sa.Column("sha256", sa.String(64), nullable=False, server_default=""),
            sa.Column("size_bytes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("doc_kind", sa.String(48), nullable=False, server_default="unclassified"),
            sa.Column("book_title", sa.String(200), nullable=False, server_default=""),
            sa.Column("book_number", sa.Integer(), nullable=True),
            sa.Column("chapter_number", sa.Integer(), nullable=True),
            sa.Column("reading_order_index", sa.Integer(), nullable=True),
            sa.Column("order_confidence", sa.Float(), nullable=False, server_default="0.5"),
            sa.Column("order_uncertainty_note", sa.Text(), nullable=False, server_default=""),
            sa.Column("chronology_hint", sa.String(200), nullable=False, server_default=""),
            sa.Column("chronology_year", sa.Integer(), nullable=True),
            sa.Column("page_count", sa.Integer(), nullable=True),
            sa.Column("word_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_duplicate_of", sa.String(36), nullable=True),
            sa.Column("processing_version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("status", sa.String(32), nullable=False, server_default="pending"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_import_documents_job_id", "import_documents", ["job_id"])
        op.create_index("ix_import_documents_reading_order_index", "import_documents", ["reading_order_index"])

    if not _table_exists("import_chunks"):
        op.create_table(
            "import_chunks",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("import_doc_id", sa.String(36), sa.ForeignKey("import_documents.id", ondelete="CASCADE"), nullable=False),
            sa.Column("chunk_index", sa.Integer(), nullable=False),
            sa.Column("page_start", sa.Integer(), nullable=True),
            sa.Column("page_end", sa.Integer(), nullable=True),
            sa.Column("heading", sa.String(255), nullable=False, server_default=""),
            sa.Column("text", sa.Text(), nullable=False),
            sa.Column("token_estimate", sa.Integer(), nullable=False, server_default="0"),
        )
        op.create_index("ix_import_chunks_import_doc_id", "import_chunks", ["import_doc_id"])

    if not _table_exists("chapter_pass_runs"):
        op.create_table(
            "chapter_pass_runs",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("import_jobs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("import_doc_id", sa.String(36), sa.ForeignKey("import_documents.id", ondelete="CASCADE"), nullable=False),
            sa.Column("pass_number", sa.Integer(), nullable=False),
            sa.Column("pass_key", sa.String(40), nullable=False),
            sa.Column("status", sa.String(32), nullable=False, server_default="pending"),
            sa.Column("provider", sa.String(60), nullable=False, server_default=""),
            sa.Column("model", sa.String(120), nullable=False, server_default=""),
            sa.Column("execution_location", sa.String(16), nullable=False, server_default="local"),
            sa.Column("input_tokens", sa.Integer(), nullable=True),
            sa.Column("output_tokens", sa.Integer(), nullable=True),
            sa.Column("estimated_cost_usd", sa.Float(), nullable=True),
            sa.Column("confidence", sa.Float(), nullable=True),
            sa.Column("output_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("error_message", sa.Text(), nullable=False, server_default=""),
            sa.Column("attempt", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("prompt_version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("import_doc_id", "pass_number", "prompt_version", name="uq_pass_doc_num_ver"),
        )

    if not _table_exists("entity_provenance"):
        op.create_table(
            "entity_provenance",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("world_id", sa.String(36), sa.ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False),
            sa.Column("entity_doc_id", sa.String(36), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=False),
            sa.Column("import_doc_id", sa.String(36), sa.ForeignKey("import_documents.id", ondelete="SET NULL"), nullable=True),
            sa.Column("field_path", sa.String(120), nullable=False, server_default="body"),
            sa.Column("claim_text", sa.Text(), nullable=False),
            sa.Column("epistemic_status", sa.String(32), nullable=False, server_default="ai_interpretation"),
            sa.Column("chapter_label", sa.String(200), nullable=False, server_default=""),
            sa.Column("page_ref", sa.String(60), nullable=False, server_default=""),
            sa.Column("confidence", sa.Float(), nullable=False, server_default="0.7"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )

    if not _table_exists("continuity_issues"):
        op.create_table(
            "continuity_issues",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("world_id", sa.String(36), sa.ForeignKey("worlds.id", ondelete="CASCADE"), nullable=False),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("import_jobs.id", ondelete="SET NULL"), nullable=True),
            sa.Column("classification", sa.String(40), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("entity_ids_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("evidence_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("confidence", sa.Float(), nullable=False, server_default="0.5"),
            sa.Column("suggested_resolution", sa.Text(), nullable=False, server_default=""),
            sa.Column("review_status", sa.String(24), nullable=False, server_default="open"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )

    if not _table_exists("ai_providers"):
        op.create_table(
            "ai_providers",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("provider_name", sa.String(60), nullable=False),
            sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("priority", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("endpoint_url", sa.Text(), nullable=False, server_default=""),
            sa.Column("preferred_model", sa.String(120), nullable=False, server_default=""),
            sa.Column("is_local", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("user_id", "provider_name", name="uq_ai_provider_user_name"),
        )

    if not _table_exists("ai_api_keys"):
        op.create_table(
            "ai_api_keys",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("provider_id", sa.String(36), sa.ForeignKey("ai_providers.id", ondelete="CASCADE"), nullable=False),
            sa.Column("label", sa.String(120), nullable=False, server_default="Default Key"),
            sa.Column("encrypted_key", sa.Text(), nullable=False),
            sa.Column("last4", sa.String(8), nullable=False, server_default=""),
            sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("priority", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("cooldown_until", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_error", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )

    if not _table_exists("ai_routing_rules"):
        op.create_table(
            "ai_routing_rules",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("task_type", sa.String(60), nullable=False),
            sa.Column("routing_mode", sa.String(32), nullable=False, server_default="automatic"),
            sa.Column("preferred_provider", sa.String(60), nullable=False, server_default=""),
            sa.Column("preferred_model", sa.String(120), nullable=False, server_default=""),
            sa.Column("max_cost_usd_per_job", sa.Float(), nullable=True),
            sa.UniqueConstraint("user_id", "task_type", name="uq_ai_routing_user_task"),
        )

    if not _table_exists("ai_usage_logs"):
        op.create_table(
            "ai_usage_logs",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("job_id", sa.String(36), sa.ForeignKey("import_jobs.id", ondelete="SET NULL"), nullable=True),
            sa.Column("provider", sa.String(60), nullable=False),
            sa.Column("model", sa.String(120), nullable=False),
            sa.Column("task_type", sa.String(60), nullable=False),
            sa.Column("execution_location", sa.String(16), nullable=False, server_default="local"),
            sa.Column("input_tokens", sa.Integer(), nullable=True),
            sa.Column("output_tokens", sa.Integer(), nullable=True),
            sa.Column("estimated_cost_usd", sa.Float(), nullable=True),
            sa.Column("cost_is_reported", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("success", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("error_kind", sa.String(40), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )


def downgrade() -> None:
    for table in (
        "ai_usage_logs",
        "ai_routing_rules",
        "ai_api_keys",
        "ai_providers",
        "continuity_issues",
        "entity_provenance",
        "chapter_pass_runs",
        "import_chunks",
        "import_documents",
        "import_jobs",
        "users",
    ):
        if _table_exists(table):
            op.drop_table(table)
