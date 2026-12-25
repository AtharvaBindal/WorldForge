# WorldForge (Phase 1 — Core Application)

**WorldForge** is an independent, locally run worldbuilding workspace inspired by publicly observable product behavior of VVD. It is built as a standalone reference application using original code, branding, and visual design — separate from Storyverse.

> **Status:** Only **Phase 1 (Core Application)** has been implemented so far. Phases 2–4 (rich typed cards with TipTap/custom properties/backlinks, relationship trees, world graph, timelines, maps, canvas, tables, wiki, story studio, etc.) are intentionally **not** built yet. See [FEATURE_STATUS.md](./FEATURE_STATUS.md) for exact implemented vs. pending details.

---

## Stack

- **Backend:** Python 3.11+ (tested on Python 3.14.3), FastAPI, SQLAlchemy 2, Pydantic v2, SQLite (`WAL` mode + `FOREIGN KEY` constraints).
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Lucide Icons.

---

## Local Setup & Run

### 1. Backend

```powershell
cd worldforge\backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API health check: `http://127.0.0.1:8000/api/health`
- Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`
- On first startup with `SEED_DEMO_DATA=true`, an original fictional demo world (**Helios Drift**) is seeded automatically into `worldforge.db` (5 nested folders, 8 sample documents).

### 2. Frontend

In a second terminal:

```powershell
cd worldforge\frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open **`http://localhost:5173`**.

*(Vite automatically proxies `/api` requests to `http://127.0.0.1:8000`.)*

---

## Database Setup & Reset

- The SQLite schema (`worlds`, `folders`, `documents`, `app_preferences`) is created automatically on FastAPI startup via `Base.metadata.create_all`.
- Foreign keys (`PRAGMA foreign_keys=ON`) and WAL journaling are enforced on every connection.
- To reset cleanly to the demo universe, stop the backend, delete `backend/worldforge.db` (and any `-wal`/`-shm` files), and restart with `SEED_DEMO_DATA=true`.

---

## Testing

```powershell
cd worldforge\backend
.\.venv\Scripts\pytest -v
```

Frontend type-check & production build:

```powershell
cd worldforge\frontend
npm run build
```

---

## Deployment Notes

- **Backend:** Run `uvicorn app.main:app --host 0.0.0.0 --port 8000` behind a reverse proxy (Caddy/Nginx/TLS). Set `WORLDFORGE_ENV=production`, configure `CORS_ORIGINS` to your exact frontend domain, and point `DATABASE_URL` to a persistent volume (or PostgreSQL URL via SQLAlchemy).
- **Frontend:** Build static assets with `npm run build` (setting `VITE_API_BASE_URL=https://api.your-domain.com` at build time) and serve `dist/` from any static host.
- **Auth:** Phase 1 runs as a local single-user workspace with **no authentication** and **no real credentials or private user data**. Do not expose to the public internet without adding authentication first.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + K` | Live backend search |
| `Ctrl + T` | New workspace tab |
| `Ctrl + \` | Toggle split-pane view |
| `Ctrl + B` | Toggle sidebar |
| `Ctrl + S` | Flush all pending saves immediately |
