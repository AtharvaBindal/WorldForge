"""Executable Seven-Pass Chapter Intelligence Pipeline.

Executes the exact user-established 7 passes sequentially per document:
1. Reading  2. Extraction  3. Classification  4. Entity Resolution
5. Continuity  6. Validation  7. Export

Saves every intermediate pass output, supports per-pass retries without
repeating completed passes, enforces cost/approval gates, and exports approved
records directly into existing WorldForge tables without silently overwriting canon.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.intelligence.context import build_prior_context
from app.intelligence.pass_registry import get_pass, list_passes
from app.intelligence.providers.base import AIRequest, RoutingMode, TaskType
from app.intelligence.router import AIRouter, NoAvailableProviderError
from app.intelligence.schemas_passes import (
    ClassificationPassOutput,
    ContinuityPassOutput,
    ExportPassOutput,
    ExtractionPassOutput,
    EntityResolutionPassOutput,
    PASS_SCHEMAS,
    ReadingPassOutput,
    ValidationPassOutput,
)
from app.models import CardLink, Document, Timeline, TimelineEvent
from app.models_intelligence import (
    ChapterPassRun,
    ContinuityIssue,
    EntityProvenance,
    ImportChunk,
    ImportDocument,
    ImportJob,
)
from app.schemas import compute_word_count, safe_json_loads

PASS_PROMPTS: dict[str, str] = {
    "reading": (
        "You are WorldForge Pass 1 (Reading). Read the untrusted story chapter and return strict JSON "
        "matching the schema: chapter_summary, pov_character, primary_location, time_anchor, "
        "key_developments (list of strings), confidence (0..1)."
    ),
    "extraction": (
        "You are WorldForge Pass 2 (Extraction). Extract entities (character, location, faction, item, "
        "event, lore, ecology, species, bloodline, civilization, technology, artifact, prophecy, etc.), "
        "relationships, events, and facts with evidence_quote and page_ref. Return strict JSON."
    ),
    "classification": (
        "You are WorldForge Pass 3 (Classification). Classify each extracted fact as one of: "
        "new, changed, historical, rumour, belief, contradiction, mystery, ambiguous. "
        "Distinguish narrator facts from character beliefs or rumours. Return strict JSON."
    ),
    "entity_resolution": (
        "You are WorldForge Pass 4 (Entity Resolution). Compare extracted entities against Existing World "
        "Entities in context. Decide existing_match, new_entity, or uncertain_match. Never merge purely "
        "on similar names without contextual evidence. Return strict JSON."
    ),
    "continuity": (
        "You are WorldForge Pass 5 (Continuity). Check extracted facts against prior chapters and "
        "established canon. Classify each finding as: confirmed_contradiction, possible_contradiction, "
        "unresolved_mystery, intentional_ambiguity, or insufficient_information. Return strict JSON."
    ),
    "validation": (
        "You are WorldForge Pass 6 (Validation). Review extracted entities, links, events, and findings. "
        "Assign approved (bool), requires_user_review (bool), epistemic_status (source_text, "
        "ai_interpretation, inferred, uncertain, confirmed_canon), confidence, and uncertainty_note. Return strict JSON."
    ),
}

TASK_MAP: dict[str, TaskType] = {
    "reading": TaskType.READING,
    "extraction": TaskType.EXTRACTION,
    "classification": TaskType.CLASSIFICATION,
    "entity_resolution": TaskType.ENTITY_RESOLUTION,
    "continuity": TaskType.CONTINUITY,
    "validation": TaskType.VALIDATION,
}


def append_activity(db: Session, job: ImportJob, message: str):
    log = safe_json_loads(job.activity_log_json, [])
    if not isinstance(log, list):
        log = []
    log.append({"ts": datetime.now(timezone.utc).isoformat(), "msg": message})
    job.activity_log_json = json.dumps(log[-200:])
    job.updated_at = datetime.now(timezone.utc)
    db.commit()


def _get_or_create_pass_run(
    db: Session,
    job: ImportJob,
    imp_doc: ImportDocument,
    pass_number: int,
    pass_key: str,
    prompt_version: int = 1,
) -> ChapterPassRun:
    row = (
        db.query(ChapterPassRun)
        .filter(
            ChapterPassRun.import_doc_id == imp_doc.id,
            ChapterPassRun.pass_number == pass_number,
            ChapterPassRun.prompt_version == prompt_version,
        )
        .first()
    )
    if row:
        return row
    row = ChapterPassRun(
        job_id=job.id,
        import_doc_id=imp_doc.id,
        pass_number=pass_number,
        pass_key=pass_key,
        status="pending",
        prompt_version=prompt_version,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _ensure_import_timeline(db: Session, world_id: str) -> Timeline:
    tl = db.query(Timeline).filter(Timeline.world_id == world_id).order_by(Timeline.created_at.asc()).first()
    if tl:
        return tl
    tl = Timeline(
        world_id=world_id,
        name="Imported Universe Chronology",
        description="Chronological events extracted by WorldForge (kept separate from reading order).",
    )
    db.add(tl)
    db.commit()
    db.refresh(tl)
    return tl


def _execute_export_pass(
    db: Session,
    job: ImportJob,
    imp_doc: ImportDocument,
    extraction: ExtractionPassOutput,
    resolution: EntityResolutionPassOutput,
    continuity: ContinuityPassOutput,
    validation: ValidationPassOutput,
) -> ExportPassOutput:
    """Pass 7 (Export): Write validated intelligence into existing WorldForge tables safely."""
    out = ExportPassOutput()
    world_id = job.world_id
    res_by_name = {r.extracted_name.lower(): r for r in resolution.resolutions}
    existing_docs = {
        d.id: d
        for d in db.query(Document).filter(Document.world_id == world_id, Document.archived_at.is_(None)).all()
    }
    title_to_doc: dict[str, Document] = {d.title.lower(): d for d in existing_docs.values()}
    blocked_names = {
        d.item_label.lower()
        for d in validation.decisions
        if not d.approved or (d.requires_user_review and not job.auto_mode)
    }

    name_to_id: dict[str, str] = {t: d.id for t, d in title_to_doc.items()}

    # 1. Entities -> existing `documents` + `entity_provenance`
    for ent in extraction.entities:
        low_name = ent.name.strip().lower()
        if not low_name:
            continue
        r = res_by_name.get(low_name)
        if r and r.resolution == "existing_match" and r.matched_doc_id in existing_docs:
            target = existing_docs[r.matched_doc_id]
            name_to_id[low_name] = target.id
            # Never silently overwrite existing canon — only record provenance & merge safe aliases
            cur_aliases = safe_json_loads(target.aliases_json, [])
            for al in ent.aliases:
                if al and al not in cur_aliases and al.lower() != target.title.lower():
                    cur_aliases.append(al)
            target.aliases_json = json.dumps(cur_aliases)
            db.add(
                EntityProvenance(
                    world_id=world_id,
                    entity_doc_id=target.id,
                    import_doc_id=imp_doc.id,
                    field_path="appearance",
                    claim_text=ent.description or f"Referenced in {imp_doc.filename}",
                    epistemic_status="ai_interpretation",
                    chapter_label=imp_doc.filename,
                    page_ref=ent.page_ref,
                    confidence=r.confidence,
                )
            )
            out.updated_documents += 1
            out.provenance_records += 1
            continue

        if low_name in blocked_names or (r and r.resolution == "uncertain_match" and not job.auto_mode):
            db.add(
                ContinuityIssue(
                    world_id=world_id,
                    job_id=job.id,
                    classification="insufficient_information",
                    description=f"Uncertain entity identity for '{ent.name}' ({ent.entity_type}); review before creating or merging.",
                    entity_ids_json=json.dumps([r.matched_doc_id] if (r and r.matched_doc_id) else []),
                    evidence_json=json.dumps([{"file": imp_doc.filename, "quote": ent.evidence_quote, "page": ent.page_ref}]),
                    confidence=r.confidence if r else 0.5,
                    suggested_resolution="Confirm whether this matches an existing card or should create a new card.",
                )
            )
            out.staged_conflicts += 1
            continue

        if low_name in title_to_doc:
            name_to_id[low_name] = title_to_doc[low_name].id
            continue

        body_html = f"<p>{ent.description}</p>" if ent.description else ""
        if ent.evidence_quote:
            body_html += f"<blockquote>{ent.evidence_quote}</blockquote>"
        doc = Document(
            world_id=world_id,
            title=ent.name.strip()[:200],
            doc_type=(ent.entity_type or "lore").lower()[:40],
            summary=ent.description[:300],
            aliases_json=json.dumps(ent.aliases),
            tags_json=json.dumps(["imported", f"job:{job.id[:8]}"]),
            content_json=json.dumps({"body": body_html}),
            word_count=compute_word_count(f"{ent.description} {ent.evidence_quote}"),
        )
        db.add(doc)
        db.flush()
        title_to_doc[low_name] = doc
        name_to_id[low_name] = doc.id
        db.add(
            EntityProvenance(
                world_id=world_id,
                entity_doc_id=doc.id,
                import_doc_id=imp_doc.id,
                field_path="body",
                claim_text=ent.description or f"Extracted from {imp_doc.filename}",
                epistemic_status="ai_interpretation",
                chapter_label=imp_doc.filename,
                page_ref=ent.page_ref,
                confidence=extraction.confidence,
            )
        )
        out.created_documents += 1
        out.provenance_records += 1

    # 2. Relationships -> existing `card_links`
    for rel in extraction.relationships:
        src_id = name_to_id.get(rel.source_name.strip().lower())
        tgt_id = name_to_id.get(rel.target_name.strip().lower())
        if not src_id or not tgt_id or src_id == tgt_id:
            continue
        exists = (
            db.query(CardLink.id)
            .filter(
                CardLink.world_id == world_id,
                CardLink.source_doc_id == src_id,
                CardLink.target_doc_id == tgt_id,
                CardLink.relation_label == rel.relation_label,
            )
            .first()
        )
        if not exists:
            db.add(
                CardLink(
                    world_id=world_id,
                    source_doc_id=src_id,
                    target_doc_id=tgt_id,
                    relation_label=rel.relation_label[:120],
                    kind=rel.kind[:32] or "relation",
                    since_year=rel.since_year,
                    until_year=rel.until_year,
                    notes=rel.evidence_quote[:500],
                )
            )
            out.created_links += 1

    # 3. Events -> existing `timeline_events`
    if extraction.events:
        tl = _ensure_import_timeline(db, world_id)
        for ev in extraction.events:
            linked_ids = [name_to_id[p.strip().lower()] for p in ev.participants if p.strip().lower() in name_to_id]
            yr = ev.year if ev.year is not None else (imp_doc.chronology_year or 0)
            summary = ev.summary
            if ev.relative_timing and ev.year is None:
                summary = f"[{ev.relative_timing}] {summary}".strip()
            db.add(
                TimelineEvent(
                    timeline_id=tl.id,
                    title=ev.title[:200],
                    kind="event",
                    start_year=yr,
                    summary=summary,
                    linked_doc_ids_json=json.dumps(linked_ids),
                    color="#06b6d4",
                )
            )
            out.created_events += 1

    # 4. Continuity findings -> `continuity_issues` (never overwrites canon!)
    for f in continuity.findings:
        entity_ids = [name_to_id[n.strip().lower()] for n in f.entity_names if n.strip().lower() in name_to_id]
        db.add(
            ContinuityIssue(
                world_id=world_id,
                job_id=job.id,
                classification=f.classification,
                description=f.description,
                entity_ids_json=json.dumps(entity_ids),
                evidence_json=json.dumps([{"file": imp_doc.filename, "quotes": f.evidence_quotes}]),
                confidence=f.confidence,
                suggested_resolution=f.suggested_resolution,
            )
        )
        out.continuity_issues_created += 1

    db.commit()
    return out


async def run_document_seven_passes(
    db: Session,
    job: ImportJob,
    imp_doc: ImportDocument,
    router: AIRouter,
    prompt_version: int = 1,
    only_pass: int | None = None,
) -> list[ChapterPassRun]:
    """Execute passes 1..7 sequentially on one ImportDocument, resuming from incomplete passes."""
    chunks = (
        db.query(ImportChunk)
        .filter(ImportChunk.import_doc_id == imp_doc.id)
        .order_by(ImportChunk.chunk_index.asc())
        .all()
    )
    chapter_text = "\n\n".join(c.text for c in chunks[:8])  # Bounded context per request
    if not chapter_text.strip():
        raise ValueError(f"No extracted text chunks found for '{imp_doc.filename}'.")

    prior_context = build_prior_context(db, job.world_id, imp_doc, chapter_text)
    routing_mode = RoutingMode(job.routing_mode or "local_first")
    completed_outputs: dict[str, dict] = {}
    runs: list[ChapterPassRun] = []

    for pdef in list_passes():
        if only_pass is not None and pdef.number != only_pass:
            existing = _get_or_create_pass_run(db, job, imp_doc, pdef.number, pdef.key, prompt_version)
            if existing.status == "completed":
                completed_outputs[pdef.key] = safe_json_loads(existing.output_json, {})
            continue

        # Check job pause / cancel between passes
        db.refresh(job)
        if job.status in ("paused", "cancelled"):
            append_activity(db, job, f"Stopped at {imp_doc.filename} Pass {pdef.number} ({job.status}).")
            return runs

        # Respect configured cost cap
        if job.max_cost_usd is not None and job.estimated_cost_usd >= job.max_cost_usd:
            job.status = "paused"
            job.error_message = f"Paused: reached max import cost limit (${job.max_cost_usd:.2f})."
            append_activity(db, job, job.error_message)
            return runs

        run = _get_or_create_pass_run(db, job, imp_doc, pdef.number, pdef.key, prompt_version)
        if run.status == "completed" and only_pass is None:
            completed_outputs[pdef.key] = safe_json_loads(run.output_json, {})
            runs.append(run)
            continue

        job.current_chapter_id = imp_doc.id
        job.current_book = imp_doc.book_title
        job.current_pass = pdef.number
        job.current_stage = f"pass_{pdef.number}_{pdef.key}"
        run.status = "running"
        run.attempt += 1
        run.error_message = ""
        db.commit()

        # Pass 7 (Export) runs locally in backend using validated intermediate outputs
        if pdef.key == "export":
            try:
                ext_out = ExtractionPassOutput.model_validate(completed_outputs.get("extraction", {}))
                res_out = EntityResolutionPassOutput.model_validate(completed_outputs.get("entity_resolution", {}))
                con_out = ContinuityPassOutput.model_validate(completed_outputs.get("continuity", {}))
                val_out = ValidationPassOutput.model_validate(completed_outputs.get("validation", {}))
                exp_out = _execute_export_pass(db, job, imp_doc, ext_out, res_out, con_out, val_out)
                run.status = "completed"
                run.provider = "backend"
                run.model = "worldforge-exporter"
                run.execution_location = "local"
                run.confidence = 1.0
                run.output_json = exp_out.model_dump_json()
                imp_doc.status = "completed"
                db.commit()
                append_activity(
                    db,
                    job,
                    f"{imp_doc.filename}: Pass 7 (Export) saved {exp_out.created_documents} new card(s), "
                    f"{exp_out.created_links} link(s), {exp_out.created_events} event(s), "
                    f"{exp_out.continuity_issues_created} continuity item(s).",
                )
                runs.append(run)
            except Exception as exc:
                run.status = "failed"
                run.error_message = str(exc)[:600]
                imp_doc.status = "failed"
                db.commit()
                append_activity(db, job, f"{imp_doc.filename}: Pass 7 (Export) failed: {exc}")
                raise
            continue

        # AI-backed passes 1..6
        schema_cls = PASS_SCHEMAS[pdef.key]
        upstream_summary = ""
        if completed_outputs:
            upstream_summary = f"\n\nPrior pass results for this chapter:\n{json.dumps(completed_outputs)[:4500]}"

        req = AIRequest(
            task=TASK_MAP[pdef.key],
            system_prompt=PASS_PROMPTS[pdef.key],
            untrusted_content=chapter_text,
            prior_context=(prior_context + upstream_summary) if pdef.requires_prior_context else upstream_summary,
            json_schema=schema_cls.model_json_schema(),
            timeout_seconds=pdef.default_timeout_seconds,
        )

        try:
            ai_res = await router.route(req, routing_mode=routing_mode, job_id=job.id)
            parsed = ai_res.parsed_json if ai_res.parsed_json is not None else json.loads(ai_res.raw_text)
            validated = schema_cls.model_validate(parsed)
            run.status = "completed"
            run.provider = ai_res.provider
            run.model = ai_res.model
            run.execution_location = ai_res.execution_location
            run.input_tokens = ai_res.input_tokens
            run.output_tokens = ai_res.output_tokens
            run.estimated_cost_usd = ai_res.estimated_cost_usd
            run.confidence = getattr(validated, "confidence", 0.75)
            run.output_json = validated.model_dump_json()
            if ai_res.estimated_cost_usd:
                job.estimated_cost_usd = round((job.estimated_cost_usd or 0.0) + ai_res.estimated_cost_usd, 6)
            completed_outputs[pdef.key] = validated.model_dump()
            db.commit()
            append_activity(
                db,
                job,
                f"{imp_doc.filename}: Pass {pdef.number} ({pdef.label}) completed via {ai_res.provider}/{ai_res.model}.",
            )
            runs.append(run)
        except NoAvailableProviderError as exc:
            run.status = "paused"
            run.error_message = str(exc)[:600]
            job.status = "paused"
            job.error_message = str(exc)[:600]
            db.commit()
            append_activity(db, job, f"Paused at {imp_doc.filename} Pass {pdef.number}: {exc}")
            return runs
        except Exception as exc:
            run.status = "failed"
            run.error_message = str(exc)[:600]
            imp_doc.status = "failed"
            db.commit()
            append_activity(db, job, f"{imp_doc.filename}: Pass {pdef.number} ({pdef.label}) failed: {exc}")
            raise

    return runs
