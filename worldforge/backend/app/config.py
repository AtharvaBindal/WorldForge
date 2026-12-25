import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

IS_VERCEL = bool(os.getenv("VERCEL"))

APP_NAME = os.getenv("WORLDFORGE_APP_NAME", "WorldForge API")
APP_ENV = os.getenv("WORLDFORGE_ENV", "production" if IS_VERCEL else "development")

# On Vercel Serverless, the deployment filesystem is read-only except /tmp (ephemeral).
# Set DATABASE_URL to a persistent hosted database (e.g. Postgres) for durable production data.
DEFAULT_DB_PATH = Path("/tmp/worldforge.db") if IS_VERCEL else (BASE_DIR / "worldforge.db")
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH.as_posix()}")

_default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
for _vercel_host in (os.getenv("VERCEL_URL"), os.getenv("VERCEL_PROJECT_PRODUCTION_URL")):
    if _vercel_host:
        _default_origins.append(f"https://{_vercel_host.strip()}")

_raw_origins = os.getenv("CORS_ORIGINS", ",".join(_default_origins))
CORS_ORIGINS = [origin.strip() for origin in _raw_origins.split(",") if origin.strip()]

SEED_DEMO_DATA = os.getenv("SEED_DEMO_DATA", "true").lower() in ("1", "true", "yes")

# Story Intelligence Engine configuration (Phase 1+)
WORLDFORGE_ENCRYPTION_KEY = os.getenv("WORLDFORGE_ENCRYPTION_KEY", "")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
WORKER_MODE = os.getenv("WORKER_MODE", "local")  # local | cloud
WORKER_LEASE_SECONDS = int(os.getenv("WORKER_LEASE_SECONDS", "300"))
