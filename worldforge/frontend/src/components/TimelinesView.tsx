import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Plus, Trash2, ArrowRight } from 'lucide-react';
import { api } from '../api/client';
import type { Timeline, TimelineEvent, WorldDocument } from '../types';

interface TimelinesViewProps {
  worldId: string;
  documents: WorldDocument[];
  onOpenDocument: (docId: string, title: string) => void;
}

export const TimelinesView: React.FC<TimelinesViewProps> = ({
  worldId,
  documents,
  onOpenDocument,
}) => {
  const [timelines, setTimelines] = useState<Timeline[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'axis' | 'calendar'>('axis');
  const [newTitle, setNewTitle] = useState('');
  const [newYear, setNewYear] = useState('420');
  const [newEndYear, setNewEndYear] = useState('');
  const [newKind, setNewKind] = useState<'event' | 'era'>('event');
  const [newMonth, setNewMonth] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newDocId, setNewDocId] = useState('');
  const [newCauseId, setNewCauseId] = useState('');
  const [newTlName, setNewTlName] = useState('');

  const load = async () => {
    const list = await api.listTimelines(worldId);
    setTimelines(list);
    if (list.length > 0 && !list.some((t) => t.id === activeId)) {
      setActiveId(list[0].id);
    }
  };

  useEffect(() => {
    void load();
  }, [worldId]);

  const active = timelines.find((t) => t.id === activeId) ?? timelines[0];
  const eventMap = new Map<string, TimelineEvent>((active?.events ?? []).map((e) => [e.id, e]));
  const docMap = new Map(documents.map((d) => [d.id, d]));

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !newTitle.trim()) return;
    await api.createTimelineEvent(active.id, {
      title: newTitle.trim(),
      kind: newKind,
      start_year: Number(newYear) || 0,
      end_year: newKind === 'era' && newEndYear ? Number(newEndYear) : null,
      month_label: newMonth,
      summary: newSummary.trim(),
      linked_doc_ids: newDocId ? [newDocId] : [],
      caused_by_event_id: newCauseId || null,
      color: newKind === 'era' ? '#06b6d4' : '#f59e0b',
    });
    setNewTitle('');
    setNewSummary('');
    setNewEndYear('');
    setNewDocId('');
    setNewCauseId('');
    await load();
  };

  const handleCreateTimeline = async () => {
    if (!newTlName.trim()) return;
    const tl = await api.createTimeline(worldId, { name: newTlName.trim() });
    setNewTlName('');
    await load();
    setActiveId(tl.id);
  };

  const months = active?.calendar?.months ?? ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0b0f17]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141f] px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Clock className="h-4 w-4 text-amber-400" />
          <select
            value={active?.id ?? ''}
            onChange={(e) => setActiveId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#141a26] px-2.5 py-1 text-xs font-medium text-white"
          >
            {timelines.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <input
            type="text"
            value={newTlName}
            onChange={(e) => setNewTlName(e.target.value)}
            placeholder="New timeline…"
            className="w-32 rounded border border-slate-800 bg-[#0c111b] px-2 py-1 text-xs text-slate-200"
          />
          <button
            type="button"
            onClick={() => void handleCreateTimeline()}
            className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
          >
            + Add
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0c111b] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('axis')}
            className={`rounded-md px-2.5 py-1 ${viewMode === 'axis' ? 'bg-[var(--wf-accent)] text-white' : 'text-slate-400'}`}
          >
            Chronology
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 ${viewMode === 'calendar' ? 'bg-[var(--wf-accent)] text-white' : 'text-slate-400'}`}
          >
            <Calendar className="h-3 w-3" />
            Calendar View
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-4xl space-y-6">
          {/* Add event form */}
          {active && (
            <form onSubmit={handleAddEvent} className="grid gap-2 rounded-xl border border-slate-800 bg-[#121824] p-4 sm:grid-cols-6">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Event or Era title…"
                className="rounded border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-xs text-white sm:col-span-2"
              />
              <select value={newKind} onChange={(e) => setNewKind(e.target.value as 'event' | 'era')} className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1.5 text-xs text-slate-200">
                <option value="event">Event</option>
                <option value="era">Era Span</option>
              </select>
              <input type="number" value={newYear} onChange={(e) => setNewYear(e.target.value)} placeholder="Year" className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1.5 text-xs text-white" />
              {newKind === 'era' ? (
                <input type="number" value={newEndYear} onChange={(e) => setNewEndYear(e.target.value)} placeholder="End year" className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1.5 text-xs text-white" />
              ) : (
                <select value={newMonth} onChange={(e) => setNewMonth(e.target.value)} className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1.5 text-xs text-slate-200">
                  <option value="">Any month</option>
                  {months.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              )}
              <button type="submit" className="flex items-center justify-center gap-1 rounded bg-[var(--wf-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--wf-accent-hover)]">
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
              <input type="text" value={newSummary} onChange={(e) => setNewSummary(e.target.value)} placeholder="Summary / consequences…" className="rounded border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-xs text-slate-200 sm:col-span-2" />
              <select value={newDocId} onChange={(e) => setNewDocId(e.target.value)} className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1.5 text-xs text-slate-200 sm:col-span-2">
                <option value="">Link card (optional)…</option>
                {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
              <select value={newCauseId} onChange={(e) => setNewCauseId(e.target.value)} className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1.5 text-xs text-slate-200 sm:col-span-2">
                <option value="">Caused by event (optional)…</option>
                {active.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
              </select>
            </form>
          )}

          {!active ? (
            <p className="text-center text-sm text-slate-400">Create a timeline above to start mapping history.</p>
          ) : viewMode === 'axis' ? (
            <div className="relative space-y-4 border-l-2 border-slate-800 pl-6">
              {active.events.map((ev) => {
                const cause = ev.caused_by_event_id ? eventMap.get(ev.caused_by_event_id) : null;
                return (
                  <div key={ev.id} className="relative rounded-xl border border-slate-800 bg-[#121824] p-4">
                    <span
                      className="absolute -left-[31px] top-5 h-3.5 w-3.5 rounded-full border-2 border-[#0b0f17]"
                      style={{ backgroundColor: ev.color }}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                            {active.calendar?.era_prefix || 'YR'} {ev.start_year}
                            {ev.end_year != null ? ` – ${ev.end_year}` : ''}
                            {ev.month_label ? ` · ${ev.month_label}` : ''}
                          </span>
                          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] uppercase text-slate-400">
                            {ev.kind}
                          </span>
                          <h3 className="text-sm font-semibold text-white">{ev.title}</h3>
                        </div>
                        {ev.summary && <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{ev.summary}</p>}
                        {cause && (
                          <div className="mt-2 flex items-center gap-1 text-[11px] text-cyan-300">
                            <ArrowRight className="h-3 w-3" />
                            Caused by: <span className="font-medium">{cause.title}</span>
                          </div>
                        )}
                        {ev.linked_doc_ids.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {ev.linked_doc_ids.map((id) => {
                              const d = docMap.get(id);
                              if (!d) return null;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => onOpenDocument(d.id, d.title)}
                                  className="rounded-full border border-[var(--wf-accent-ring)] bg-[var(--wf-accent-soft)] px-2 py-0.5 text-[10px] text-white"
                                >
                                  {d.title}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteTimelineEvent(ev.id);
                          await load();
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {months.map((m) => {
                const items = active.events.filter((e) => e.month_label === m);
                return (
                  <div key={m} className="rounded-xl border border-slate-800 bg-[#121824] p-3">
                    <div className="mb-2 border-b border-slate-800 pb-1.5 text-xs font-semibold text-white">
                      {m}
                    </div>
                    {items.length === 0 ? (
                      <p className="text-[11px] text-slate-600">No events recorded.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {items.map((ev) => (
                          <div key={ev.id} className="rounded bg-slate-800/60 px-2 py-1.5 text-[11px]">
                            <div className="font-medium text-slate-100">{ev.title}</div>
                            <div className="text-slate-400">Year {ev.start_year}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
