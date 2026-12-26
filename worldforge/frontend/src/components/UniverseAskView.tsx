import React, { useState } from 'react';
import { BookOpen, Loader2, MessageSquareText, Send, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import type { AskUniverseResponse, RoutingMode } from '../types';

interface UniverseAskViewProps {
  worldId: string;
  onOpenDocument: (docId: string, title: string) => void;
  onError: (msg: string) => void;
}

const SAMPLE_QUESTIONS = [
  'Who are the main characters?',
  'What relationships exist?',
  'What events happened on the timeline?',
];

export const UniverseAskView: React.FC<UniverseAskViewProps> = ({
  worldId,
  onOpenDocument,
  onError,
}) => {
  const [question, setQuestion] = useState('');
  const [routingMode, setRoutingMode] = useState<RoutingMode>('local_first');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AskUniverseResponse | null>(null);

  const runAsk = async (q: string) => {
    const clean = q.trim();
    if (clean.length < 2) return;
    setBusy(true);
    try {
      const res = await api.askUniverse(worldId, clean, routingMode);
      setResult(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Query failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <MessageSquareText className="h-6 w-6 text-cyan-300" />
            Ask Your Universe
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Retrieves matching cards, relationships, timeline events, continuity findings, and imported chapter chunks. Never fabricates missing lore.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAsk(question);
          }}
          className="wf-glass-card space-y-3 rounded-2xl p-4"
        >
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about a character, faction, event, contradiction, or source chapter…"
            className="w-full resize-none rounded-xl border border-white/12 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[var(--wf-accent)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={routingMode}
              onChange={(e) => setRoutingMode(e.target.value as RoutingMode)}
              className="rounded-lg border border-white/12 bg-black/30 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
            >
              <option value="local_first" className="bg-[#111622]">Local First (Ollama)</option>
              <option value="cloud_first" className="bg-[#111622]">Cloud First</option>
              <option value="cheapest" className="bg-[#111622]">Cheapest Available</option>
              <option value="best_quality" className="bg-[#111622]">Best Quality</option>
            </select>
            <button
              type="submit"
              disabled={busy || question.trim().length < 2}
              className="wf-cta-btn flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Ask
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SAMPLE_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => {
                  setQuestion(sq);
                  void runAsk(sq);
                }}
                className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] text-slate-300 hover:bg-white/[0.1] hover:text-white"
              >
                {sq}
              </button>
            ))}
          </div>
        </form>

        {result && (
          <div className="space-y-4">
            <div className="wf-glass-card space-y-2 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300" /> Answer
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] ${
                    result.used_ai
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                      : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {result.used_ai
                    ? `Synthesized via ${result.provider}/${result.model}`
                    : 'Retrieval-only mode (no AI provider reachable)'}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-200">
                {result.answer}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Retrieved Source Citations ({result.sources.length})
              </h3>
              {result.sources.map((s, idx) => (
                <div
                  key={`${s.source_type}-${idx}`}
                  className="wf-glass-card flex items-start justify-between gap-3 rounded-xl p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                        [{idx + 1}]
                      </span>
                      <span className="font-semibold text-white">{s.title}</span>
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[9.5px] capitalize text-slate-400">
                        {s.epistemic_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">{s.excerpt}</p>
                  </div>
                  {s.doc_id && (
                    <button
                      type="button"
                      onClick={() => onOpenDocument(s.doc_id!, s.title)}
                      className="wf-glass-btn flex shrink-0 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10.5px] text-slate-200 hover:bg-white/[0.12]"
                    >
                      <BookOpen className="h-3 w-3" /> Open
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
