"""Standalone durable background worker for WorldForge Story Intelligence.

Run locally with Ollama (zero cloud bill):
    python -m app.worker --mode local

Or run on a hosted container against PostgreSQL:
    python -m app.worker --mode cloud
"""

from __future__ import annotations

import argparse
import asyncio
import os
import socket
import uuid
from datetime import datetime, timezone

from app.config import WORKER_LEASE_SECONDS
from app.database import Base, SessionLocal, engine, ensure_schema_migrations
import app.models_intelligence  # noqa: F401
from app.intelligence.jobs import JobStatus, is_stale_lock
from app.intelligence.pipeline import append_activity, run_document_seven_passes
from app.intelligence.router import AIRouter
from app.models_intelligence import ImportDocument, ImportJob


def recover_expired_jobs(db) -> int:
    """Re-queue any `processing` jobs whose worker lease expired (crash recovery)."""
    recovered = 0
    jobs = db.query(ImportJob).filter(ImportJob.status == JobStatus.PROCESSING.value).all()
    for job in jobs:
        if is_stale_lock(job.locked_at, lease_seconds=WORKER_LEASE_SECONDS):
            job.status = JobStatus.QUEUED.value
            job.worker_id = None
            job.locked_at = None
            job.retry_count += 1
            append_activity(db, job, "Recovered stale worker lease; re-queued job.")
            recovered += 1
    return recovered


def claim_next_job(db, worker_id: str) -> ImportJob | None:
    job = (
        db.query(ImportJob)
        .filter(ImportJob.status == JobStatus.QUEUED.value)
        .order_by(ImportJob.created_at.asc())
        .first()
    )
    if not job:
        return None
    job.status = JobStatus.PROCESSING.value
    job.worker_id = worker_id
    job.locked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(job)
    return job


async def process_job(db, job: ImportJob) -> None:
    docs = (
        db.query(ImportDocument)
        .filter(ImportDocument.job_id == job.id, ImportDocument.is_duplicate_of.is_(None))
        .order_by(
            ImportDocument.reading_order_index.is_(None).asc(),
            ImportDocument.reading_order_index.asc(),
            ImportDocument.filename.asc(),
        )
        .all()
    )
    job.total_chapters = len(docs)
    db.commit()

    router = AIRouter(db)
    for imp_doc in docs:
        db.refresh(job)
        if job.status in (JobStatus.PAUSED.value, JobStatus.CANCELLED.value):
            break
        if imp_doc.status == "completed":
            continue

        job.locked_at = datetime.now(timezone.utc)
        db.commit()
        try:
            await run_document_seven_passes(db, job, imp_doc, router)
            db.refresh(job)
            if job.status == JobStatus.PAUSED.value:
                break
            if imp_doc.status == "completed":
                job.completed_chapters = (
                    db.query(ImportDocument)
                    .filter(ImportDocument.job_id == job.id, ImportDocument.status == "completed")
                    .count()
                )
            db.commit()
        except Exception as exc:
            job.failed_chapters += 1
            job.error_message = str(exc)[:600]
            db.commit()

    db.refresh(job)
    if job.status == JobStatus.PROCESSING.value:
        if job.failed_chapters > 0 and job.completed_chapters == 0:
            job.status = JobStatus.FAILED.value
        else:
            job.status = JobStatus.COMPLETED.value
            job.current_stage = "completed"
        append_activity(db, job, f"Job finished with status '{job.status}'.")
    job.worker_id = None
    job.locked_at = None
    db.commit()


async def worker_loop(mode: str, poll_interval: float = 3.0, once: bool = False):
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations()
    worker_id = f"{mode}-{socket.gethostname()}-{uuid.uuid4().hex[:6]}"
    print(f"[WorldForge Worker] Started {worker_id} (mode={mode})")
    while True:
        db = SessionLocal()
        try:
            recover_expired_jobs(db)
            job = claim_next_job(db, worker_id)
            if job:
                print(f"[WorldForge Worker] Processing job {job.id} ({job.archive_filename})")
                await process_job(db, job)
            elif once:
                return
        finally:
            db.close()
        if once:
            return
        await asyncio.sleep(poll_interval)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WorldForge background intelligence worker")
    parser.add_argument("--mode", default=os.getenv("WORKER_MODE", "local"), choices=["local", "cloud"])
    parser.add_argument("--poll", type=float, default=3.0)
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()
    asyncio.run(worker_loop(args.mode, args.poll, args.once))
