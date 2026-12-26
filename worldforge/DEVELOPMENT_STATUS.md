# WorldForge — Autonomous Story Intelligence Engine (`DEVELOPMENT_STATUS.md`)

**Last updated:** 2026-12-26  
**Repository:** `https://github.com/AtharvaBindal/WorldForge.git`  
**Live Deployment:** `https://worldforge-five.vercel.app` (Vercel Services — `backend` FastAPI + `frontend` Vite)

---

## Current Baseline (`v0.2.x` + Story Intelligence Engine)

- **Workspace:** Worlds, nested folders (cycle guard + safe reparent delete), multi-select bulk move, sorting, live search (`Ctrl+K`), tabs, 2-pane split view, ambient focus audio, clock, Liquid Glass UI (60 FPS single-pass blur), Performance Mode, accessibility reading fonts, PWA manifest.
- **Card Studio:** TipTap rich-text editor, modular blocks & embeds, 7 built-in + custom types/subtypes/colors, aliases, tags, inline image upload/crop, `Hide from wiki`, spoiler year gate, custom typed properties (`text`/`choice`/`number`/`date`/`card_link`), templates, live entity mention detection, Links & Backlinks drawer, Version History & Restore, Comments, Archive/Restore.
- **Visual Tools:** Cytoscape.js World Graph (with time slider), Timelines & Calendar (eras, events, cause-effect), Interactive Maps (pins, layers, CSS 3D tilt, Travel-Time Checker), Relationship Trees (with variants), Infinite Canvas (sticky notes + ink strokes), Card-Backed Table, Public Wiki Preview (themes, Player View, Spoiler gate).
- **Utilities & Ops:** Story Studio, Dialogue, Dictionary, To-Do, Plot Threads, Who-Knows-What, Retcon Log, Name Generator, Coat of Arms SVG builder, Brainstorm, Letters/Press, Media Library, Embeds, Diagnostics/Gaps/Daily Question, `.md/.txt/.json` Import Preview, `.zip` Export.

---

## Autonomous Story Intelligence Engine — Phase Tracker

| Phase | Name | Status | Notes |
|---|---|---|---|
| **Phase 1** | Architecture & Foundations | **Completed & Verified** | Exact 7-pass registry, Fernet crypto, AI adapter ABC, job state machine, 11 SQLAlchemy models, Alembic baseline + reversible migration, Pass 7 export contract verified. |
| **Phase 2** | ZIP Ingestion & Document Organizer | **Completed & Verified** | Safe extraction (`zip_security.py`: 150 MB archive / 25 MB file / 400 MB total / 2500 files / 120:1 ratio / path-traversal / symlink block), parsers (`PDF` via optional `fitz`→`pypdf`, `DOCX`, `TXT`, `MD`, `RTF`, `HTML` script-stripped, `.doc` graceful warning), classification, reading-order vs chronology separation, page-provenance chunking. |
| **Phase 3** | Multi-Provider AI Router & Key Vault | **Completed & Verified** | Adapters for `ollama`, `openai`/`openrouter`/compatible, `gemini`, `anthropic`; Fernet encrypted server-side key vault; `local_first`/`cloud_first`/`cheapest`/`best_quality`/`automatic` routing; rate-limit cooldown + bounded fallback; `AIUsageLog` accounting. |
| **Phase 4** | Local Ollama Connector | **Completed & Verified** | Live `/api/ai/ollama/status` health + model discovery, endpoint config in `Settings -> AI & Ollama`, optional companion worker (`python -m app.worker --mode local`). Verified graceful offline behavior. |
| **Phase 5** | Seven-Pass Chapter Intelligence | **Completed & Verified** | Exact locked order: `1. Reading → 2. Extraction → 3. Classification → 4. Entity Resolution → 5. Continuity → 6. Validation → 7. Export`. Sequential execution, per-pass Pydantic v2 schema validation, intermediate persistence in `chapter_pass_runs`, retry without repeating completed passes, cost-cap pause. |
| **Phase 6** | World Intelligence Extraction | **Completed & Verified** | Pass 7 exports into existing `documents`, `card_links`, `timeline_events`, `entity_provenance`, and `continuity_issues` — verified visible via existing `/api/worlds/{id}/graph` and UI endpoints. Never silently overwrites existing canon. |
| **Phase 7** | Continuity & Canon Engine | **Completed & Verified** | 5-tier classification (`confirmed_contradiction`, `possible_contradiction`, `unresolved_mystery`, `intentional_ambiguity`, `insufficient_information`) + `ContinuityReviewView.tsx` (`Accept` / `Intentional` / `Dismiss`). |
| **Phase 8** | Autonomous Job Queue, Incremental Imports & UI | **Completed & Verified** | DB-backed durable job queue + `worker.py` (crash-recovery stale-lock sweep, atomic claim), SHA-256 duplicate skipping (in-archive + cross-import), Bridge shared API (`/bridge-import`), `StoryImportView.tsx`, `UniverseAskView.tsx`, `AISettingsPanel.tsx`. |
| **Phase 9** | Cloud Hardening, Auth & Large-Scale Ops | **Pending (requires external infra)** | Needs managed PostgreSQL (`DATABASE_URL`), object storage for >4.5 MB ZIPs, hosted cloud worker container, and app-level user auth/isolation before multi-user public launch. |

---

## Key Architectural Decisions

1. **Extend, Do Not Rewrite:** All extracted entities, relationships, timelines, and lore write directly into existing `documents`, `card_links`, `timelines`, `timeline_events`, `entity_types`, and `world_tool_records` tables so the existing WorldForge UI explores imported universes immediately.
2. **PostgreSQL for Production + SQLite for Local Dev:** SQLAlchemy ORM + Alembic (`0001_baseline_existing.py`, `0002_add_intelligence_tables.py`).
3. **Durable DB-Backed Job Queue:** `import_jobs`, `import_documents`, and `chapter_pass_runs` claimed by standalone Python worker (`python -m app.worker --mode local|cloud`).
4. **Two Distinct Ordering Concepts:** `reading_order_index` (publication/reader order) kept strictly separate from `chronology_hint` / `chronology_year` (in-universe event order).
5. **Zero Auto-Overwrite of Canon:** Conflicting facts and uncertain entity merges are staged in `continuity_issues` for author review; `entity_provenance` tracks claim source and epistemic status.
6. **Zero Fake AI / Honest Offline Behavior:** When no AI provider is reachable, `ask` returns exact retrieved database citations with `used_ai: false` and never fabricates lore.
7. **Serverless Bundle Hygiene:** `pypdf>=5.0.0` (pure Python) is in `requirements.txt`; heavy `pymupdf` and `psycopg[binary]` are optional commented extras.
8. **Security:** Fernet server-side key encryption (`WORLDFORGE_ENCRYPTION_KEY`); refuses plaintext fallback if key missing; prompt-injection delimiter wrapping (`<UNTRUSTED_STORY_DOCUMENT>`); ZIP-bomb & path-traversal guards.

---

## Test Verification

- **Backend pytest suite (`worldforge/backend/.venv/Scripts/pytest.exe -v`):** **23 passed, 0 failed** (12.10s)
  - `tests/test_api.py`: 5/5 passed (worlds, folders, docs, search, phase 2/3 APIs)
  - `tests/test_intelligence_foundations.py`: 6/6 passed (7-pass registry order, job state machine, Fernet crypto, prompt-injection wrapper, Alembic reversible migration, Pass 7 contract)
  - `tests/test_intelligence_engine.py`: 12/12 passed (ZIP security/bombs/path traversal/corrupted archives, TXT/MD/HTML/RTF/DOCX/PDF/.doc parsers, reading-order vs chronology separation, AI router fallback & usage logging, Ollama offline status, full 7-pass pipeline export into existing WorldForge tables + graph/continuity/provenance/Q&A, ZIP upload + in-archive & Bridge dedupe + controls + crash recovery, encrypted API key vault)
- **Frontend build (`npm run build` in `worldforge/frontend`):** **Succeeded in 2.89s** (`tsc --noEmit && vite build`, 0 errors)

---

## Required External Services (For Full Production)

| Service | Purpose | Current Status |
|---|---|---|
| **PostgreSQL** (`DATABASE_URL`, e.g. Neon / Supabase) | Durable cloud DB (replaces ephemeral `/tmp` SQLite on Vercel) | Not configured yet |
| **Object Storage** (Vercel Blob / S3 / R2) | Cloud ZIP uploads >4.5 MB (Vercel request body limit) | Not configured yet |
| **Cloud Worker Host** (Docker / Railway / Fly / Render) | Long-running background job execution (beyond 300s function cap) | Not configured yet |
| **Encryption Master Key** (`WORLDFORGE_ENCRYPTION_KEY`) | Fernet key encryption at rest for cloud key vault | Set locally/tests; configure in Vercel Env Vars for cloud vault |
| **Local Ollama** (`127.0.0.1:11434`) | Optional local AI inference | Optional (user-installed) |
| **Cloud AI Keys** (OpenAI / Gemini / Anthropic / OpenRouter) | Optional cloud reasoning & fallback | Optional (user-supplied) |

---

## Shared WorldForge / Storyverse Bridge Integration

- **Repository check:** No separate Chrome extension repository exists inside this workspace (`worldforge/` + `vercel.json` only).
- **Shared Import API Ready:** `POST /api/intelligence/worlds/{world_id}/bridge-import` ingests single chapters/selections directly into the same `import_jobs` / `import_documents` tables, deduplicates via SHA-256, and executes the same 7-pass pipeline.
