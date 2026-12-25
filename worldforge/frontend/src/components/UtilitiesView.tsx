import React, { useEffect, useState } from 'react';
import {
  BookOpenText,
  CheckSquare,
  Feather,
  Image,
  Languages,
  ListChecks,
  MessageSquareQuote,
  Newspaper,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Video,
  Wand2,
  Dices,
} from 'lucide-react';
import { api } from '../api/client';
import type { ToolRecord, WorldDocument } from '../types';

type UtilTab =
  | 'story'
  | 'dialogue'
  | 'dictionary'
  | 'todo'
  | 'plot_thread'
  | 'knowledge'
  | 'retcon'
  | 'names'
  | 'heraldry'
  | 'brainstorm'
  | 'letter'
  | 'asset'
  | 'embed';

const UTIL_TABS: { id: UtilTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'story', label: 'Story Studio', icon: Feather },
  { id: 'dialogue', label: 'Dialogue', icon: MessageSquareQuote },
  { id: 'dictionary', label: 'Dictionary', icon: Languages },
  { id: 'todo', label: 'To-Do', icon: CheckSquare },
  { id: 'plot_thread', label: 'Plot Threads', icon: ListChecks },
  { id: 'knowledge', label: 'Who Knows What', icon: BookOpenText },
  { id: 'retcon', label: 'Retcon Log', icon: RotateCcw },
  { id: 'names', label: 'Name Generator', icon: Dices },
  { id: 'heraldry', label: 'Coat of Arms', icon: Shield },
  { id: 'brainstorm', label: 'Brainstorm', icon: Sparkles },
  { id: 'letter', label: 'Letters / Press', icon: Newspaper },
  { id: 'asset', label: 'Media Library', icon: Image },
  { id: 'embed', label: 'Embeds / Links', icon: Video },
];

const FIRST_SYL = ['Ka', 'Or', 'Ve', 'Ly', 'Sol', 'Thal', 'Mir', 'Cor', 'Zan', 'Ren', 'Aes', 'Nyx'];
const LAST_SYL = ['en', 'is', 'ar', 'os', 'ia', 'un', 'el', 'or', 'va', 'yn', 'eth', 'ix'];
const PLACE_PRE = ['Kestrel', 'Amber', 'Hollow', 'Glass', 'Silver', 'Iron', 'Drift', 'High', 'Salt', 'Star'];
const PLACE_SUF = ['Dock', 'Spire', 'Reach', 'Harbor', 'Gate', 'Bastion', 'Crossing', 'Keep', 'Market', 'Observatory'];

export const UtilitiesView: React.FC<{
  worldId: string;
  documents: WorldDocument[];
  onCreateCardFromUtility: (title: string, docType: string, body: string) => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ worldId, documents, onCreateCardFromUtility, onNotify }) => {
  const [tab, setTab] = useState<UtilTab>('story');
  const [records, setRecords] = useState<ToolRecord[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [extraA, setExtraA] = useState('');
  const [extraB, setExtraB] = useState('');
  const [generatedNames, setGeneratedNames] = useState<string[]>([]);

  // Heraldry state
  const [shieldBg, setShieldBg] = useState('#1e3a5f');
  const [shieldAccent, setShieldAccent] = useState('#f59e0b');
  const [shieldPattern, setShieldPattern] = useState<'solid' | 'halved' | 'chevron'>('chevron');
  const [shieldEmblem, setShieldEmblem] = useState('★');
  const [motto, setMotto] = useState('Hold the Ring');

  const isRecordKind = !['names', 'heraldry', 'brainstorm'].includes(tab);

  const load = async () => {
    if (!isRecordKind) return;
    const list = await api.listToolRecords(worldId, tab);
    setRecords(list);
  };

  useEffect(() => {
    setTitle('');
    setBody('');
    setExtraA('');
    setExtraB('');
    void load();
  }, [worldId, tab]);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const dataMap: Record<string, Record<string, unknown>> = {
      story: { status: extraA || 'Draft', pov: extraB, body },
      dialogue: { lines: [{ speaker: extraA || 'Speaker A', text: body }] },
      dictionary: { pronunciation: extraA, part_of_speech: extraB || 'noun', meaning: body },
      todo: { done: false, priority: extraA || 'Medium' },
      plot_thread: { status: extraA || 'Open', stakes: extraB || 'Medium', notes: body },
      knowledge: { knows: extraA.split(',').map((s) => s.trim()).filter(Boolean), unaware: extraB.split(',').map((s) => s.trim()).filter(Boolean) },
      retcon: { date: extraA || 'Current', reason: body },
      letter: { style: extraA || 'letter', from: extraB, body },
      asset: { url: extraA, kind: extraB || 'image', notes: body },
      embed: { url: extraA, provider: extraB || 'Web', notes: body },
    };
    await api.createToolRecord(worldId, {
      tool_kind: tab,
      title: title.trim(),
      data: dataMap[tab] ?? { body },
    });
    setTitle('');
    setBody('');
    setExtraA('');
    setExtraB('');
    await load();
    onNotify('Saved.');
  };

  const generateNames = (kind: 'person' | 'place') => {
    const out: string[] = [];
    for (let i = 0; i < 8; i++) {
      if (kind === 'person') {
        const a = FIRST_SYL[Math.floor(Math.random() * FIRST_SYL.length)];
        const b = LAST_SYL[Math.floor(Math.random() * LAST_SYL.length)];
        const c = FIRST_SYL[Math.floor(Math.random() * FIRST_SYL.length)];
        const d = LAST_SYL[Math.floor(Math.random() * LAST_SYL.length)];
        out.push(`${a}${b} ${c}${d}`);
      } else {
        out.push(`${PLACE_PRE[Math.floor(Math.random() * PLACE_PRE.length)]} ${PLACE_SUF[Math.floor(Math.random() * PLACE_SUF.length)]}`);
      }
    }
    setGeneratedNames(out);
  };

  const saveHeraldry = async () => {
    await api.createToolRecord(worldId, {
      tool_kind: 'asset',
      title: `Heraldry: ${motto || 'Crest'}`,
      data: { kind: 'heraldry', shieldBg, shieldAccent, shieldPattern, shieldEmblem, motto },
    });
    onNotify('Saved coat of arms to Media Library.');
  };

  const BRAINSTORM_PROMPTS = [
    'What taboo breaks polite society faster than a crime?',
    'Who secretly repairs the thing everyone assumes is magical or automatic?',
    'What shortage is quietly pushing two allies toward conflict?',
    'Which landmark looks completely different at night or during a storm?',
  ];

  return (
    <div className="flex h-full overflow-hidden bg-[#0b0f17]">
      <nav className="w-48 shrink-0 space-y-0.5 overflow-y-auto border-r border-slate-800 bg-[#0f141f] p-2">
        {UTIL_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                tab === t.id ? 'bg-[var(--wf-accent-soft)] text-white' : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-5">
          <h2 className="text-lg font-semibold text-white">
            {UTIL_TABS.find((t) => t.id === tab)?.label}
          </h2>

          {tab === 'names' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <button type="button" onClick={() => generateNames('person')} className="flex items-center gap-1.5 rounded-lg bg-[var(--wf-accent)] px-4 py-2 text-xs font-medium text-white">
                  <Wand2 className="h-3.5 w-3.5" /> Generate Character Names
                </button>
                <button type="button" onClick={() => generateNames('place')} className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200">
                  Generate Place Names
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {generatedNames.map((n) => (
                  <div key={n} className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#121824] px-3 py-2.5 text-sm text-white">
                    <span>{n}</span>
                    <button
                      type="button"
                      onClick={() => void onCreateCardFromUtility(n, n.includes('Dock') || n.includes('Spire') || n.includes('Gate') ? 'location' : 'character', '')}
                      className="rounded border border-slate-700 px-2 py-0.5 text-[10px] text-[var(--wf-accent-hover)] hover:bg-slate-800"
                    >
                      + Create Card
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'heraldry' && (
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#121824] p-8">
                <svg viewBox="0 0 120 140" className="h-48 w-44 drop-shadow-xl">
                  <defs>
                    <clipPath id="shieldClip">
                      <path d="M12,12 H108 V66 C108,104 60,130 60,130 C60,130 12,104 12,66 Z" />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#shieldClip)">
                    <rect width="120" height="140" fill={shieldBg} />
                    {shieldPattern === 'halved' && <rect x="60" width="60" height="140" fill={shieldAccent} />}
                    {shieldPattern === 'chevron' && <polygon points="0,85 60,40 120,85 120,105 60,60 0,105" fill={shieldAccent} />}
                    <text x="60" y="68" fontSize="34" textAnchor="middle" fill="#ffffff">{shieldEmblem}</text>
                  </g>
                  <path d="M12,12 H108 V66 C108,104 60,130 60,130 C60,130 12,104 12,66 Z" fill="none" stroke={shieldAccent} strokeWidth="5" />
                </svg>
                <div className="mt-3 text-xs font-semibold uppercase tracking-widest text-slate-300">{motto}</div>
              </div>
              <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#121824] p-5 text-xs">
                <label className="block space-y-1">
                  <span className="text-slate-400">Primary Field Color</span>
                  <input type="color" value={shieldBg} onChange={(e) => setShieldBg(e.target.value)} className="h-8 w-full rounded bg-transparent" />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-400">Accent / Charge Color</span>
                  <input type="color" value={shieldAccent} onChange={(e) => setShieldAccent(e.target.value)} className="h-8 w-full rounded bg-transparent" />
                </label>
                <select value={shieldPattern} onChange={(e) => setShieldPattern(e.target.value as typeof shieldPattern)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-white">
                  <option value="solid">Solid</option>
                  <option value="halved">Per Pale (Halved)</option>
                  <option value="chevron">Chevron</option>
                </select>
                <select value={shieldEmblem} onChange={(e) => setShieldEmblem(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-white">
                  {['★', '⚔', '◈', '☾', '☀', '⚓', '❖', '⚜'].map((em) => <option key={em} value={em}>{em}</option>)}
                </select>
                <input value={motto} onChange={(e) => setMotto(e.target.value)} placeholder="House motto…" className="w-full rounded border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-white" />
                <button type="button" onClick={() => void saveHeraldry()} className="w-full rounded-lg bg-[var(--wf-accent)] py-2 font-medium text-white">
                  Save to Media Library
                </button>
              </div>
            </div>
          )}

          {tab === 'brainstorm' && (
            <div className="space-y-4">
              {BRAINSTORM_PROMPTS.map((q) => (
                <div key={q} className="rounded-xl border border-slate-800 bg-[#121824] p-4">
                  <div className="text-sm font-medium text-white">{q}</div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      placeholder="Jot your answer and turn it into a Lore card…"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                          const ans = e.currentTarget.value.trim();
                          void onCreateCardFromUtility(q.slice(0, 48), 'lore', `<p><strong>Prompt:</strong> ${q}</p><p>${ans}</p>`);
                          e.currentTarget.value = '';
                        }
                      }}
                      className="flex-1 rounded border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-[var(--wf-accent)]"
                    />
                  </div>
                </div>
              ))}
              <p className="text-xs text-slate-500">Press Enter on any prompt to create a new Lore card directly inside this world ({documents.length} cards).</p>
            </div>
          )}

          {isRecordKind && (
            <>
              <form onSubmit={handleAddRecord} className="space-y-2 rounded-xl border border-slate-800 bg-[#121824] p-4 text-xs">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={tab === 'dictionary' ? 'Word (e.g., Velkhar)' : tab === 'todo' ? 'Task title…' : 'Title…'}
                  className="w-full rounded border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-white outline-none focus:border-[var(--wf-accent)]"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={extraA}
                    onChange={(e) => setExtraA(e.target.value)}
                    placeholder={
                      tab === 'dictionary' ? 'Pronunciation' :
                      tab === 'knowledge' ? 'Who knows (comma-sep)' :
                      tab === 'asset' || tab === 'embed' ? 'URL (image, YouTube, Spotify, etc.)' :
                      tab === 'letter' ? 'Style: letter or newspaper' :
                      tab === 'todo' ? 'Priority (Low/Medium/High)' : 'Status / Date / Speaker'
                    }
                    className="rounded border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-slate-200"
                  />
                  <input
                    value={extraB}
                    onChange={(e) => setExtraB(e.target.value)}
                    placeholder={
                      tab === 'dictionary' ? 'Part of speech' :
                      tab === 'knowledge' ? 'Who is unaware (comma-sep)' :
                      tab === 'story' ? 'POV character' : 'Optional detail'
                    }
                    className="rounded border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-slate-200"
                  />
                </div>
                {tab !== 'todo' && (
                  <textarea
                    rows={3}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={tab === 'dictionary' ? 'Meaning & example usage…' : 'Content / notes…'}
                    className="w-full resize-y rounded border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-slate-200"
                  />
                )}
                <button type="submit" className="flex items-center gap-1 rounded bg-[var(--wf-accent)] px-3.5 py-1.5 font-medium text-white hover:bg-[var(--wf-accent-hover)]">
                  <Plus className="h-3.5 w-3.5" /> Add Entry
                </button>
              </form>

              <div className="space-y-2.5">
                {records.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No entries yet.</p>
                ) : (
                  records.map((rec) => {
                    const isLetter = tab === 'letter';
                    const isDone = tab === 'todo' && Boolean(rec.data?.done);
                    return (
                      <div
                        key={rec.id}
                        className={`rounded-xl border p-4 text-xs ${
                          isLetter ? 'border-amber-700/40 bg-[#f1e5cb] font-serif text-[#2c2114]' : 'border-slate-800 bg-[#121824] text-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              {tab === 'todo' && (
                                <input
                                  type="checkbox"
                                  checked={isDone}
                                  onChange={async () => {
                                    await api.updateToolRecord(rec.id, { data: { done: !isDone } });
                                    await load();
                                  }}
                                  className="accent-[var(--wf-accent)]"
                                />
                              )}
                              <span className={`text-sm font-semibold ${isDone ? 'line-through opacity-50' : ''}`}>
                                {rec.title}
                              </span>
                            </div>
                            <div className="mt-1 whitespace-pre-wrap leading-relaxed opacity-85">
                              {Object.entries(rec.data ?? {})
                                .filter(([k, v]) => v && k !== 'done' && k !== 'lines')
                                .map(([k, v]) => (
                                  <div key={k}>
                                    <strong className="capitalize opacity-70">{k.replace(/_/g, ' ')}:</strong>{' '}
                                    {Array.isArray(v) ? v.join(', ') : String(v)}
                                  </div>
                                ))}
                              {Array.isArray(rec.data?.lines) &&
                                (rec.data.lines as { speaker: string; text: string }[]).map((ln, i) => (
                                  <div key={i} className="mt-1">
                                    <strong className="text-[var(--wf-accent-hover)]">{ln.speaker}:</strong> “{ln.text}”
                                  </div>
                                ))}
                              {tab === 'asset' && typeof rec.data?.url === 'string' && rec.data.url.startsWith('http') && (
                                <img src={rec.data.url} alt={rec.title} className="mt-2 max-h-40 rounded-lg border border-slate-700 object-cover" />
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteToolRecord(rec.id);
                              await load();
                            }}
                            className="rounded p-1 opacity-60 hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
