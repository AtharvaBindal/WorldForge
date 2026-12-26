import React from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  Clock,
  FileArchive,
  FilePlus2,
  FolderPlus,
  GitBranch,
  MapPin,
  MessageSquareText,
  Network,
  Pencil,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Table2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  DOC_TYPE_META,
  getTypeMeta,
  type DocType,
  type Folder,
  type WorkspaceToolKind,
  type World,
  type WorldDocument,
} from '../types';

interface DashboardProps {
  world: World;
  folders: Folder[];
  documents: WorldDocument[];
  onCreateDocument: (docType: DocType) => void;
  onCreateFolder: () => void;
  onOpenDocument: (doc: WorldDocument) => void;
  onOpenTool: (tool: WorkspaceToolKind, title: string) => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

const INTELLIGENCE_TILES: {
  id: WorkspaceToolKind;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  tone: string;
}[] = [
  { id: 'import_center', label: 'Story Import Center', desc: 'Upload universe ZIP · 7-pass pipeline', icon: FileArchive, tone: 'text-cyan-200 bg-cyan-500/18 border-cyan-400/30' },
  { id: 'continuity', label: 'Continuity Review', desc: '5-tier canon & conflict triage', icon: ShieldAlert, tone: 'text-amber-200 bg-amber-500/18 border-amber-400/30' },
  { id: 'ask', label: 'Ask Universe', desc: 'Source-backed Q&A & citations', icon: MessageSquareText, tone: 'text-indigo-200 bg-indigo-500/18 border-indigo-400/30' },
];

const TOOL_TILES: {
  id: WorkspaceToolKind;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  tone: string;
}[] = [
  { id: 'graph', label: 'World Graph', desc: 'Links & time slider', icon: Network, tone: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/25' },
  { id: 'timelines', label: 'Timelines', desc: 'Eras & calendar', icon: Clock, tone: 'text-amber-300 bg-amber-500/15 border-amber-400/25' },
  { id: 'maps', label: 'Maps', desc: 'Pins, layers & travel', icon: MapPin, tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25' },
  { id: 'trees', label: 'Relation Trees', desc: 'Hierarchies & variants', icon: GitBranch, tone: 'text-violet-300 bg-violet-500/15 border-violet-400/25' },
  { id: 'canvas', label: 'Canvas', desc: 'Notes, tiles & ink', icon: Pencil, tone: 'text-sky-300 bg-sky-500/15 border-sky-400/25' },
  { id: 'table', label: 'Card Table', desc: 'Inline grid editor', icon: Table2, tone: 'text-indigo-300 bg-indigo-500/15 border-indigo-400/25' },
  { id: 'wiki', label: 'Public Wiki', desc: 'Themes & spoiler gate', icon: BookOpen, tone: 'text-rose-300 bg-rose-500/15 border-rose-400/25' },
  { id: 'utilities', label: 'Utilities Hub', desc: 'Story, dict & heraldry', icon: Wrench, tone: 'text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-400/25' },
  { id: 'diagnostics', label: 'Diagnostics', desc: 'Gaps & daily prompt', icon: Activity, tone: 'text-lime-300 bg-lime-500/15 border-lime-400/25' },
  { id: 'import_export', label: 'Import / Export', desc: 'Preview & ZIP backup', icon: Upload, tone: 'text-teal-300 bg-teal-500/15 border-teal-400/25' },
];

const QUICK_CREATE_TYPES: DocType[] = ['character', 'location', 'faction', 'lore', 'event', 'note'];

function formatRelative(iso: string): string {
  const diff = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const Dashboard: React.FC<DashboardProps> = ({
  world,
  folders,
  documents,
  onCreateDocument,
  onCreateFolder,
  onOpenDocument,
  onOpenTool,
  onOpenSearch,
  onOpenSettings,
}) => {
  const totalWords = documents.reduce((sum, d) => sum + (d.word_count || 0), 0);
  const recentDocs = [...documents]
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .slice(0, 6);

  const typeCounts = documents.reduce<Record<string, number>>((acc, doc) => {
    acc[doc.doc_type] = (acc[doc.doc_type] ?? 0) + 1;
    return acc;
  }, {});
  const folderNames = new Map(folders.map((f) => [f.id, f.name]));

  return (
    <div className="h-full overflow-y-auto px-5 py-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Hero with subtle geometric orbital constellation art */}
        <div className="wf-glass-card relative overflow-hidden rounded-3xl p-6 sm:p-7">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-70"
            style={{ background: 'radial-gradient(circle, var(--wf-orb-1) 0%, transparent 66%)' }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 320 200"
            className="pointer-events-none absolute bottom-0 right-4 h-44 w-72 opacity-[0.18]"
          >
            <circle cx="210" cy="110" r="88" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 5" className="text-white" />
            <circle cx="210" cy="110" r="54" fill="none" stroke="currentColor" strokeWidth="1" className="text-white" />
            <line x1="125" y1="138" x2="210" y2="56" stroke="currentColor" strokeWidth="1" className="text-white" />
            <line x1="210" y1="56" x2="286" y2="128" stroke="currentColor" strokeWidth="1" className="text-white" />
            <circle cx="125" cy="138" r="4" fill="var(--wf-accent)" />
            <circle cx="210" cy="56" r="5" fill="#fff" />
            <circle cx="286" cy="128" r="3.5" fill="var(--wf-accent-hover)" />
            <circle cx="210" cy="110" r="7" fill="var(--wf-accent)" opacity="0.6" />
          </svg>

          <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="max-w-2xl">
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                  {world.genre}
                </span>
                <span className="text-[11px] text-slate-400">WorldForge Studio</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-[34px]">
                {world.name}
              </h1>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300/90">
                {world.description ||
                  'Add a premise and tone in World Settings to introduce this universe.'}
              </p>

              {/* Inline sleek metrics strip */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5 text-xs">
                {[
                  [documents.length, 'Documents', 'text-white'],
                  [folders.length, 'Folders', 'text-amber-300'],
                  [totalWords.toLocaleString(), 'Words', 'text-emerald-300'],
                  [world.stats?.link_count ?? 0, 'Links', 'text-cyan-300'],
                ].map(([val, lbl, cls]) => (
                  <div
                    key={String(lbl)}
                    className="flex items-baseline gap-1.5 rounded-xl border border-white/10 bg-black/25 px-3 py-1.5"
                  >
                    <span className={`text-sm font-bold ${cls}`}>{val}</span>
                    <span className="text-[11px] text-slate-400">{lbl}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onCreateDocument('document')}
                className="wf-cta-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                New Card
              </button>
              <button
                type="button"
                onClick={onOpenSearch}
                className="wf-glass-btn flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/25 hover:bg-white/[0.1]"
              >
                <Search className="h-3.5 w-3.5" />
                Search
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="wf-glass-btn flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/25 hover:bg-white/[0.1]"
                title="World Settings"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Story Intelligence Engine — Balanced 3-Column Row */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300/90">
              <Sparkles className="h-3.5 w-3.5" />
              Story Intelligence Engine
            </h2>
            <span className="text-[10.5px] text-slate-400">7-Pass Pipeline · Local Ollama or Cloud</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {INTELLIGENCE_TILES.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onOpenTool(t.id, t.label)}
                  className="wf-glass-card wf-glass-card-interactive flex items-center gap-3 rounded-2xl p-3.5 text-left"
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${t.tone}`}>
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{t.label}</div>
                    <div className="mt-0.5 truncate text-[10.5px] text-slate-400">{t.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Symmetric 5×2 Tools Grid — ZERO Orphans! */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Studio Tools
            </h2>
            <button
              type="button"
              onClick={() => onOpenTool('archive', 'Archive / Restore')}
              className="flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-white"
            >
              <Archive className="h-3 w-3" />
              Archive ({world.stats?.archived_count ?? 0})
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {TOOL_TILES.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onOpenTool(t.id, t.label)}
                  className="wf-glass-card wf-glass-card-interactive flex flex-col items-start gap-2 rounded-2xl p-3.5 text-left"
                >
                  <div className={`flex h-8 w-8 items-center justify-center rounded-xl border ${t.tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">{t.label}</div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">{t.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bottom balanced 3-column bento: Recent + Quick Create + Breakdown */}
        <div className="grid gap-4 lg:grid-cols-12">
          <section className="lg:col-span-6">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Recently Updated
            </h2>
            {recentDocs.length === 0 ? (
              <div className="wf-glass-card rounded-2xl px-6 py-10 text-center text-xs text-slate-400">
                No documents yet. Click <strong>New Card</strong> to start building.
              </div>
            ) : (
              <div className="wf-glass-card divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
                {recentDocs.map((doc) => {
                  const meta = getTypeMeta(doc.doc_type);
                  const fName = doc.folder_id ? folderNames.get(doc.folder_id) : null;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onOpenDocument(doc)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-white/[0.05]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.color, boxShadow: `0 0 8px ${meta.color}88` }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-100">{doc.title}</div>
                          <div className="text-[10.5px] text-slate-500">
                            {fName ? `${fName} · ` : ''}{doc.word_count} words · {formatRelative(doc.updated_at)}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-3">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Create
              </h2>
              <button
                type="button"
                onClick={onCreateFolder}
                className="flex items-center gap-1 text-[10.5px] text-amber-300/90 hover:text-amber-200"
              >
                <FolderPlus className="h-3 w-3" /> Folder
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_CREATE_TYPES.map((type) => {
                const meta = DOC_TYPE_META[type] ?? getTypeMeta(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onCreateDocument(type)}
                    className="wf-glass-card wf-glass-card-interactive flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span className="truncate text-[11.5px] font-medium text-slate-200">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-3">
            <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Collection Mix
            </h2>
            <div className="wf-glass-card space-y-2.5 rounded-2xl p-4">
              {Object.keys(typeCounts).length === 0 ? (
                <p className="text-xs text-slate-500">No entries yet.</p>
              ) : (
                Object.entries(typeCounts)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => {
                    const meta = getTypeMeta(type);
                    const pct = documents.length ? Math.round((count / documents.length) * 100) : 0;
                    return (
                      <div key={type} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300">{meta.label}</span>
                          <span className="font-mono text-slate-400">{count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: meta.color }}
                          />
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
