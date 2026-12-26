from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import APP_ENV, APP_NAME, CORS_ORIGINS, SEED_DEMO_DATA
from app.database import Base, SessionLocal, engine, ensure_schema_migrations
import app.models_intelligence  # noqa: F401
from app.routers import documents, entity_types, folders, intelligence, links, preferences, search, tools, worlds
from app.seed import seed_demo_world


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations()
    if SEED_DEMO_DATA:
        db = SessionLocal()
        try:
            seed_demo_world(db)
        finally:
            db.close()
    yield


app = FastAPI(title=APP_NAME, version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    detail = str(exc) if APP_ENV == "development" else "Internal server error."
    return JSONResponse(status_code=500, content={"detail": detail})


@app.get("/api/health", tags=["health"])
def health_check():
    return {"status": "ok", "app": APP_NAME, "phase": 2, "version": "0.2.0"}


app.include_router(worlds.router)
app.include_router(folders.router)
app.include_router(documents.router)
app.include_router(entity_types.router)
app.include_router(links.router)
app.include_router(tools.router)
app.include_router(search.router)
app.include_router(preferences.router)
app.include_router(intelligence.router)
