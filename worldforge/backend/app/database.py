from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    future=True,
)


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record):
    if DATABASE_URL.startswith("sqlite"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def ensure_schema_migrations():
    """Lightweight idempotent column additions for existing Phase 1 SQLite DBs."""
    inspector = inspect(engine)
    if "documents" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("documents")}
    additions = [
        ("subtype", "VARCHAR(80) NOT NULL DEFAULT ''"),
        ("aliases_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("tags_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("properties_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("image_url", "TEXT NOT NULL DEFAULT ''"),
        ("image_crop_json", "TEXT NOT NULL DEFAULT '{}'"),
        ("hide_from_wiki", "BOOLEAN NOT NULL DEFAULT 0"),
        ("spoiler_year", "INTEGER"),
        ("archived_at", "DATETIME"),
    ]
    with engine.begin() as conn:
        for col_name, ddl in additions:
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE documents ADD COLUMN {col_name} {ddl}"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
