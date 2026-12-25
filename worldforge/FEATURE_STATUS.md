# WorldForge — Complete Feature Status (`v0.2.0`)

Honest status against the full requested checklist. WorldForge runs as a single-user app on Vercel Services (`frontend` Vite + `backend` FastAPI + SQLite). **No fake/dead buttons are included** — items requiring external paid cloud services, multiplayer sockets, or binary office parsers are clearly marked as **Not Built Yet**.

Legend:
- **✅ Working** — implemented with real database persistence & tested
- **🟡 Partial** — core workflow works; advanced sub-feature listed as missing
- **❌ Not Built** — intentionally not faked in `v0.2.0`

---

## Workspace
| Feature | Status | Details / Missing |
|---|---|---|
| World home dashboard (stats, recent, background, graph link) | ✅ Working | Live docs/folders/words/links stats, recent docs, tools launcher, ambient gradient background. |
| Tabs, split screen, keyboard shortcuts | ✅ Working | Reorderable tabs, aligned 2-pane split view, `Ctrl+K/T/B/\/S`. |
| Install as app (PWA manifest) | ✅ Working | `manifest.webmanifest` included with theme & icon. |
| Clock & ambient radio | ✅ Working | Live clock + pure Web Audio gentle brown-noise ambient toggle (no copyrighted audio). |
| Folders, drag & drop, sorting, search & filters | ✅ Working | Nested folders, safe delete reparenting, cycle guard, sort (`Manual/A–Z/Recent/Words`), type filter, `Ctrl+K` live search. |
| Multi-select | ✅ Working | Sidebar checkboxes with bulk Move to Folder / Root. |
| **Add:** Command bar (`Ctrl+K`) | ✅ Working | Live search across titles, summaries, aliases, tags, properties, body & folders. |
| **Add:** Visible save status | ✅ Working | Explicit `Unsaved → Saving… → Saved / Error — Retry` badge. |
| **Add:** Offline mode indicator | 🟡 Partial | Detects offline/online status cleanly (`navigator.onLine`); full IndexedDB offline sync queue not built yet. |
| **Add:** Mobile quick capture | 🟡 Partial | Responsive collapsible sidebar & mobile layout; dedicated floating quick-capture sheet not built yet. |

## Cards & Types
| Feature | Status | Details / Missing |
|---|---|---|
| Name, aliases, images with cropping, hide from wiki | ✅ Working | Inline image upload + zoom/pan crop sliders + `Hide from wiki` toggle. |
| Text, choice, number, date, card-link properties | ✅ Working | Full CRUD custom properties per card; `Card Link` opens target card. |
| TipTap rich-text body + extra sections + embedded tool blocks | ✅ Working | Real TipTap editor (bold/italic/strike/code/headings/lists/quotes/hr/undo/redo) + extra sections & Map/Timeline/Tree/Canvas embed launchers. |
| Templates | ✅ Working | 4 built-in starter templates + "Save Current Card as Template" + apply. |
| Guided templates & community templates | 🟡 Partial | Question-based Brainstorming creates cards; shared community template marketplace not built yet. |
| 7 built-in types + custom types, subtypes & colors | ✅ Working | `Settings → Types & Colors`: add/edit/delete custom types, subtypes & hex colors. |
| Mentions, entity detection & backlinks panel | ✅ Working | Live mention detection bar + Links & Backlinks drawer (outgoing, incoming, prose mentions, timeline & map refs). |
| **Add:** Tags | ✅ Working | Tag chips per card, indexed by search. |
| **Add:** Duplicate & contradiction warnings | ✅ Working | Real backend diagnostics detect duplicate titles/aliases and post-death relationship contradictions. |
| **Add:** Optional genre presets | 🟡 Partial | Genre selector chips when creating worlds; genre-specific full starter kits not built yet. |

## Visual Tools
| Feature | Status | Details / Missing |
|---|---|---|
| Maps (upload image / procedural grid, pins, layers, 3D tilt, year filter, travel checker) | ✅ Working | Full SQLite persistence, layer toggles, CSS 3D tilt, linked card pins, travel-time calculator. Terrain brush painting **❌ Not Built**. |
| Infinite canvas (notes, live card tiles, freehand ink) | ✅ Working | Drag sticky notes, double-click card tiles, freehand SVG ink draw & save. Shared live cursors **❌ Not Built** (needs WebSockets). |
| Timelines, eras, custom calendar & calendar view | ✅ Working | Eras, events, cause-and-effect links, custom calendar months, Chronology + Calendar Grid views. |
| Family & organization trees with variants | ✅ Working | Node/edge graph editor, card links, and `Fork Variant` support. |
| World graph (Cytoscape.js) with filters, clusters, pin & time slider | ✅ Working | Interactive Force/Circle/Concentric/Grid graph, type filters, orphan filter, pin nodes, **World Time Slider**. |
| **Add:** Relationships changing over time | ✅ Working | `since_year` / `until_year` on card links, filtered by the World Graph time slider. |
| **Add:** Cause-and-effect chains | ✅ Working | `Caused by` event linkage on Timelines. |
| **Add:** Travel-time checker | ✅ Working | Distance & days estimate across Foot / Solar Ferry / High-Speed Rail modes. |

## Writing & Utilities
| Feature | Status | Details / Missing |
|---|---|---|
| Story workspace | ✅ Working | Chapter/scene drafts persisted in SQLite (`Utilities → Story Studio`). |
| Notes | ✅ Working | `Note` document type in main workspace. |
| Dialogue writer | ✅ Working | Speaker-linked dialogue records (`Utilities → Dialogue`). |
| Dictionary for invented languages | ✅ Working | Word, pronunciation, POS, meaning (`Utilities → Dictionary`). |
| Card-backed tables | ✅ Working | Inline-editable spreadsheet grid synced straight back to real Cards (`Tools → Card Table`). |
| To-do lists | ✅ Working | Checkable prioritized tasks (`Utilities → To-Do`). |
| Question-based brainstorming | ✅ Working | Prompts that turn answers into Lore cards on Enter (`Utilities → Brainstorm`). |
| Coat-of-arms designer | ✅ Working | Live SVG heraldry builder saved to Media Library (`Utilities → Coat of Arms`). |
| Embeds / media links | ✅ Working | Store YouTube/Spotify/Apple Music/3D/web links (`Utilities → Embeds / Links`). |
| **Add:** Plot-thread tracker, Who-knows-what tracker, Retcon log | ✅ Working | Full SQLite CRUD in `Utilities Hub`. |
| **Add:** Name generator | ✅ Working | Procedural person/place generator with 1-click `+ Create Card`. |
| **Add:** In-world letters / newspapers | ✅ Working | Parchment serif styled documents (`Utilities → Letters / Press`). |
| Spreadsheets (formulas), Voice memos, File viewer, Tabletop RPG sheets, Magic rule builder | ❌ Not Built | Planned for future release (no stubs added). |

## Publishing, Teamwork & Data
| Feature | Status | Details / Missing |
|---|---|---|
| Public wiki preview (themes, device previews, player view, spoiler gate) | ✅ Working | Midnight/Parchment/Verdant themes, Desktop/Tablet/Phone switcher, `Hide from wiki` Player View, Spoiler Year gate. Custom DNS domain **❌ Not Built**. |
| Comments | ✅ Working | Per-document comment threads with Resolve/Reopen/Delete. |
| Version history | ✅ Working | Save snapshots, browse word counts, 1-click Restore (with automatic safety backup). |
| Archive for restoring deleted items | ✅ Working | Soft delete → Archive with Restore and Delete Forever. |
| Export as ZIP (text + JSON backup) | ✅ Working | Real downloadable `.zip` (`world.json` + Markdown YAML frontmatter files). |
| Imports (`.md`/Obsidian, `.txt`, `.json`) with **Import Preview** | ✅ Working | Live duplicate preview before committing. Binary `.docx`/Scrivener/World Anvil API parsers **❌ Not Built**. |
| Media library | 🟡 Partial | URL/heraldry asset library works; stock art gallery & browser clipper **❌ Not Built**. |
| Creator community, monetization, invites/RBAC roles, reader theories, co-writer suggestions | ❌ Not Built | Requires multi-user cloud auth + payment infrastructure (protected via Vercel SSO today). |

## Settings & Growth
| Feature | Status | Details / Missing |
|---|---|---|
| World details, themes, accents, interface size | ✅ Working | Persisted to SQLite (`app_preferences`). |
| Accessibility reading fonts & performance mode | ✅ Working | Standard / Wide Readable / Monospace modes + Performance Mode toggle (disables blurs). |
| Guided starter paths & shortcuts help | ✅ Working | Inside Diagnostics & Settings → Preferences. |
| **Add:** Daily world question & "Gaps in your world" dashboard | ✅ Working | Live backend diagnostics (`Tools → Gaps & Daily Question`). |
| Tool marketplace, developer workshop, paid plans, automatic scheduled cloud backups | ❌ Not Built | Out of scope for single-user Vercel beta (manual `.zip` export available anytime). |
