"""REST API routers for Story Import Center, Shared Bridge API, Continuity, Provenance, Q&A, and AI Settings."""

from __future__ import annotations

import json
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import OLLAMA_BASE_URL
from app.database import get_db
from app.intelligence.crypto import SecretConfigError, encrypt_secret, mask_secret
from app.intelligence.jobs import InvalidJobTransitionError, JobStatus, assert_transition
from app.intelligence.organizer import assign_reading_order, chunk_pages, extract_structure_metadata
from app.intelligence.parsers import ExtractedPage, parse_document
from app.intelligence.pass_registry import list_passes
from app.intelligence.pipeline import append_activity, run_document_seven_passes
from app.intelligence.providers.base import RoutingMode
from app.intelligence.providers.ollama import OllamaAdapter
from app.intelligence.query import answer_universe_question
from app.intelligence.router import AIRouter
from app.intelligence.zip_security import UnsafeArchiveError, compute_sha256_bytes, safe_extract_zip
from app.models import World
from app.models_intelligence import (
    AIApiKey,
    AIProviderConfig,
    AIRoutingRule,
    AIUsageLog,
    ChapterPassRun,
    ContinuityIssue,
    EntityProvenance,
    ImportChunk,
    ImportDocument,
    ImportJob,
)
from app.schemas import safe_json_loads

router = APIRouter(prefix="/api", tags=["intelligence"])


def _ensure_world(world_id: str, db: Session) -> World:
    w = db.query(World).filter(World.id == world_id).first()
    if not w:
        raise HTTPException(status_code=404, detail="World not found.")
    return w


def _ser_job(job: ImportJob, db: Session | None = None, include_details: bool = False) -> dict:
    payload: dict[str, Any] = {
        "id": job.id,
        "world_id": job.world_id,
        "archive_filename": job.archive_filename,
        "archive_size_bytes": job.archive_size_bytes,
        "auto_mode": bool(job.auto_mode),
        "status": job.status,
        "current_stage": job.current_stage,
        "current_book": job.current_book,
        "current_chapter_id": job.current_chapter_id,
        "current_pass": job.current_pass,
        "total_chapters": job.total_chapters,
        "completed_chapters": job.completed_chapters,
        "failed_chapters": job.failed_chapters,
        "retry_count": job.retry_count,
        "routing_mode": job.routing_mode,
        "max_cost_usd": job.max_cost_usd,
        "estimated_cost_usd": job.estimated_cost_usd,
        "error_message": job.error_message,
        "activity_log": safe_json_loads(job.activity_log_json, []),
        "created_at": job.created_at,
        "updated_at": job.updated_at,
    }
    if include_details and db is not None:
        docs = (
            db.query(ImportDocument)
            .filter(ImportDocument.job_id == job.id)
            .order_by(
                ImportDocument.reading_order_index.is_(None).asc(),
                ImportDocument.reading_order_index.asc(),
                ImportDocument.source_path.asc(),
            )
            .all()
        )
        passes = db.query(ChapterPassRun).filter(ChapterPassRun.job_id == job.id).all()
        payload["manifest"] = [
            {
                "id": d.id,
                "source_path": d.source_path,
                "filename": d.filename,
                "ext": d.ext,
                "doc_kind": d.doc_kind,
                "book_title": d.book_title,
                "book_number": d.book_number,
                "chapter_number": d.chapter_number,
                "reading_order_index": d.reading_order_index,
                "order_confidence": d.order_confidence,
                "order_uncertainty_note": d.order_uncertainty_note,
                "chronology_hint": d.chronology_hint,
                "chronology_year": d.chronology_year,
                "page_count": d.page_count,
                "word_count": d.word_count,
                "is_duplicate_of": d.is_duplicate_of,
                "status": d.status,
            }
            for d in docs
        ]
        payload["pass_runs"] = [
            {
                "id": p.id,
                "import_doc_id": p.import_doc_id,
                "pass_number": p.pass_number,
                "pass_key": p.pass_key,
                "status": p.status,
                "provider": p.provider,
                "model": p.model,
                "execution_location": p.execution_location,
                "confidence": p.confidence,
                "estimated_cost_usd": p.estimated_cost_usd,
                "error_message": p.error_message,
                "attempt": p.attempt,
            }
            for p in passes
        ]
    return payload


# ---------- Pass Registry Info ----------

@router.get("/intelligence/passes")
def get_pass_definitions():
    return [
        {
            "number": p.number,
            "key": p.key,
            "label": p.label,
            "description": p.description,
            "task_tier": p.task_tier,
            "requires_approval_gate": p.requires_approval_gate,
        }
        for p in list_passes()
    ]


# ---------- ZIP Story Import ----------

@router.post("/intelligence/worlds/{world_id}/upload-zip", status_code=status.HTTP_201_CREATED)
async def upload_story_zip(
    world_id: str,
    file: UploadFile = File(...),
    auto_mode: bool = Form(default=False),
    routing_mode: str = Form(default="local_first"),
    max_cost_usd: float | None = Form(default=None),
    db: Session = Depends(get_db),
):
    _ensure_world(world_id, db)
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Please upload a .zip archive.")

    raw = await file.read()
    archive_sha = compute_sha256_bytes(raw)
    job = ImportJob(
        world_id=world_id,
        archive_filename=file.filename,
        archive_sha256=archive_sha,
        archive_size_bytes=len(raw),
        auto_mode=auto_mode,
        status=JobStatus.EXTRACTING.value,
        current_stage="extracting",
        routing_mode=routing_mode,
        max_cost_usd=max_cost_usd,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    append_activity(db, job, f"Uploaded '{file.filename}' ({len(raw):,} bytes).")

    tmp_dir = Path(tempfile.mkdtemp(prefix="wf_zip_"))
    try:
        zip_path = tmp_dir / "upload.zip"
        zip_path.write_bytes(raw)
        extracted, skipped = safe_extract_zip(zip_path, tmp_dir / "extracted")
        append_activity(db, job, f"ZIP safely extracted: {len(extracted)} supported file(s), {len(skipped)} skipped.")

        job.status = JobStatus.ORGANIZING.value
        job.current_stage = "organizing"
        db.commit()

        # Check existing hashes in this world for incremental duplicate detection
        prior_hashes = {
            row.sha256: row.id
            for row in db.query(ImportDocument.sha256, ImportDocument.id)
            .filter(ImportDocument.world_id == world_id)
            .all()
            if row.sha256
        }

        staged: list[tuple[str, Any, Any, Any]] = []
        seen_in_archive: dict[str, str] = {}
        for entry in extracted:
            parsed = parse_document(entry.local_path, entry.ext)
            meta = extract_structure_metadata(entry.source_path, entry.filename, parsed)
            staged.append((entry.source_path, entry, parsed, meta))

        assign_reading_order([(p, m) for p, _e, _pd, m in staged])

        books_found: set[str] = set()
        narrative_count = 0
        dup_count = 0
        unique_count = 0
        for _path, entry, parsed, meta in staged:
            dup_of = prior_hashes.get(entry.sha256) or seen_in_archive.get(entry.sha256)
            if dup_of:
                dup_count += 1
            else:
                unique_count += 1
            imp_doc = ImportDocument(
                job_id=job.id,
                world_id=world_id,
                source_path=entry.source_path,
                filename=entry.filename,
                ext=entry.ext,
                sha256=entry.sha256,
                size_bytes=entry.size_bytes,
                doc_kind=meta.doc_kind,
                book_title=meta.book_title,
                book_number=meta.book_number,
                chapter_number=meta.chapter_number,
                reading_order_index=meta.reading_order_index,
                order_confidence=meta.order_confidence,
                order_uncertainty_note="; ".join([n for n in [meta.order_uncertainty_note, *parsed.warnings] if n]),
                chronology_hint=meta.chronology_hint,
                chronology_year=meta.chronology_year,
                page_count=parsed.page_count,
                word_count=parsed.word_count,
                is_duplicate_of=dup_of,
                status="duplicate" if dup_of else "pending",
            )
            db.add(imp_doc)
            db.flush()
            if entry.sha256 not in seen_in_archive:
                seen_in_archive[entry.sha256] = imp_doc.id
            if meta.book_title:
                books_found.add(meta.book_title)
            if not dup_of and meta.doc_kind in ("chapter", "side_story"):
                narrative_count += 1

            for ch in chunk_pages(parsed.pages):
                db.add(
                    ImportChunk(
                        import_doc_id=imp_doc.id,
                        chunk_index=ch.chunk_index,
                        page_start=ch.page_start,
                        page_end=ch.page_end,
                        heading=ch.heading,
                        text=ch.text,
                        token_estimate=ch.token_estimate,
                    )
                )

        job.total_chapters = unique_count
        job.status = JobStatus.QUEUED.value if auto_mode else JobStatus.AWAITING_CONFIRMATION.value
        job.current_stage = job.status
        db.commit()
        append_activity(
            db,
            job,
            f"Manifest ready: {len(books_found)} book(s), {narrative_count} chapter(s), "
            f"{dup_count} duplicate(s) skipped from reprocessing.",
        )
        return _ser_job(job, db, include_details=True)

    except UnsafeArchiveError as exc:
        job.status = JobStatus.FAILED.value
        job.error_message = str(exc)
        db.commit()
        append_activity(db, job, f"Blocked unsafe archive: {exc}")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


# ---------- Shared Bridge Extension Import API ----------

class BridgeImportRequest(BaseModel):
    source_type: str = Field(default="bridge_extension")
    source_url: str = Field(default="")
    book_title: str = Field(default="")
    book_number: int | None = None
    chapter_number: int | None = None
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=1)
    doc_kind: str = Field(default="chapter")
    reading_order_index: int | None = None
    auto_start: bool = True
    routing_mode: str = "local_first"


@router.post("/intelligence/worlds/{world_id}/bridge-import", status_code=status.HTTP_201_CREATED)
def bridge_import(world_id: str, payload: BridgeImportRequest, db: Session = Depends(get_db)):
    """Shared ingestion API for WorldForge Bridge browser extension & external tools."""
    _ensure_world(world_id, db)
    content_bytes = payload.content.encode("utf-8")
    sha = compute_sha256_bytes(content_bytes)
    dup = (
        db.query(ImportDocument)
        .filter(ImportDocument.world_id == world_id, ImportDocument.sha256 == sha)
        .first()
    )
    job = ImportJob(
        world_id=world_id,
        archive_filename=f"[Bridge] {payload.title}"[:250],
        archive_sha256=sha,
        archive_size_bytes=len(content_bytes),
        auto_mode=payload.auto_start,
        status=JobStatus.QUEUED.value if (payload.auto_start and not dup) else JobStatus.AWAITING_CONFIRMATION.value,
        current_stage="bridge_received",
        routing_mode=payload.routing_mode,
        total_chapters=0 if dup else 1,
    )
    db.add(job)
    db.flush()

    imp_doc = ImportDocument(
        job_id=job.id,
        world_id=world_id,
        source_path=payload.source_url or f"bridge://{payload.title}",
        filename=payload.title[:250],
        ext=".md",
        sha256=sha,
        size_bytes=len(content_bytes),
        doc_kind=payload.doc_kind,
        book_title=payload.book_title,
        book_number=payload.book_number,
        chapter_number=payload.chapter_number,
        reading_order_index=payload.reading_order_index or payload.chapter_number or 1,
        order_confidence=0.95 if payload.chapter_number is not None else 0.6,
        word_count=len(payload.content.split()),
        is_duplicate_of=dup.id if dup else None,
        status="duplicate" if dup else "pending",
    )
    db.add(imp_doc)
    db.flush()

    for ch in chunk_pages([ExtractedPage(page_number=1, text=payload.content)]):
        db.add(
            ImportChunk(
                import_doc_id=imp_doc.id,
                chunk_index=ch.chunk_index,
                page_start=ch.page_start,
                page_end=ch.page_end,
                heading=ch.heading,
                text=ch.text,
                token_estimate=ch.token_estimate,
            )
        )
    db.commit()
    append_activity(
        db,
        job,
        f"Bridge import received from {payload.source_url or 'extension'}" + (" (duplicate detected)." if dup else "."),
    )
    return _ser_job(job, db, include_details=True)


# ---------- Jobs & Controls ----------

@router.get("/intelligence/worlds/{world_id}/jobs")
def list_jobs(world_id: str, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    rows = (
        db.query(ImportJob)
        .filter(ImportJob.world_id == world_id)
        .order_by(ImportJob.created_at.desc())
        .limit(40)
        .all()
    )
    return [_ser_job(j, db, include_details=False) for j in rows]


@router.get("/intelligence/jobs/{job_id}")
def get_job(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ImportJob).filter(ImportJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Import job not found.")
    return _ser_job(job, db, include_details=True)


class ManifestPatch(BaseModel):
    doc_kind: str | None = None
    book_title: str | None = None
    book_number: int | None = None
    chapter_number: int | None = None
    reading_order_index: int | None = None
    chronology_hint: str | None = None


@router.patch("/intelligence/jobs/{job_id}/manifest/{import_doc_id}")
def patch_manifest_item(job_id: str, import_doc_id: str, payload: ManifestPatch, db: Session = Depends(get_db)):
    item = (
        db.query(ImportDocument)
        .filter(ImportDocument.id == import_doc_id, ImportDocument.job_id == job_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Manifest item not found.")
    for field in ("doc_kind", "book_title", "book_number", "chapter_number", "reading_order_index", "chronology_hint"):
        val = getattr(payload, field)
        if val is not None:
            setattr(item, field, val)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "doc_kind": item.doc_kind, "reading_order_index": item.reading_order_index}


@router.post("/intelligence/jobs/{job_id}/{action}")
def control_job(job_id: str, action: str, db: Session = Depends(get_db)):
    job = db.query(ImportJob).filter(ImportJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Import job not found.")
    target_map = {
        "start": JobStatus.QUEUED,
        "resume": JobStatus.QUEUED,
        "retry": JobStatus.QUEUED,
        "pause": JobStatus.PAUSED,
        "cancel": JobStatus.CANCELLED,
    }
    if action not in target_map:
        raise HTTPException(status_code=400, detail=f"Unsupported action: {action}")
    try:
        nxt = assert_transition(job.status, target_map[action])
    except InvalidJobTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    job.status = nxt.value
    job.current_stage = nxt.value
    if action == "retry":
        job.retry_count += 1
        job.error_message = ""
        # Reset failed docs/passes so only failed stages retry
        for d in db.query(ImportDocument).filter(ImportDocument.job_id == job.id, ImportDocument.status == "failed").all():
            d.status = "pending"
    db.commit()
    append_activity(db, job, f"Job action '{action}' -> status '{nxt.value}'.")
    return _ser_job(job, db, include_details=True)


@router.post("/intelligence/jobs/{job_id}/run-next")
async def run_next_chapter(job_id: str, db: Session = Depends(get_db)):
    """Execute the 7-pass pipeline on the next pending document in reading order."""
    job = db.query(ImportJob).filter(ImportJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Import job not found.")
    if job.status in (JobStatus.PAUSED.value, JobStatus.CANCELLED.value):
        return _ser_job(job, db, include_details=True)

    next_doc = (
        db.query(ImportDocument)
        .filter(
            ImportDocument.job_id == job.id,
            ImportDocument.is_duplicate_of.is_(None),
            ImportDocument.status.in_(["pending", "failed"]),
        )
        .order_by(
            ImportDocument.reading_order_index.is_(None).asc(),
            ImportDocument.reading_order_index.asc(),
            ImportDocument.filename.asc(),
        )
        .first()
    )
    if not next_doc:
        job.status = JobStatus.COMPLETED.value
        job.current_stage = "completed"
        db.commit()
        return _ser_job(job, db, include_details=True)

    job.status = JobStatus.PROCESSING.value
    job.locked_at = datetime.now(timezone.utc)
    db.commit()
    router_engine = AIRouter(db)
    failed_this_run = False
    try:
        await run_document_seven_passes(db, job, next_doc, router_engine)
    except Exception as exc:
        failed_this_run = True
        job.failed_chapters += 1
        job.error_message = str(exc)[:600]
        db.commit()
    finally:
        db.refresh(job)
        job.completed_chapters = (
            db.query(ImportDocument)
            .filter(ImportDocument.job_id == job.id, ImportDocument.status == "completed")
            .count()
        )
        job.locked_at = None
        if job.status == JobStatus.PROCESSING.value:
            remaining = (
                db.query(ImportDocument)
                .filter(
                    ImportDocument.job_id == job.id,
                    ImportDocument.is_duplicate_of.is_(None),
                    ImportDocument.status == "pending",
                )
                .count()
            )
            if remaining == 0:
                job.status = (
                    JobStatus.FAILED.value
                    if (failed_this_run or (job.failed_chapters > 0 and job.completed_chapters == 0))
                    else JobStatus.COMPLETED.value
                )
            else:
                job.status = JobStatus.QUEUED.value
            job.current_stage = job.status
        db.commit()
    return _ser_job(job, db, include_details=True)


# ---------- Continuity Review & Provenance ----------

@router.get("/intelligence/worlds/{world_id}/continuity")
def list_continuity_issues(
    world_id: str,
    classification: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _ensure_world(world_id, db)
    q = db.query(ContinuityIssue).filter(ContinuityIssue.world_id == world_id)
    if classification:
        q = q.filter(ContinuityIssue.classification == classification)
    if review_status:
        q = q.filter(ContinuityIssue.review_status == review_status)
    rows = q.order_by(ContinuityIssue.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "world_id": r.world_id,
            "job_id": r.job_id,
            "classification": r.classification,
            "description": r.description,
            "entity_ids": safe_json_loads(r.entity_ids_json, []),
            "evidence": safe_json_loads(r.evidence_json, []),
            "confidence": r.confidence,
            "suggested_resolution": r.suggested_resolution,
            "review_status": r.review_status,
            "created_at": r.created_at,
        }
        for r in rows
    ]


class ContinuityPatch(BaseModel):
    review_status: str = Field(pattern="^(open|accepted|dismissed|intentional)$")
    suggested_resolution: str | None = None


@router.patch("/intelligence/continuity/{issue_id}")
def update_continuity_issue(issue_id: str, payload: ContinuityPatch, db: Session = Depends(get_db)):
    row = db.query(ContinuityIssue).filter(ContinuityIssue.id == issue_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Continuity issue not found.")
    row.review_status = payload.review_status
    if payload.suggested_resolution is not None:
        row.suggested_resolution = payload.suggested_resolution
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": row.id, "review_status": row.review_status}


@router.get("/intelligence/worlds/{world_id}/provenance/{doc_id}")
def get_entity_provenance(world_id: str, doc_id: str, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    rows = (
        db.query(EntityProvenance)
        .filter(EntityProvenance.world_id == world_id, EntityProvenance.entity_doc_id == doc_id)
        .order_by(EntityProvenance.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "field_path": r.field_path,
            "claim_text": r.claim_text,
            "epistemic_status": r.epistemic_status,
            "chapter_label": r.chapter_label,
            "page_ref": r.page_ref,
            "confidence": r.confidence,
            "created_at": r.created_at,
        }
        for r in rows
    ]


# ---------- Source-Backed Universe Q&A ----------

class AskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    routing_mode: str = "local_first"


@router.post("/intelligence/worlds/{world_id}/ask")
async def ask_universe(world_id: str, payload: AskRequest, db: Session = Depends(get_db)):
    _ensure_world(world_id, db)
    mode = RoutingMode(payload.routing_mode) if payload.routing_mode in RoutingMode._value2member_map_ else RoutingMode.LOCAL_FIRST
    return await answer_universe_question(db, world_id, payload.question.strip(), routing_mode=mode)


# ---------- AI Router, Ollama Connector, Key Vault & Usage ----------

@router.get("/ai/ollama/status")
async def check_ollama_status(endpoint: str | None = Query(default=None)):
    url = (endpoint or OLLAMA_BASE_URL).strip() or OLLAMA_BASE_URL
    adapter = OllamaAdapter(base_url=url)
    reachable = await adapter.health_check()
    models = await adapter.list_models() if reachable else []
    return {
        "endpoint": url,
        "reachable": reachable,
        "models": [
            {
                "model_id": m.model_id,
                "context_window": m.context_window,
                "reasoning_tier": m.reasoning_tier,
                "supports_json_schema": m.supports_json_schema,
            }
            for m in models
        ],
        "note": (
            "Connected to local Ollama."
            if reachable
            else "Ollama not reachable from this backend. If deployed on Vercel, run the local companion worker (`python -m app.worker --mode local`) or configure a cloud provider key."
        ),
    }


@router.get("/ai/providers")
def list_ai_providers(db: Session = Depends(get_db)):
    configs = db.query(AIProviderConfig).order_by(AIProviderConfig.priority.asc()).all()
    out = []
    for c in configs:
        keys = db.query(AIApiKey).filter(AIApiKey.provider_id == c.id).order_by(AIApiKey.priority.asc()).all()
        out.append(
            {
                "id": c.id,
                "provider_name": c.provider_name,
                "enabled": bool(c.enabled),
                "priority": c.priority,
                "endpoint_url": c.endpoint_url,
                "preferred_model": c.preferred_model,
                "is_local": bool(c.is_local),
                "keys": [
                    {
                        "id": k.id,
                        "label": k.label,
                        "last4": k.last4,
                        "enabled": bool(k.enabled),
                        "priority": k.priority,
                        "last_error": k.last_error,
                    }
                    for k in keys
                ],
            }
        )
    return out


class ProviderUpsert(BaseModel):
    provider_name: str
    enabled: bool = True
    priority: int = 10
    endpoint_url: str = ""
    preferred_model: str = ""
    is_local: bool = False


@router.put("/ai/providers")
def upsert_ai_provider(payload: ProviderUpsert, db: Session = Depends(get_db)):
    name = payload.provider_name.strip().lower()
    row = db.query(AIProviderConfig).filter(AIProviderConfig.provider_name == name).first()
    if row:
        row.enabled = payload.enabled
        row.priority = payload.priority
        row.endpoint_url = payload.endpoint_url.strip()
        row.preferred_model = payload.preferred_model.strip()
        row.is_local = payload.is_local or name == "ollama"
    else:
        row = AIProviderConfig(
            provider_name=name,
            enabled=payload.enabled,
            priority=payload.priority,
            endpoint_url=payload.endpoint_url.strip(),
            preferred_model=payload.preferred_model.strip(),
            is_local=payload.is_local or name == "ollama",
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "provider_name": row.provider_name, "enabled": bool(row.enabled)}


class KeyCreate(BaseModel):
    provider_name: str
    label: str = "Default Key"
    api_key: str = Field(..., min_length=4)
    priority: int = 10


@router.post("/ai/keys", status_code=status.HTTP_201_CREATED)
def add_api_key(payload: KeyCreate, db: Session = Depends(get_db)):
    name = payload.provider_name.strip().lower()
    provider = db.query(AIProviderConfig).filter(AIProviderConfig.provider_name == name).first()
    if not provider:
        provider = AIProviderConfig(provider_name=name, enabled=True, priority=10, is_local=(name == "ollama"))
        db.add(provider)
        db.flush()

    try:
        encrypted = encrypt_secret(payload.api_key)
    except SecretConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    row = AIApiKey(
        provider_id=provider.id,
        label=payload.label.strip() or "Default Key",
        encrypted_key=encrypted,
        last4=mask_secret(payload.api_key),
        enabled=True,
        priority=payload.priority,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "provider_name": name, "label": row.label, "last4": row.last4, "enabled": True}


@router.delete("/ai/keys/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_api_key(key_id: str, db: Session = Depends(get_db)):
    row = db.query(AIApiKey).filter(AIApiKey.id == key_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="API key not found.")
    db.delete(row)
    db.commit()
    return None


@router.get("/ai/usage")
def get_ai_usage(db: Session = Depends(get_db)):
    rows = db.query(AIUsageLog).order_by(AIUsageLog.created_at.desc()).limit(100).all()
    total_cost = round(sum((r.estimated_cost_usd or 0.0) for r in rows), 6)
    return {
        "total_requests": len(rows),
        "total_estimated_cost_usd": total_cost,
        "local_requests": sum(1 for r in rows if r.execution_location == "local"),
        "cloud_requests": sum(1 for r in rows if r.execution_location == "cloud"),
        "note": "Estimated costs are approximate for cloud APIs. Local inference consumes your hardware and electricity.",
        "logs": [
            {
                "id": r.id,
                "provider": r.provider,
                "model": r.model,
                "task_type": r.task_type,
                "execution_location": r.execution_location,
                "input_tokens": r.input_tokens,
                "output_tokens": r.output_tokens,
                "estimated_cost_usd": r.estimated_cost_usd,
                "cost_is_reported": bool(r.cost_is_reported),
                "success": bool(r.success),
                "error_kind": r.error_kind,
                "created_at": r.created_at,
            }
            for r in rows
        ],
    }
