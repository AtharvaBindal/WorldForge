"""Persistent Import Job State Machine & Crash-Recovery Helpers."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from enum import Enum


class JobStatus(str, Enum):
    UPLOADED = "uploaded"
    EXTRACTING = "extracting"
    ORGANIZING = "organizing"
    AWAITING_CONFIRMATION = "awaiting_confirmation"
    QUEUED = "queued"
    PROCESSING = "processing"
    PAUSED = "paused"
    FAILED = "failed"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


ALLOWED_TRANSITIONS: dict[JobStatus, set[JobStatus]] = {
    JobStatus.UPLOADED: {JobStatus.EXTRACTING, JobStatus.FAILED, JobStatus.CANCELLED},
    JobStatus.EXTRACTING: {JobStatus.ORGANIZING, JobStatus.PAUSED, JobStatus.FAILED, JobStatus.CANCELLED},
    JobStatus.ORGANIZING: {
        JobStatus.AWAITING_CONFIRMATION,
        JobStatus.QUEUED,
        JobStatus.PAUSED,
        JobStatus.FAILED,
        JobStatus.CANCELLED,
    },
    JobStatus.AWAITING_CONFIRMATION: {JobStatus.QUEUED, JobStatus.CANCELLED},
    JobStatus.QUEUED: {JobStatus.PROCESSING, JobStatus.PAUSED, JobStatus.CANCELLED},
    JobStatus.PROCESSING: {
        JobStatus.COMPLETED,
        JobStatus.PAUSED,
        JobStatus.FAILED,
        JobStatus.CANCELLED,
        JobStatus.QUEUED,  # re-enqueue on crash recovery or provider cooldown
    },
    JobStatus.PAUSED: {JobStatus.QUEUED, JobStatus.PROCESSING, JobStatus.CANCELLED},
    JobStatus.FAILED: {JobStatus.QUEUED, JobStatus.CANCELLED},  # manual retry
    JobStatus.COMPLETED: {JobStatus.QUEUED},  # incremental reprocessing
    JobStatus.CANCELLED: set(),
}

TERMINAL_STATUSES: set[JobStatus] = {JobStatus.COMPLETED, JobStatus.CANCELLED}


class InvalidJobTransitionError(ValueError):
    """Raised when an import job attempts an illegal lifecycle transition."""


def can_transition(current: str | JobStatus, target: str | JobStatus) -> bool:
    cur = JobStatus(current)
    nxt = JobStatus(target)
    return nxt in ALLOWED_TRANSITIONS[cur]


def assert_transition(current: str | JobStatus, target: str | JobStatus) -> JobStatus:
    cur = JobStatus(current)
    nxt = JobStatus(target)
    if nxt not in ALLOWED_TRANSITIONS[cur]:
        raise InvalidJobTransitionError(
            f"Invalid import job transition: '{cur.value}' -> '{nxt.value}'."
        )
    return nxt


def is_stale_lock(locked_at: datetime | None, lease_seconds: int = 300, now: datetime | None = None) -> bool:
    """Return True if a worker lease expired without heartbeat (crash recovery candidate)."""
    if locked_at is None:
        return True
    ref = now or datetime.now(timezone.utc)
    if locked_at.tzinfo is None:
        locked_at = locked_at.replace(tzinfo=timezone.utc)
    return (ref - locked_at) > timedelta(seconds=lease_seconds)
