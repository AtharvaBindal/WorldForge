import React, { useMemo, useState } from 'react';
import { BookOpen, Monitor, ShieldAlert, Smartphone, Table2, Tablet } from 'lucide-react';
import { api } from '../api/client';
import { getTypeMeta, type World, type WorldDocument } from '../types';

export const TablesView: React.FC<{
  documents: WorldDocument[];
  onUpdated: (doc: WorldDocument) => void;
  onOpenDocument: (docId: string, title: string) => void;
}> = ({ documents, onUpdated, onOpenDocument }) => {
  const [filterType, setFilterType] = useState('all');
  const rows = filterType === 'all' ? documents : documents.filter((d) => d.doc_type === filterType);
  const types = Array.from(new Set(documents.map((d) => d.doc_type)));

  const saveCell = async (doc: WorldDocument, field: 'title' | 'summary' | 'subtype' | 'hide_from_wiki', value: string | boolean) => {
    const updated = await api.updateDocument(doc.id, { [field]: value });
    onUpdated(updated);
  };

  return (
    <div className="flex h-full flex-col bg-[#0b0f17]">
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0f141f] px-5 py-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Table2 className="h-4 w-4 text-cyan-400" />
          Card-Backed Table ({rows.length})
        </div>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="rounded border border-slate-700 bg-[#141a26] px-2 py-1 text-slate-200">
          <option value="all">All types</option>
          {types.map((t) => <option key={t} value={t}>{getTypeMeta(t).label}</option>)}
        </select>
      </div>
      <div className="flex-1 overflow-auto p-5">
        <table className="w-full min-w-[760px] border-collapse overflow-hidden rounded-xl border border-slate-800 text-left text-xs">
          <thead className="bg-[#131926] text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="border-b border-slate-800 px-3 py-2.5">Title</th>
              <th className="border-b border-slate-800 px-3 py-2.5">Type</th>
              <th className="border-b border-slate-800 px-3 py-2.5">Subtype</th>
              <th className="border-b border-slate-800 px-3 py-2.5">Summary</th>
              <th className="border-b border-slate-800 px-3 py-2.5">Words</th>
              <th className="border-b border-slate-800 px-3 py-2.5">Wiki</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 bg-[#0f141f]/70">
            {rows.map((doc) => (
              <tr key={doc.id} className="hover:bg-slate-800/40">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <input
                      defaultValue={doc.title}
                      onBlur={(e) => e.target.value !== doc.title && void saveCell(doc, 'title', e.target.value)}
                      className="w-full bg-transparent font-medium text-white outline-none focus:underline"
                    />
                    <button type="button" onClick={() => onOpenDocument(doc.id, doc.title)} className="shrink-0 text-[10px] text-[var(--wf-accent-hover)]">
                      Open
                    </button>
                  </div>
                </td>
                <td className="px-3 py-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] ${getTypeMeta(doc.doc_type).badgeClass}`}>
                    {getTypeMeta(doc.doc_type).label}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <input
                    defaultValue={doc.subtype ?? ''}
                    onBlur={(e) => e.target.value !== (doc.subtype ?? '') && void saveCell(doc, 'subtype', e.target.value)}
                    placeholder="—"
                    className="w-24 bg-transparent text-slate-300 outline-none"
                  />
                </td>
                <td className="max-w-[260px] px-3 py-2">
                  <input
                    defaultValue={doc.summary}
                    onBlur={(e) => e.target.value !== doc.summary && void saveCell(doc, 'summary', e.target.value)}
                    className="w-full truncate bg-transparent text-slate-400 outline-none focus:text-slate-100"
                  />
                </td>
                <td className="px-3 py-2 font-mono text-slate-400">{doc.word_count}</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => void saveCell(doc, 'hide_from_wiki', !doc.hide_from_wiki)}
                    className={`rounded px-2 py-0.5 text-[10px] ${doc.hide_from_wiki ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}
                  >
                    {doc.hide_from_wiki ? 'Hidden' : 'Visible'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

function wikiHtml(raw: string): string {
  if (!raw || !raw.trim()) return '';
  if (/<(p|h1|h2|h3|ul|ol|blockquote|pre|div)\b/i.test(raw)) return raw;
  const inline = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  return raw
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (!t) return '';
      if (t.startsWith('## ')) return `<h3 style="font-weight:700;font-size:1.1rem;margin-top:1rem">${inline(t.slice(3))}</h3>`;
      if (t.startsWith('# ')) return `<h2 style="font-weight:700;font-size:1.3rem;margin-top:1rem">${inline(t.slice(2))}</h2>`;
      if (t.startsWith('- ') || t.startsWith('* ')) return `<div style="padding-left:1rem">• ${inline(t.slice(2))}</div>`;
      return `<p style="margin:0.4rem 0">${inline(t)}</p>`;
    })
    .join('');
}

export const WikiView: React.FC<{
  world: World;
  documents: WorldDocument[];
  onOpenDocument: (docId: string, title: string) => void;
}> = ({ world, documents, onOpenDocument }) => {
  const [theme, setTheme] = useState<'midnight' | 'parchment' | 'verdant'>('midnight');
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'phone'>('desktop');
  const [playerMode, setPlayerMode] = useState(false);
  const [spoilerYear, setSpoilerYear] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>('');

  const publishedDocs = useMemo(() => {
    return documents.filter((d) => {
      if (playerMode && d.hide_from_wiki) return false;
      if (spoilerYear.trim() !== '' && d.spoiler_year != null && d.spoiler_year > Number(spoilerYear)) return false;
      return true;
    });
  }, [documents, playerMode, spoilerYear]);

  const activeDoc = publishedDocs.find((d) => d.id === selectedId) ?? publishedDocs[0];
  const themeClass =
    theme === 'parchment'
      ? 'bg-[#f4ecd8] text-[#2c2216]'
      : theme === 'verdant'
        ? 'bg-[#0e1b18] text-[#d9f3ea]'
        : 'bg-[#0b1019] text-slate-100';
  const widthClass = device === 'phone' ? 'max-w-[390px]' : device === 'tablet' ? 'max-w-[768px]' : 'max-w-5xl';

  return (
    <div className="flex h-full flex-col bg-[#080b11]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141f] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen className="h-4 w-4 text-emerald-400" />
          <span className="font-semibold text-white">Wiki Preview</span>
          <select value={theme} onChange={(e) => setTheme(e.target.value as typeof theme)} className="rounded border border-slate-700 bg-[#141a26] px-2 py-1 text-slate-200">
            <option value="midnight">Midnight</option>
            <option value="parchment">Parchment</option>
            <option value="verdant">Verdant</option>
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input type="checkbox" checked={playerMode} onChange={(e) => setPlayerMode(e.target.checked)} className="accent-[var(--wf-accent)]" />
            Player View (hide secrets)
          </label>
          <div className="flex items-center gap-1 text-slate-400">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            <input type="number" value={spoilerYear} onChange={(e) => setSpoilerYear(e.target.value)} placeholder="Spoiler max yr" className="w-28 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200" />
          </div>
        </div>
        <div className="flex items-center gap-1 rounded border border-slate-800 p-0.5">
          {([['desktop', Monitor, 'Desktop preview'], ['tablet', Tablet, 'Tablet preview'], ['phone', Smartphone, 'Phone preview']] as const).map(([k, Icon, lbl]) => (
            <button key={k} type="button" onClick={() => setDevice(k)} title={lbl} aria-label={lbl} className={`rounded p-1.5 ${device === k ? 'bg-[var(--wf-accent)] text-white' : 'text-slate-400'}`}>
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        <div className={`mx-auto min-h-[540px] overflow-hidden rounded-2xl border border-slate-700/70 shadow-2xl transition-all ${widthClass} ${themeClass}`}>
          <div className="border-b border-current/15 px-6 py-6">
            <div className="text-[11px] uppercase tracking-widest opacity-60">{world.genre} Wiki</div>
            <h1 className="mt-1 text-2xl font-bold">{world.name}</h1>
            <p className="mt-1 text-sm opacity-75">{world.description}</p>
          </div>
          <div className="grid md:grid-cols-4">
            <nav className="border-b border-current/15 p-4 md:border-b-0 md:border-r">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider opacity-60">
                Pages ({publishedDocs.length})
              </div>
              <div className="space-y-1">
                {publishedDocs.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    className={`block w-full truncate rounded px-2 py-1 text-left text-xs ${
                      activeDoc?.id === d.id ? 'bg-cyan-500/20 font-semibold' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {d.title}
                  </button>
                ))}
              </div>
            </nav>
            <article className="p-6 md:col-span-3">
              {activeDoc ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-bold">{activeDoc.title}</h2>
                    <button type="button" onClick={() => onOpenDocument(activeDoc.id, activeDoc.title)} className="rounded border border-current/25 px-2.5 py-1 text-[11px] opacity-80 hover:opacity-100">
                      Edit Source
                    </button>
                  </div>
                  {activeDoc.summary && <p className="mt-1.5 text-sm italic opacity-75">{activeDoc.summary}</p>}
                  <div
                    className="prose prose-sm mt-5 max-w-none leading-relaxed opacity-90"
                    dangerouslySetInnerHTML={{
                      __html: wikiHtml(activeDoc.content?.body ?? ''),
                    }}
                  />
                </>
              ) : (
                <p className="text-sm opacity-60">No visible pages match the current Player/Spoiler filters.</p>
              )}
            </article>
          </div>
        </div>
      </div>
    </div>
  );
};
