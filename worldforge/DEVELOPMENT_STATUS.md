# WorldForge — Autonomous Story Intelligence Engine (`DEVELOPMENT_STATUS.md`)

**Last updated:** 2026-12-26  
**Repository:** `https://github.com/AtharvaBindal/WorldForge.git`  
**Live Deployment:** `https://worldforge-five.vercel.app` (Vercel Services — `backend` FastAPI + `frontend` Vite)

---

## Current Baseline (Already Built & Deployed — `v0.2.x`)

- **Workspace:** Worlds, nested folders (cycle guard + safe reparent delete), multi-select bulk move, sorting, live search (`Ctrl+K`), tabs, 2-pane split view, ambient focus audio, clock, Liquid Glass UI (60 FPS single-pass blur), Performance Mode, accessibility reading fonts, PWA manifest.
- **Card Studio:** TipTap rich-text editor, modular blocks & embeds, 7 built-in + custom types/subtypes/colors, aliases, tags, inline image upload/crop, `Hide from wiki`, spoiler year gate, custom typed properties (`text`/`choice`/`number`/`date`/`card_link`), templates, live entity mention detection, Links & Backlinks drawer, Version History & Restore, Comments, Archive/Restore.
- **Visual Tools:** Cytoscape.js World Graph (with time slider), Timelines & Calendar (eras, events, cause-effect), Interactive Maps (pins, layers, CSS 3D tilt, Travel-Time Checker), Relationship Trees (with variants), Infinite Canvas (sticky notes + ink strokes), Card-Backed Table, Public Wiki Preview (themes, Player View, Spoiler gate).
- **Utilities & Ops:** Story Studio, Dialogue, Dictionary, To-Do, Plot Threads, Who-Knows-What, Retcon Log, Name Generator, Coat of Arms SVG builder, Brainstorm, Letters/Press, Media Library, Embeds, Diagnostics/Gaps/Daily Question, `.md/.txt/.json` Import Preview, `.zip` Export.

---

## Autonomous Story Intelligence Engine — Phase Tracker

| Phase | Name | Status | Notes |
|---|---|---|---|
| **Phase 1** | Architecture & Foundations | **Completed & Verified** | Exact 7-pass registry, Fernet crypto, AI adapter ABC, job state machine, 11 SQLAlchemy models, Alembic baseline + reversible migration, Pass 7 export contract verified against live APIs (`pytest`: **11/11 passed**). |
| **Phase 2** | ZIP Ingestion & Document Organizer | Pending | Safe extraction, ZIP-bomb guards, PDF/DOCX/TXT/MD/RTF/HTML parsing, classification, reading-order vs chronology manifest. |
| **Phase 3** | Multi-Provider AI Router & Key Vault | Pending | Extensible adapter interface (`ollama`, `openai`, `gemini`, `anthropic`, `openrouter`), encrypted server-side key storage, fallback, rate-limit backoff, usage/cost tracking. |
| **Phase 4** | Local Ollama Connector | Pending | Endpoint config, health/model discovery, local-first/cloud-first/auto modes, optional local companion worker. |
| **Phase 5** | Seven-Pass Chapter Intelligence | Pending | Registry locked to user-approved order: `1. Reading → 2. Extraction → 3. Classification → 4. Entity Resolution → 5. Continuity → 6. Validation → 7. Export`. |
| **Phase 6** | World Intelligence Extraction | Pending | Progressive entity extraction, provenance citations, canonicalization/merge, non-destructive conflict staging. |
| **Phase 7** | Continuity & Canon Engine | Pending | 5-tier classification (`confirmed_contradiction`, `possible_contradiction`, `unresolved_mystery`, `intentional_ambiguity`, `insufficient_information`), review workflow. |
| **Phase 8** | Autonomous Job Queue & Incremental Imports | Pending | DB-backed durable queue, pause/resume/cancel/retry, crash recovery, content-hash incremental re-imports, ZIP Import Dashboard UI. |
| **Phase 9** | Integration, Scale & Hardening | Pending | Large archive tests, multi-provider failover tests, Ollama disconnect tests, auth & user isolation verification. |

---

## Key Architectural Decisions

1. **Extend, Do Not Rewrite:** All extracted entities, relationships, timelines, and lore write directly into existing `documents`, `card_links`, `timelines`, `timeline_events`, `entity_types`, and `world_tool_records` tables so the existing WorldForge UI explores imported universes immediately.
2. **PostgreSQL for Production + SQLite for Local Dev:** Keep SQLAlchemy ORM so local dev/tests stay zero-setup on SQLite while production uses Postgres via `DATABASE_URL` (+ Alembic migrations).
3. **Durable DB-Backed Job Queue (No Redis Required Initially):** Use `import_jobs`, `import_documents`, and `chapter_pass_runs` tables claimed atomically by a standalone Python worker (`python -m app.worker`), supporting pause, resume, retry per pass, cancellation, and crash recovery.
4. **Dual Execution Modes (Local + Cloud):**
   - **Local Mode:** User runs `python -m app.worker --mode local` on their laptop alongside Ollama (`127.0.0.1:11434`). Works even with large ZIPs and zero cloud AI cost.
   - **Cloud Mode:** Hosted worker process (Docker/Railway/Fly/Render) processes jobs from Postgres using encrypted cloud provider keys while the laptop is off.
5. **Two Distinct Ordering Concepts:** Every imported document tracks `reading_order_index` (publication/reader order) separately from `chronology_start_year` / `relative_chronology` (in-universe event order).
6. **Zero Auto-Overwrite of Canon:** Conflicting facts go into `canon_conflicts` / `continuity_issues` for author review. Provenance records distinguish `source_text`, `ai_interpretation`, `inferred`, `uncertain`, `confirmed_canon`, and `user_correction`.
7. **Security:** Fernet/AES-GCM server-side API key encryption (`WORLDFORGE_ENCRYPTION_KEY`); ZIP bomb limits (max compressed size, max uncompressed ratio, path traversal protection); untrusted story content isolated in prompt delimiters against prompt injection; no macros/scripts executed.

---

## Required External Services (For Full Production)

| Service | Purpose | Required For | Current Status |
|---|---|---|---|
| **PostgreSQL** (e.g. Neon / Supabase) | Durable cloud database (replaces ephemeral `/tmp` SQLite on Vercel) | Production persistence & jobs | **Not configured yet** |
| **Object Storage** (e.g. Vercel Blob / S3 / R2) | Large ZIP archive storage (bypasses Vercel's 4.5 MB request body limit) | Cloud ZIP uploads >4 MB | **Not configured yet** |
| **Cloud Worker Host** (Docker / Railway / Fly / Render) | Long-running background job execution (beyond Vercel's 300s function cap) | Unattended cloud imports | **Not configured yet** |
| **Local Ollama** (`127.0.0.1:11434`) | Local inference & model discovery | Local-first / free processing | Optional (user-installed) |
| **AI Provider API Keys** (OpenAI / Gemini / Anthropic / OpenRouter) | Cloud reasoning & continuity passes | Cloud AI fallback | Optional (user-supplied) |
| **Encryption Master Key** (`WORLDFORGE_ENCRYPTION_KEY`) | Encrypt API keys at rest | Cloud key vault | **Not configured yet** |

---

## Phase 1 Completed Modules
- `backend/app/intelligence/pass_registry.py` — Authoritative 7-pass registry (`reading`, `extraction`, `classification`, `entity_resolution`, `continuity`, `validation`, `export`).
- `backend/app/intelligence/crypto.py` — Fernet server-side API key encryption (`WORLDFORGE_ENCRYPTION_KEY`), masking (`last4`), tamper & missing-key rejection.
- `backend/app/intelligence/jobs.py` — Persistent import job state machine (`uploaded` → `completed`/`cancelled`/`paused`/`failed`) + stale worker lease crash recovery.
- `backend/app/intelligence/providers/base.py` — Abstract `AIProviderAdapter`, `ModelCapabilities`, `AIRequest`/`AIResponse`, `AIProviderError`, `RoutingMode`, and prompt-injection delimiter wrapper.
- `backend/app/intelligence/contracts.py` — Pass 7 (`Export`) Pydantic contract validated directly against existing `DocumentCreate`, `CardLinkCreate`, and `TimelineEventCreate` schemas.
- `backend/app/models_intelligence.py` — 11 additive SQLAlchemy tables (`users`, `import_jobs`, `import_documents`, `import_chunks`, `chapter_pass_runs`, `entity_provenance`, `continuity_issues`, `ai_providers`, `ai_api_keys`, `ai_routing_rules`, `ai_usage_logs`).
- `backend/alembic/` — Non-destructive `0001_baseline` marker + reversible `0002_intelligence` migration.
- `backend/tests/test_intelligence_foundations.py` — 6 new foundation & migration tests (total suite: **11/11 passed**).

## WorldForge / Storyverse Bridge Integration Status
- **Repository check:** No separate Chrome extension repository exists inside this workspace (only `worldforge/` and `vercel.json`).
- **Planned shared contract:** Once the separate Bridge extension project is created/located, it must consume WorldForge's **shared backend API** (`/api/worlds/{id}/documents`, `/api/worlds/{id}/links`, `/api/intelligence/*`, `/api/ai/*`) rather than building a second entity database or AI pipeline.

## Known Limitations / Bugs in Current Baseline

- Vercel deployment currently uses ephemeral `/tmp/worldforge.db` (resets on cold start).
- No application-level user authentication or multi-user `user_id` isolation yet (Vercel SSO currently protects `.vercel.app` deployments).
- `worldforge/frontend/dist` bundle emits a Vite chunk-size warning (>500 kB single chunk) — code-splitting can be added later.
- Minor DevTools accessibility hints: some form inputs lack `id`/`name` or `<label for>`.
- Legacy binary `.doc` extraction requires external converter tooling (e.g. LibreOffice/antiword) not present by default on serverless runtimes.
- `psycopg[binary]` is listed as optional comment in `requirements.txt` until a PostgreSQL instance is provisioned for production.
- No separate WorldForge/Storyverse Bridge extension repo exists in this workspace yet.

---

## Deployment Instructions (Current `v0.2.x`)

- Hosted via Vercel Services (`vercel.json` at repo root):
  - `backend`: `worldforge/backend` (`fastapi`, `entrypoint: app.main:app`) on `/api/(.*)`
  - `frontend`: `worldforge/frontend` (`vite`, `dist/`, SPA fallback rewrite) on `/(.*)`
- Local dev:
  - Backend: `cd worldforge/backend && .\.venv\Scripts\uvicorn app.main:app --reload --port 8000`
  - Frontend: `cd worldforge/frontend && npm run dev`
- Backend tests: `cd worldforge/backend && .\.venv\Scripts\pytest -v`
