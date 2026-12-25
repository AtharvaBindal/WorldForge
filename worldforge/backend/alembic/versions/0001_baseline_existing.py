"""Baseline marker for existing WorldForge v0.2 tables.

Safe to `alembic stamp 0001_baseline` on any existing database — performs NO
destructive DDL and preserves all user tables and records intact.
"""

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing v0.2 schema (`worlds`, `folders`, `documents`, `entity_types`,
    # `card_links`, `templates`, `document_versions`, `document_comments`,
    # `timelines`, `timeline_events`, `world_maps`, `map_markers`,
    # `world_tool_records`, `app_preferences`) is preserved without alteration.
    pass


def downgrade() -> None:
    pass
