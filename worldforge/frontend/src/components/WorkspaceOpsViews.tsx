import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Download,
  FileUp,
  HelpCircle,
  Lightbulb,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import type { DiagnosticsResponse, WorldDocument } from '../types';

export const ArchiveView: React.FC<{
  worldId: string;
  onRestored: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ worldId, onRestored, onNotify }) => {
  const [items, setItems] = useState<WorldDocument[]>([]);

  const load = async () => setItems(await api.listArchived(worldId));
  useEffect(() => {
    void load();
  }, [worldId]);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center gap-2 text-lg font-semibold text-white">
          <ArchiveRestore className="h-5 w-5 text-amber-400" />
          Archive ({items.length})
        </div>
        <p className="text-xs text-slate-400">
          Restore accidentally deleted cards back into your world, or remove them permanently.
        </p>
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-500">
            Archive is empty.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#121824] px-4 py-3 text-xs">
                <div>
                  <div className="font-semibold text-white">{doc.title}</div>
                  <div className="text-slate-400">{doc.doc_type} · {doc.word_count} words</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.restoreDocument(doc.id);
                      await load();
                      await onRestored();
                      onNotify(`Restored “${doc.title}”.`);
                    }}
                    className="rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteDocument(doc.id);
                      await load();
                      onNotify('Permanently deleted.');
                    }}
                    className="flex items-center gap-1 rounded border border-rose-500/40 px-2.5 py-1 text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" /> Delete Forever
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const DiagnosticsView: React.FC<{
  worldId: string;
  onOpenDocument: (docId: string, title: string) => void;
}> = ({ worldId, onOpenDocument }) => {
  const [diag, setDiag] = useState<DiagnosticsResponse | null>(null);

  useEffect(() => {
    void api.getDiagnostics(worldId).then(setDiag);
  }, [worldId]);

  if (!diag) return <div className="p-8 text-sm text-slate-400">Analyzing world…</div>;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <Lightbulb className="h-4 w-4" /> Daily World Question
          </div>
          <p className="mt-2 text-base font-medium text-white">{diag.daily_question}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
            <div className="text-xs text-slate-400">Cards Checked</div>
            <div className="mt-1 text-2xl font-bold text-white">{diag.total_docs}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
            <div className="text-xs text-slate-400">Unlinked / Orphan Cards</div>
            <div className="mt-1 text-2xl font-bold text-amber-300">{diag.orphan_count}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
            <div className="text-xs text-slate-400">Duplicates / Contradictions</div>
            <div className="mt-1 text-2xl font-bold text-rose-300">
              {diag.duplicates.length + diag.contradictions.length}
            </div>
          </div>
        </div>

        {(diag.duplicates.length > 0 || diag.contradictions.length > 0) && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-4 text-xs">
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-rose-200">
              <AlertTriangle className="h-4 w-4" /> Warnings
            </div>
            {diag.duplicates.map((dup) => (
              <div key={dup.key} className="py-1 text-rose-100">
                Duplicate name/alias <strong>“{dup.key}”</strong> across {dup.matches.map((m) => m.title).join(', ')}
              </div>
            ))}
            {diag.contradictions.map((c, idx) => (
              <div key={idx} className="py-1 text-rose-100">
                <strong>{c.title}:</strong> {c.message}
              </div>
            ))}
          </div>
        )}

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Gaps in Your World
          </h3>
          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#121824]">
            {diag.gaps.length === 0 ? (
              <p className="p-4 text-xs text-emerald-300">No gaps found — every card has summary, body, and links!</p>
            ) : (
              diag.gaps.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onOpenDocument(g.id, g.title)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-slate-800/60"
                >
                  <span className="font-medium text-white">{g.title}</span>
                  <div className="flex flex-wrap gap-1">
                    {g.issues.map((iss) => (
                      <span key={iss} className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                        {iss}
                      </span>
                    ))}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#121824] p-4 text-xs text-slate-300">
          <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
            <HelpCircle className="h-4 w-4 text-cyan-400" /> Guided Starter Paths
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-slate-400">
            <li><strong className="text-slate-200">Worldbuilder Path:</strong> Define 3 Locations, 2 Factions, and connect them in the World Graph & Map.</li>
            <li><strong className="text-slate-200">Writer Path:</strong> Draft a Character card using a Template, add Plot Threads, and outline Chapter 1 in Utilities → Story Studio.</li>
            <li><strong className="text-slate-200">Continuity Check:</strong> Log Timeline eras/events, link cards, then review Diagnostics for orphan cards and contradictions.</li>
          </ol>
        </section>
      </div>
    </div>
  );
};

export const ImportExportView: React.FC<{
  worldId: string;
  onImported: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ worldId, onImported, onNotify }) => {
  const [staged, setStaged] = useState<{ title: string; doc_type: string; body: string }[]>([]);
  const [preview, setPreview] = useState<{ title: string; doc_type: string; word_count: number; duplicate: boolean }[] | null>(null);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const items: { title: string; doc_type: string; body: string }[] = [];
    for (const f of files) {
      const text = await f.text();
      if (f.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          const docs = Array.isArray(parsed.documents) ? parsed.documents : Array.isArray(parsed) ? parsed : [];
          for (const d of docs) {
            items.push({
              title: String(d.title || f.name),
              doc_type: String(d.doc_type || 'document'),
              body: String(d.content?.body ?? d.body ?? ''),
            });
          }
        } catch {
          items.push({ title: f.name.replace(/\.[^.]+$/, ''), doc_type: 'document', body: text });
        }
      } else {
        items.push({ title: f.name.replace(/\.[^.]+$/, ''), doc_type: 'document', body: text });
      }
    }
    setStaged(items);
    if (items.length > 0) {
      const res = await api.importItems(worldId, items, false);
      setPreview(res.preview);
    }
  };

  const commitImport = async () => {
    const res = await api.importItems(worldId, staged, true);
    setStaged([]);
    setPreview(null);
    await onImported();
    onNotify(`Imported ${res.count} document(s).`);
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Download className="h-5 w-5 text-emerald-400" /> Export World Backup (ZIP)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Downloads a real ZIP archive containing <code>world.json</code> (cards, folders, links, timelines, maps, tools) plus Markdown files with YAML frontmatter for every active document.
          </p>
          <a
            href={api.exportWorldZipUrl(worldId)}
            download
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Download className="h-4 w-4" /> Download .ZIP Export
          </a>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <FileUp className="h-5 w-5 text-cyan-400" /> Import (with Live Preview)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Select Markdown (<code>.md</code> — including Obsidian notes), plain text (<code>.txt</code>), or WorldForge backup JSON (<code>.json</code>). Binary <code>.docx</code>/Scrivener parsers are listed on the roadmap.
          </p>
          <label className="mt-4 flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-600 bg-[#0b1019] px-4 py-8 text-xs text-slate-300 hover:border-[var(--wf-accent)]">
            Click to choose .md / .txt / .json files
            <input type="file" accept=".md,.txt,.json" multiple onChange={handleFiles} className="hidden" />
          </label>

          {preview && (
            <div className="mt-4 space-y-2">
              <div className="text-xs font-semibold text-slate-200">
                Preview ({preview.length} item(s), {preview.filter((p) => p.duplicate).length} duplicate title warning(s))
              </div>
              <div className="max-h-56 divide-y divide-slate-800 overflow-y-auto rounded-lg border border-slate-800 bg-[#0b1019] text-xs">
                {preview.map((p, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3 py-2">
                    <span className="text-white">{p.title}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">{p.word_count} words</span>
                      {p.duplicate && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                          Duplicate
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void commitImport()}
                className="rounded-lg bg-[var(--wf-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--wf-accent-hover)]"
              >
                Confirm & Import {preview.length} Item(s)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
