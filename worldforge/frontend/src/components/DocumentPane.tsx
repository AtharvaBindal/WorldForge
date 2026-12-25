import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Folder as FolderIcon,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import {
  DOC_TYPE_META,
  type DocType,
  type Folder,
  type SaveStatus,
  type WorldDocument,
} from '../types';

interface DocumentPaneProps {
  doc: WorldDocument;
  folders: Folder[];
  editorWidth: 'comfortable' | 'wide';
  onDocumentSaved: (updated: WorldDocument) => void;
  onStatusChange: (docId: string, status: SaveStatus) => void;
  onDuplicate: (docId: string) => void;
  onRequestDelete: (doc: WorldDocument) => void;
  onError: (message: string) => void;
  registerFlush?: (docId: string, fn: () => Promise<void>) => void;
}

const DOC_TYPES: DocType[] = [
  'document',
  'note',
  'character',
  'location',
  'faction',
  'item',
  'event',
  'lore',
  'ecology',
];

export const DocumentPane: React.FC<DocumentPaneProps> = ({
  doc,
  folders,
  editorWidth,
  onDocumentSaved,
  onStatusChange,
  onDuplicate,
  onRequestDelete,
  onError,
  registerFlush,
}) => {
  const [title, setTitle] = useState(doc.title);
  const [docType, setDocType] = useState<DocType>(doc.doc_type);
  const [folderId, setFolderId] = useState<string | null>(doc.folder_id);
  const [summary, setSummary] = useState(doc.summary);
  const [body, setBody] = useState(doc.content?.body ?? '');
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [errorMsg, setErrorMsg] = useState('');

  const dirtyRef = useRef(false);
  const editVersionRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const latestRef = useRef({ title, docType, folderId, summary, body });
  const syncedDocIdRef = useRef(doc.id);

  // Keep latest values in ref for debounced / forced flush saves
  latestRef.current = { title, docType, folderId, summary, body };

  // Re-sync local state when switching to a different document
  useEffect(() => {
    if (syncedDocIdRef.current !== doc.id) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      syncedDocIdRef.current = doc.id;
      dirtyRef.current = false;
      editVersionRef.current = 0;
      setTitle(doc.title);
      setDocType(doc.doc_type);
      setFolderId(doc.folder_id);
      setSummary(doc.summary);
      setBody(doc.content?.body ?? '');
      setStatus('saved');
      setErrorMsg('');
      onStatusChange(doc.id, 'saved');
    } else if (!dirtyRef.current) {
      // External update (e.g., folder move via sidebar or edit in split pane)
      setFolderId(doc.folder_id);
      setTitle(doc.title);
      setDocType(doc.doc_type);
      setSummary(doc.summary);
      setBody(doc.content?.body ?? '');
    }
  }, [doc, onStatusChange]);

  const flushSave = useCallback(async () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirtyRef.current) return;

    const saveVersion = editVersionRef.current;
    const snapshot = latestRef.current;
    const cleanTitle = snapshot.title.trim() || 'Untitled Document';

    setStatus('saving');
    onStatusChange(doc.id, 'saving');
    setErrorMsg('');

    try {
      const updated = await api.updateDocument(doc.id, {
        title: cleanTitle,
        doc_type: snapshot.docType,
        summary: snapshot.summary,
        content: { body: snapshot.body },
        folder_id: snapshot.folderId ?? undefined,
        move_to_root: snapshot.folderId === null,
      });
      // Only mark clean and let external sync run if no newer edits happened mid-flight
      if (editVersionRef.current === saveVersion) {
        dirtyRef.current = false;
        setStatus('saved');
        onStatusChange(doc.id, 'saved');
        onDocumentSaved(updated);
      } else {
        // Newer edits arrived while this request was in flight — keep dirty and save again
        onDocumentSaved({
          ...updated,
          title: latestRef.current.title.trim() || updated.title,
        });
        if (!timerRef.current) {
          timerRef.current = window.setTimeout(() => {
            void flushSave();
          }, 250);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save document.';
      setStatus('error');
      setErrorMsg(msg);
      onStatusChange(doc.id, 'error');
      onError(msg);
    }
  }, [doc.id, onDocumentSaved, onStatusChange, onError]);

  useEffect(() => {
    registerFlush?.(doc.id, flushSave);
  }, [doc.id, flushSave, registerFlush]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const scheduleSave = (immediate = false) => {
    dirtyRef.current = true;
    editVersionRef.current += 1;
    setStatus('dirty');
    onStatusChange(doc.id, 'dirty');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void flushSave();
    }, immediate ? 40 : 550);
  };

  const wordCount = `${summary} ${body}`.trim()
    ? `${summary} ${body}`.trim().split(/\s+/).length
    : 0;

  const meta = DOC_TYPE_META[docType] ?? DOC_TYPE_META.document;
  const maxWidthClass = editorWidth === 'wide' ? 'max-w-none' : 'max-w-3xl';

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0c1018]/60">
      {/* Pane Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={docType}
            onChange={(e) => {
              setDocType(e.target.value as DocType);
              scheduleSave(true);
            }}
            aria-label="Document type"
            className={`rounded-md border px-2 py-1 text-[11px] font-medium outline-none ${meta.badgeClass}`}
          >
            {DOC_TYPES.map((t) => (
              <option key={t} value={t} className="bg-[#141a26] text-slate-100">
                {DOC_TYPE_META[t].label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#111622] px-2 py-1">
            <FolderIcon className="h-3 w-3 text-amber-400/75" />
            <select
              value={folderId ?? '__root__'}
              onChange={(e) => {
                setFolderId(e.target.value === '__root__' ? null : e.target.value);
                scheduleSave(true);
              }}
              aria-label="Document folder"
              className="max-w-[140px] bg-transparent text-[11px] text-slate-300 outline-none"
            >
              <option value="__root__" className="bg-[#141a26]">
                Root (no folder)
              </option>
              {folders.map((f) => (
                <option key={f.id} value={f.id} className="bg-[#141a26]">
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Explicit Save Indicator */}
          <div
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              status === 'saving'
                ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                : status === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : status === 'dirty'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
            title={errorMsg || 'Auto-saves automatically after edits'}
          >
            {status === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
            {status === 'saved' && <CheckCircle2 className="h-3 w-3" />}
            {(status === 'dirty' || status === 'error') && (
              <AlertCircle className="h-3 w-3" />
            )}
            <span>
              {status === 'saving'
                ? 'Saving…'
                : status === 'error'
                  ? 'Error'
                  : status === 'dirty'
                    ? 'Unsaved'
                    : 'Saved'}
            </span>
          </div>

          {status === 'error' && (
            <button
              type="button"
              onClick={() => void flushSave()}
              className="flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}

          <button
            type="button"
            onClick={() => onDuplicate(doc.id)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            title="Duplicate document"
            aria-label="Duplicate document"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onRequestDelete(doc)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
            title="Delete document"
            aria-label="Delete document"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Editor Surface */}
      <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10">
        <div className={`mx-auto w-full ${maxWidthClass} space-y-5`}>
          <div>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                scheduleSave();
              }}
              onBlur={() => {
                if (dirtyRef.current) void flushSave();
              }}
              placeholder="Document Title"
              aria-label="Document title"
              className="w-full bg-transparent text-3xl font-bold tracking-tight text-white placeholder-slate-600 outline-none"
            />
            <textarea
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
                scheduleSave();
              }}
              onBlur={() => {
                if (dirtyRef.current) void flushSave();
              }}
              rows={2}
              placeholder="Short summary or tagline (indexed by live search)…"
              aria-label="Document summary"
              className="mt-2 w-full resize-none border-b border-slate-800/80 bg-transparent pb-3 text-sm leading-relaxed text-slate-400 placeholder-slate-600 outline-none focus:border-[var(--wf-accent)]"
            />
          </div>

          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              scheduleSave();
            }}
            onBlur={() => {
              if (dirtyRef.current) void flushSave();
            }}
            placeholder="Write lore, notes, scenes, or drafts here… (Phase 2 upgrades this surface to TipTap rich-text blocks with typed entity links and backlinks.)"
            aria-label="Document body"
            className="wf-editor-textarea min-h-[420px] w-full resize-none bg-transparent text-slate-200 placeholder-slate-600 outline-none"
          />
        </div>
      </div>

      {/* Footer status */}
      <div className="flex shrink-0 items-center justify-between border-t border-slate-800/70 bg-[#0b0f17] px-4 py-1.5 text-[11px] text-slate-500">
        <span>{wordCount.toLocaleString()} words</span>
        <span>Updated {new Date(doc.updated_at).toLocaleString()}</span>
      </div>
    </div>
  );
};
