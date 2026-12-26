import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { api } from '../api/client';
import type { ContinuityIssue } from '../types';

interface ContinuityReviewViewProps {
  worldId: string;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const TIERS: { id: string; label: string; badge: string }[] = [
  { id: '', label: 'All Findings', badge: 'border-white/15 bg-white/[0.06] text-slate-200' },
  { id: 'confirmed_contradiction', label: 'Confirmed', badge: 'border-rose-400/40 bg-rose-500/15 text-rose-200' },
  { id: 'possible_contradiction', label: 'Possible', badge: 'border-amber-400/40 bg-amber-500/15 text-amber-200' },
  { id: 'unresolved_mystery', label: 'Mystery', badge: 'border-violet-400/40 bg-violet-500/15 text-violet-200' },
  { id: 'intentional_ambiguity', label: 'Intentional', badge: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200' },
  { id: 'insufficient_information', label: 'Needs Info', badge: 'border-slate-400/35 bg-slate-500/15 text-slate-300' },
];

export const ContinuityReviewView: React.FC<ContinuityReviewViewProps> = ({
  worldId,
  onNotify,
  onError,
}) => {
  const [issues, setIssues] = useState<ContinuityIssue[]>([]);
  const [tier, setTier] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setIssues(await api.listContinuityIssues(worldId, tier || undefined));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load continuity findings.');
    } finally {
      setLoading(false);
    }
  }, [worldId, tier, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (issueId: string, reviewStatus: ContinuityIssue['review_status']) => {
    try {
      await api.updateContinuityIssue(issueId, { review_status: reviewStatus });
      setIssues((prev) =>
        prev.map((i) => (i.id === issueId ? { ...i, review_status: reviewStatus } : i))
      );
      onNotify(`Marked finding as ${reviewStatus}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update finding.');
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
              <ShieldAlert className="h-6 w-6 text-amber-300" />
              Continuity & Canon Review
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              WorldForge never silently overwrites canon. Review contradictions, unreliable narrators, resurrections, and unresolved mysteries with full source evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="wf-glass-btn flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.1]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {/* 5-tier filter chips */}
        <div className="flex flex-wrap gap-2">
          {TIERS.map((t) => (
            <button
              key={t.id || 'all'}
              type="button"
              onClick={() => setTier(t.id)}
              className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                tier === t.id ? t.badge : 'border-white/10 bg-black/20 text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Findings List */}
        {loading ? (
          <div className="wf-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
            Loading continuity findings…
          </div>
        ) : issues.length === 0 ? (
          <div className="wf-glass-card rounded-2xl p-10 text-center text-xs text-slate-400">
            No continuity findings in this filter yet. Run a Story Import job to analyze chapters against established canon.
          </div>
        ) : (
          <div className="space-y-3">
            {issues.map((issue) => {
              const tierMeta = TIERS.find((t) => t.id === issue.classification) ?? TIERS[0];
              return (
                <div key={issue.id} className="wf-glass-card space-y-3 rounded-2xl p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${tierMeta.badge}`}>
                        {issue.classification.replace(/_/g, ' ')}
                      </span>
                      <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                        {Math.round((issue.confidence ?? 0) * 100)}% conf
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] capitalize text-slate-300">
                        {issue.review_status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void setStatus(issue.id, 'accepted')}
                        className="wf-glass-btn flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] text-emerald-200 hover:bg-emerald-500/20"
                      >
                        <Check className="h-3 w-3" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void setStatus(issue.id, 'intentional')}
                        className="wf-glass-btn flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10.5px] text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <Eye className="h-3 w-3" /> Intentional
                      </button>
                      <button
                        type="button"
                        onClick={() => void setStatus(issue.id, 'dismissed')}
                        className="wf-glass-btn flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10.5px] text-slate-300 hover:bg-white/[0.12]"
                      >
                        <X className="h-3 w-3" /> Dismiss
                      </button>
                    </div>
                  </div>

                  <p className="text-[13px] leading-relaxed text-slate-100">{issue.description}</p>

                  {issue.evidence.length > 0 && (
                    <div className="space-y-1 rounded-xl border border-white/[0.08] bg-black/25 p-3 text-[11px] text-slate-300">
                      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                        Source Evidence
                      </div>
                      {issue.evidence.map((ev, idx) => (
                        <div key={idx}>
                          {ev.file && <span className="font-medium text-cyan-300">{ev.file}</span>}
                          {ev.page && <span className="text-slate-500"> ({ev.page})</span>}
                          {ev.quote && <span className="ml-1.5 italic text-slate-300">“{ev.quote}”</span>}
                          {ev.quotes?.map((q, qi) => (
                            <div key={qi} className="mt-0.5 italic text-slate-300">
                              “{q}”
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {issue.suggested_resolution && (
                    <div className="text-[11px] text-slate-400">
                      <span className="font-medium text-slate-300">Suggested check:</span>{' '}
                      {issue.suggested_resolution}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
