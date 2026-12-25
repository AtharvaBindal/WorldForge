import React from 'react';
import {
  Activity,
  BookOpen,
  Clock,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  GitBranch,
  MapPin,
  Network,
  Pencil,
  Search,
  Settings,
  Table2,
  Wrench,
} from 'lucide-react';
import {
  DOC_TYPE_META,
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

const QUICK_CREATE_TYPES: DocType[] = [
  'document',
  'character',
  'location',
  'faction',
  'lore',
  'note',
];

function formatRelative(iso: string): string {
  const diff = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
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
    .slice(0, 8);

  const typeCounts = documents.reduce<Record<string, number>>((acc, doc) => {
    acc[doc.doc_type] = (acc[doc.doc_type] ?? 0) + 1;
    return acc;
  }, {});

  const folderNames = new Map(folders.map((f) => [f.id, f.name]));

  return (
    <div className="h-full overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-[#141c2b] via-[#101622] to-[#0d121c] p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[var(--wf-accent-soft)] blur-3xl" />
          <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="max-w-2xl">
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-full border border-[var(--wf-accent-ring)] bg-[var(--wf-accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {world.genre}
                </span>
                <span className="text-xs text-slate-500">WorldForge v0.2 Workspace</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white">
                {world.name}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {world.description ||
                  'Add a description in World Settings to summarize the premise, tone, and rules of this universe.'}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenSearch}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
              >
                <Search className="h-3.5 w-3.5" />
                Search
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
              >
                <Settings className="h-3.5 w-3.5" />
                World Settings
              </button>
            </div>
          </div>

          {/* Metrics */}
          <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800/90 bg-black/25 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <FileText className="h-3.5 w-3.5 text-[var(--wf-accent-hover)]" />
                Documents
              </div>
              <div className="mt-1.5 text-2xl font-bold text-white">
                {documents.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-black/25 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <FolderIcon className="h-3.5 w-3.5 text-amber-400" />
                Folders
              </div>
              <div className="mt-1.5 text-2xl font-bold text-white">
                {folders.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-black/25 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                Total Words
              </div>
              <div className="mt-1.5 text-2xl font-bold text-white">
                {totalWords.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-black/25 p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Network className="h-3.5 w-3.5 text-cyan-400" />
                Links
              </div>
              <div className="mt-1.5 text-2xl font-bold text-white">
                {world.stats?.link_count ?? 0}
              </div>
            </div>
          </div>
        </div>

        {/* World Tools Launcher */}
        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            World Tools & Utilities
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {([
              ['graph', 'World Graph', Network, 'Cytoscape + Time Slider'],
              ['timelines', 'Timelines', Clock, 'Eras, Events & Calendar'],
              ['maps', 'Maps', MapPin, 'Pins, Layers & Travel'],
              ['trees', 'Relation Trees', GitBranch, 'Hierarchies & Variants'],
              ['canvas', 'Canvas', Pencil, 'Notes, Tiles & Ink'],
              ['table', 'Card Table', Table2, 'Spreadsheet View'],
              ['wiki', 'Public Wiki', BookOpen, 'Themes & Spoiler Safe'],
              ['utilities', 'Utilities Hub', Wrench, 'Story, Dict, Heraldry'],
              ['diagnostics', 'Gaps & Daily Q', Activity, 'Health & Warnings'],
            ] as [WorkspaceToolKind, string, React.FC<{ className?: string }>, string][]).map(([id, label, Icon, desc]) => (
              <button
                key={id}
                type="button"
                onClick={() => onOpenTool(id, label)}
                className="flex flex-col items-start gap-1 rounded-xl border border-slate-800 bg-[#121824]/90 p-3.5 text-left transition hover:border-[var(--wf-accent)] hover:bg-[#171f2f]"
              >
                <Icon className="h-4 w-4 text-[var(--wf-accent-hover)]" />
                <span className="mt-1 text-xs font-semibold text-white">{label}</span>
                <span className="text-[11px] text-slate-500">{desc}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Quick Create */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick Create
            </h2>
            <button
              type="button"
              onClick={onCreateFolder}
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#121824] px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
            >
              <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
              New Folder
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {QUICK_CREATE_TYPES.map((type) => {
              const meta = DOC_TYPE_META[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onCreateDocument(type)}
                  className="flex flex-col items-start gap-2 rounded-xl border border-slate-800 bg-[#121824]/90 p-3 text-left transition hover:border-[var(--wf-accent)] hover:bg-[#171f2f]"
                >
                  <FilePlus2 className="h-4 w-4 text-[var(--wf-accent-hover)]" />
                  <span className="text-xs font-medium text-slate-200">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bottom split: Recent + Type breakdown */}
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Recently Updated
            </h2>
            {recentDocs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-[#101520] px-6 py-12 text-center text-sm text-slate-400">
                This world has no documents yet. Use Quick Create above to start building!
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800 bg-[#121824]/85">
                {recentDocs.map((doc) => {
                  const meta = DOC_TYPE_META[doc.doc_type] ?? DOC_TYPE_META.document;
                  const fName = doc.folder_id ? folderNames.get(doc.folder_id) : null;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onOpenDocument(doc)}
                      className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-slate-800/55"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-slate-100">
                            {doc.title}
                          </span>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          {fName && <span>{fName} ·</span>}
                          <span>{doc.word_count} words</span>
                          <span>· {formatRelative(doc.updated_at)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              By Document Type
            </h2>
            <div className="space-y-2 rounded-xl border border-slate-800 bg-[#121824]/85 p-4">
              {Object.keys(typeCounts).length === 0 ? (
                <p className="text-xs text-slate-500">No entries recorded yet.</p>
              ) : (
                Object.entries(typeCounts)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => {
                    const meta =
                      DOC_TYPE_META[type as DocType] ?? DOC_TYPE_META.document;
                    const pct = documents.length
                      ? Math.round((count / documents.length) * 100)
                      : 0;
                    return (
                      <div key={type} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">{meta.label}</span>
                          <span className="font-medium text-slate-400">{count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-[var(--wf-accent)]"
                            style={{ width: `${pct}%` }}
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
