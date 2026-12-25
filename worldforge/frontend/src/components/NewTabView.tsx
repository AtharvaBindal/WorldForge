import React from 'react';
import { FilePlus2, FileText, LayoutDashboard, Search } from 'lucide-react';
import { DOC_TYPE_META, type DocType, type WorldDocument } from '../types';

interface NewTabViewProps {
  worldName: string;
  documents: WorldDocument[];
  onCreateDocument: (docType: DocType) => void;
  onOpenDocument: (doc: WorldDocument) => void;
  onOpenDashboard: () => void;
  onOpenSearch: () => void;
}

const QUICK_TYPES: DocType[] = [
  'document',
  'note',
  'character',
  'location',
  'faction',
  'lore',
];

export const NewTabView: React.FC<NewTabViewProps> = ({
  worldName,
  documents,
  onCreateDocument,
  onOpenDocument,
  onOpenDashboard,
  onOpenSearch,
}) => {
  const recent = [...documents]
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .slice(0, 6);

  return (
    <div className="flex h-full flex-col overflow-y-auto px-8 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
          Open in {worldName}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Create a new document, jump to the dashboard, or reopen a recent page.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#141a26] px-3.5 py-2 text-sm text-slate-200 hover:border-[var(--wf-accent)] hover:text-white"
          >
            <Search className="h-4 w-4 text-slate-400" />
            Search documents…
          </button>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#141a26] px-3.5 py-2 text-sm text-slate-200 hover:border-[var(--wf-accent)] hover:text-white"
          >
            <LayoutDashboard className="h-4 w-4 text-slate-400" />
            World Dashboard
          </button>
        </div>

        <div className="mt-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Create New
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {QUICK_TYPES.map((type) => {
              const meta = DOC_TYPE_META[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onCreateDocument(type)}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#121824]/90 px-3.5 py-3 text-left transition hover:border-[var(--wf-accent)] hover:bg-[#171f2f]"
                >
                  <FilePlus2 className="h-4 w-4 shrink-0 text-[var(--wf-accent-hover)]" />
                  <span className="text-sm font-medium text-slate-200">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {recent.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Recent Documents
            </h2>
            <div className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800 bg-[#121824]/80">
              {recent.map((doc) => {
                const meta = DOC_TYPE_META[doc.doc_type] ?? DOC_TYPE_META.document;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-800/60"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate text-sm font-medium text-slate-200">
                        {doc.title}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
