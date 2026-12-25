# WorldForge — Feature Status

This file tracks what is **actually implemented, tested, and verified** versus what remains planned for future phases. WorldForge does **not** claim full VVD feature parity.

## Phase 1 — Core Application

| Feature | Status | Working Functionality | Known Bugs / Limitations | Tests Performed | Missing Functionality |
|---|---|---|---|---|---|
| Dark-themed application UI | Verified | Original dark obsidian-slate theme with frosted panels, 5 selectable accent colors, custom SVG favicon, dark toggle switches, font scaling (`sm`/`md`/`lg`), and comfortable/wide reading width. | Desktop-first layout; sidebar collapses cleanly via toggle, while split pane targets desktop widths. | `tsc --noEmit && vite build` passed; live Chrome QA verified zero 404/favicon console errors after fix. | Light theme toggle (not required for Phase 1). |
| Responsive sidebar navigation | Verified | Collapsible (`Ctrl+B`) and drag-resizable sidebar with compact density toggle, nested folder tree, inline type filter, live explorer filter, viewport-aware flip-up row context menus, and quick-create button. | Sibling drag-reorder within the same folder not wired yet. | Live Chrome QA verified expand/collapse, menus, and bottom-row menu flip-up fix. | Keyboard arrow navigation through tree items. |
| World dashboard | Verified | Displays world name, genre badge, description, live document/folder/word counts (`8 Documents`, `5 Folders`, `642 Total Words` on seeded **Helios Drift**), quick-create buttons, recently updated documents list, and type breakdown bars. | Word count counts `summary + content.body` (excludes title). | `pytest` stats verified; live Chrome QA verified initial counts & post-cleanup restoration. | Custom dashboard widget pinning. |
| Universe / workspace creation & CRUD | Verified | Create, switch, edit info/accent, and delete worlds with confirmation dialog and cascading deletion of folders/documents. Demo universe **Helios Drift** seeded when DB is empty. | Single-user local mode (no accounts/auth). | `pytest` (`test_world_crud_and_cascade`); live Chrome QA verified world load & settings. | Multi-user auth, world export/import. |
| Document & folder explorer | Verified | Nested folder creation (root & subfolder), inline rename, safe folder deletion (reparents children up one level so no documents are lost), cycle guard on folder moves, document create/duplicate/move/delete, drag-and-drop moves & "Move to folder" menu. | Manual drag-reordering of sibling sort order within the same folder is not wired yet. | `pytest` (`test_folder_nesting_cycle_guard_and_safe_delete`); live Chrome QA verified create, rename, move, safe folder delete, and doc delete. | Bulk multi-select actions, sibling drag-reorder, trash/archive restore. |
| Search | Verified | `Ctrl+K` global search modal hitting `GET /api/worlds/{id}/search` across titles, summaries, body text, document types, and folder names, with type filter chips, title-first ranking, and highlighted context snippets. | Uses SQLite `ILIKE` matching (FTS5 planned for larger universes). | `pytest` + live Chrome QA (`astrolabe` matched 3 docs with snippets). | FTS5 fuzzy/phrase ranking and keyboard result navigation. |
| Multiple workspace tabs | Verified | Open multiple tabs (`+ New Tab`, `Ctrl+T`), switch, close, drag-to-reorder tabs, auto-sync document title changes into tab labels, prune deleted documents automatically, persist per world in `localStorage`. | One `New Tab` reused if already open. | Live Chrome QA verified opening, switching, and full browser-refresh restoration. | Middle-click to close tab, pin tabs. |
| Split-pane workspace | Verified | Side-by-side split view (`Ctrl+\` or toolbar button) with aligned primary/secondary header selector bars, draggable divider, persisted split ratio, and "Open in split pane" context action. | Limited to 2 panes (primary + secondary). | Live Chrome QA verified side-by-side editing, selector switching, and refresh persistence. | 3+ pane tiling, per-pane independent tab bars. |
| Settings & preferences | Verified | Modal with `World Info` (dirty-aware Save + Danger Zone delete), `Appearance` (font scale, reading width, accent override, sidebar density switch), and `Preferences` (Phase 2 Entity Detection preview switch + shortcuts guide). Persisted to SQLite (`app_preferences`). | Entity Detection toggle stores preference only (detection engine ships in Phase 2). | `pytest` + live Chrome QA verified `15px -> 17px -> 15px` live font scaling & `PUT /api/preferences/ui_settings [200]`. | Export/import JSON backup UI. |
| Persistent local storage & save indicator | Verified | FastAPI + SQLAlchemy + SQLite (`PRAGMA foreign_keys=ON`, `WAL`). Debounced auto-save (550ms) + blur save + `Ctrl+S` flush + explicit **Saved / Saving… / Unsaved / Error — Retry** badge per pane and in top bar. | Single-user local DB; no cross-window conflict resolution. | `pytest` + live Chrome QA MutationObserver verified `Unsaved -> Saving… -> Saved` and full hard-refresh persistence. | Version history / undo snapshots across sessions. |

---

## Fixes Applied After Live Chrome QA
1. **Sidebar bottom-row menu clipping (`Sidebar.tsx`):** Added viewport collision detection (`getBoundingClientRect`) so row `...` menus flip upward when near the bottom edge of the viewport.
2. **Missing favicon 404 (`index.html`):** Added inline SVG brand favicon matching WorldForge's cube mark.
3. **Split-pane vertical alignment (`App.tsx`):** Added a matching compact `h-9` selector header on the primary pane when split view is open so both document titles align horizontally.
4. **Settings polish & search highlights (`SettingsModal.tsx`, `SearchModal.tsx`):** Replaced raw white native checkboxes with custom dark accessible toggle switches, tightened accent pill spacing, and highlighted matching search terms inside result snippets.

### Known Minor Non-Blocking Items
- DevTools flags form inputs inside editors/modals without `id`/`name` or explicit `<label for>` attributes (cosmetic accessibility hint for a future polish pass).
- React StrictMode intentionally double-invokes mount effects in Vite dev mode (not present in production build).

---

## Not Yet Implemented (Planned Phases 2–4)

### Phase 2 — World Database
- TipTap rich-text block editor replacing plain textarea
- Dedicated typed card schemas (Character, Location, Faction, Item, Event, Lore, Ecology)
- Custom entity types & subtypes
- Custom properties (`Text`, `Select`, `Number`, `Date`, `Reference`)
- Aliases, portrait/banner images, reusable templates
- Typed references between cards & automatic bidirectional backlinks
- Live entity detection & mention linking

### Phase 3 — World Tools
- Relationship trees
- Interactive world graph (Cytoscape.js)
- Timelines
- Interactive maps with markers and layers (Leaflet)
- Infinite canvas
- Card-backed tables
- Wiki page generator & preview

### Phase 4 — Additional Tools
- Story-writing workspace
- Dialogue / conversation editor
- Dictionary / glossary
- Asset library
- Calendar
- To-do list
- File viewer
