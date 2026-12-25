import React, { useEffect, useState } from 'react';
import { FileText, Folder as FolderIcon, Search, X } from 'lucide-react';
import { api } from '../api/client';
import {
  DOC_TYPE_META,
  type DocType,
  type SearchResponse,
} from '../types';

interface SearchModalProps {
  open: boolean;
  worldId: string | null;
  worldName: string;
  onClose: () => void;
  onSelectDocument: (docId: string, title: string) => void;
  onSelectFolder: (folderId: string) => void;
}

const FILTER_TYPES: { id: DocType | ''; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'character', label: 'Character' },
  { id: 'location', label: 'Location' },
  { id: 'faction', label: 'Faction' },
  { id: 'lore', label: 'Lore' },
  { id: 'note', label: 'Note' },
  { id: 'document', label: 'Document' },
];

function renderHighlighted(text: string, term: string): React.ReactNode {
  const clean = term.trim();
  if (!clean) return text;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === clean.toLowerCase() ? (
      <mark
        key={idx}
        className="rounded bg-[var(--wf-accent-soft)] px-0.5 text-white"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  worldId,
  worldName,
  onClose,
  onSelectDocument,
  onSelectFolder,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<DocType | ''>('');
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setTypeFilter('');
    setError('');
  }, [open]);

  useEffect(() => {
    if (!open || !worldId) return;
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.searchWorld(worldId, query, typeFilter);
        if (!cancelled) setResults(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [open, worldId, query, typeFilter]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search world"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-700/80 bg-[#131926] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${worldName} (titles, summaries, body text, folders)…`}
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/80 px-4 py-2">
          {FILTER_TYPES.map((f) => (
            <button
              key={f.id || 'all'}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                typeFilter === f.id
                  ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                  : 'border-slate-700/70 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {loading && !results && (
            <p className="px-3 py-8 text-center text-sm text-slate-400">Searching…</p>
          )}
          {error && (
            <p className="m-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}
          {results &&
            results.documents.length === 0 &&
            results.folders.length === 0 && (
              <p className="px-3 py-10 text-center text-sm text-slate-400">
                No matching documents or folders for “{query}”.
              </p>
            )}

          {results && results.folders.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Folders
              </div>
              {results.folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    onSelectFolder(folder.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800/80"
                >
                  <FolderIcon className="h-4 w-4 text-amber-400/80" />
                  <span className="truncate font-medium">{folder.name}</span>
                </button>
              ))}
            </div>
          )}

          {results && results.documents.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {query.trim() ? 'Matching Documents' : 'Recent Documents'}
              </div>
              {results.documents.map((doc) => {
                const meta = DOC_TYPE_META[doc.doc_type] ?? DOC_TYPE_META.document;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      onSelectDocument(doc.id, doc.title);
                      onClose();
                    }}
                    className="flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left hover:bg-slate-800/80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className="truncate text-sm font-medium text-slate-100">
                          {doc.title}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    {doc.snippet && (
                      <p className="line-clamp-1 pl-6 text-xs text-slate-400">
                        {renderHighlighted(doc.snippet, query)}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800/80 bg-[#0f141e] px-4 py-2 text-[11px] text-slate-500">
          <span>Powered by live SQLite search</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
