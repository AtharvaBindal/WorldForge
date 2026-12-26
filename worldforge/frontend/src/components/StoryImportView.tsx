import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  StepForward,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  ImportJob,
  IntelligencePassDef,
  RoutingMode,
  WorkspaceToolKind,
} from '../types';

interface StoryImportViewProps {
  worldId: string;
  onWorldUpdated: () => Promise<void>;
  onOpenTool: (tool: WorkspaceToolKind, title: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const DOC_KINDS = [
  'chapter',
  'side_story',
  'character_profile',
  'faction',
  'location',
  'timeline',
  'chapter_bible',
  'world_structure',
  'historical_record',
  'lore',
  'unclassified',
];

const ROUTING_MODES: { id: RoutingMode; label: string }[] = [
  { id: 'local_first', label: 'Local First (Ollama)' },
  { id: 'cloud_first', label: 'Cloud First' },
  { id: 'cheapest', label: 'Cheapest Available' },
  { id: 'best_quality', label: 'Best Quality' },
  { id: 'automatic', label: 'Automatic' },
];

const STATUS_BADGE: Record<string, string> = {
  awaiting_confirmation: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
  queued: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  processing: 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200',
  paused: 'border-orange-400/35 bg-orange-500/15 text-orange-200',
  completed: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  failed: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  cancelled: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
};

export const StoryImportView: React.FC<StoryImportViewProps> = ({
  worldId,
  onWorldUpdated,
  onOpenTool,
  onNotify,
  onError,
}) => {
  const [passes, setPasses] = useState<IntelligencePassDef[]>([]);
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<ImportJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [autoMode, setAutoMode] = useState(false);
  const [routingMode, setRoutingMode] = useState<RoutingMode>('local_first');
  const [maxCost, setMaxCost] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const loadJobs = useCallback(async () => {
    try {
      const [pDefs, jList] = await Promise.all([
        api.listIntelligencePasses(),
        api.listImportJobs(worldId),
      ]);
      setPasses(pDefs);
      setJobs(jList);
      setSelectedJobId((cur) => cur ?? jList[0]?.id ?? null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load import jobs.');
    } finally {
      setLoading(false);
    }
  }, [worldId, onError]);

  const loadJobDetail = useCallback(async (jobId: string) => {
    try {
      const detail = await api.getImportJob(jobId);
      setSelectedJob(detail);
      setJobs((prev) => prev.map((j) => (j.id === detail.id ? { ...j, ...detail } : j)));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load job details.');
    }
  }, [onError]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (selectedJobId) void loadJobDetail(selectedJobId);
    else setSelectedJob(null);
  }, [selectedJobId, loadJobDetail]);

  // Poll while active job is running or queued
  useEffect(() => {
    if (!selectedJob) return;
    if (selectedJob.status !== 'processing' && selectedJob.status !== 'queued') return;
    const t = window.setInterval(() => {
      void loadJobDetail(selectedJob.id);
    }, 3000);
    return () => window.clearInterval(t);
  }, [selectedJob, loadJobDetail]);

  const handleUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      onError('Please upload a .zip archive containing your story files.');
      return;
    }
    setUploading(true);
    try {
      const parsedCost = maxCost.trim() ? Number(maxCost.trim()) : null;
      const created = await api.uploadStoryZip(worldId, file, {
        auto_mode: autoMode,
        routing_mode: routingMode,
        max_cost_usd: parsedCost !== null && !Number.isNaN(parsedCost) ? parsedCost : null,
      });
      setJobs((prev) => [created, ...prev]);
      setSelectedJobId(created.id);
      setSelectedJob(created);
      onNotify(`Archive scanned: ${created.total_chapters} unique document(s) ready.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'ZIP upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleControl = async (action: 'start' | 'pause' | 'resume' | 'cancel' | 'retry') => {
    if (!selectedJob) return;
    setBusyAction(true);
    try {
      const updated = await api.controlImportJob(selectedJob.id, action);
      setSelectedJob(updated);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? { ...j, ...updated } : j)));
      onNotify(`Job ${action} -> ${updated.status}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to ${action} job.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRunNext = async () => {
    if (!selectedJob) return;
    setBusyAction(true);
    try {
      const updated = await api.runNextImportChapter(selectedJob.id);
      setSelectedJob(updated);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? { ...j, ...updated } : j)));
      if (updated.status === 'paused' && updated.error_message) {
        onError(updated.error_message);
      } else {
        await onWorldUpdated();
        onNotify(`Processed step -> job status: ${updated.status}.`);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to run next chapter.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleManifestKind = async (itemId: string, docKind: string) => {
    if (!selectedJob) return;
    try {
      await api.patchManifestItem(selectedJob.id, itemId, { doc_kind: docKind });
      await loadJobDetail(selectedJob.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update document type.');
    }
  };

  const handleManifestOrder = async (itemId: string, val: string) => {
    if (!selectedJob) return;
    const num = val.trim() === '' ? null : Number(val);
    if (num !== null && Number.isNaN(num)) return;
    try {
      await api.patchManifestItem(selectedJob.id, itemId, { reading_order_index: num });
      await loadJobDetail(selectedJob.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update reading order.');
    }
  };

  const progressPct =
    selectedJob && selectedJob.total_chapters > 0
      ? Math.min(100, Math.round((selectedJob.completed_chapters / selectedJob.total_chapters) * 100))
      : 0;

  return (
    <div className="h-full overflow-y-auto px-5 py-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                <Sparkles className="h-3 w-3" /> Autonomous Story Intelligence
              </span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
              Story Import Center
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Upload a universe ZIP (PDF, DOCX, TXT, MD, RTF, HTML) or receive chapters from WorldForge Bridge. All imports run the established 7-pass pipeline.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenTool('continuity', 'Continuity Review')}
              className="wf-glass-btn rounded-xl border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.1]"
            >
              Continuity Review
            </button>
            <button
              type="button"
              onClick={() => void loadJobs()}
              className="wf-glass-btn flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.1]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* Upload card */}
        <div className="wf-glass-card rounded-2xl p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleUpload(f);
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-7 text-center transition ${
              dragActive
                ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]'
                : 'border-white/15 bg-black/20 hover:border-white/30'
            }`}
          >
            {uploading ? (
              <Loader2 className="h-8 w-8 animate-spin text-[var(--wf-accent-hover)]" />
            ) : (
              <UploadCloud className="h-8 w-8 text-cyan-300" />
            )}
            <p className="mt-2.5 text-sm font-medium text-white">
              {uploading ? 'Scanning archive & building reading-order manifest…' : 'Drop your universe .zip archive here'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Nested folders supported · ZIP-bomb & path-traversal protected · Binary .doc flagged safely
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="wf-cta-btn mt-3.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
            >
              Browse .ZIP File
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={autoMode}
                onChange={(e) => setAutoMode(e.target.checked)}
                className="accent-[var(--wf-accent)]"
              />
              Auto-queue immediately (skip manifest pause)
            </label>

            <label className="flex items-center gap-2 text-slate-300">
              <span>Routing:</span>
              <select
                value={routingMode}
                onChange={(e) => setRoutingMode(e.target.value as RoutingMode)}
                className="rounded-lg border border-white/12 bg-black/30 px-2 py-1 text-xs text-slate-100 outline-none"
              >
                {ROUTING_MODES.map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#111622]">
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-slate-300">
              <span>Max cost (USD):</span>
              <input
                type="number"
                step="0.10"
                min="0"
                value={maxCost}
                onChange={(e) => setMaxCost(e.target.value)}
                placeholder="No cap"
                className="w-24 rounded-lg border border-white/12 bg-black/30 px-2 py-1 text-xs text-slate-100 outline-none"
              />
            </label>
          </div>
        </div>

        {/* Unified Jobs + Detail */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Job Queue List */}
          <div className="lg:col-span-4">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Import Jobs (ZIP & Bridge)
            </h2>
            <div className="wf-glass-card divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
              {loading ? (
                <div className="p-6 text-center text-xs text-slate-400">Loading jobs…</div>
              ) : jobs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No import jobs yet. Upload a ZIP archive above to begin.
                </div>
              ) : (
                jobs.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setSelectedJobId(j.id)}
                    className={`w-full px-4 py-3 text-left transition ${
                      selectedJobId === j.id ? 'bg-[var(--wf-accent-soft)]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-white">
                        <FileArchive className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                        <span className="truncate">{j.archive_filename}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-medium capitalize ${
                          STATUS_BADGE[j.status] ?? 'border-white/15 text-slate-300'
                        }`}
                      >
                        {j.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10.5px] text-slate-400">
                      <span>
                        {j.completed_chapters}/{j.total_chapters} done
                        {j.failed_chapters > 0 ? ` · ${j.failed_chapters} failed` : ''}
                      </span>
                      <span>${(j.estimated_cost_usd || 0).toFixed(4)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Active Job Dashboard */}
          <div className="space-y-4 lg:col-span-8">
            {!selectedJob ? (
              <div className="wf-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
                Select an import job to inspect its reading-order manifest, 7-pass progress, and activity log.
              </div>
            ) : (
              <>
                <div className="wf-glass-card space-y-4 rounded-2xl p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-white">{selectedJob.archive_filename}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            STATUS_BADGE[selectedJob.status] ?? 'border-white/15 text-slate-300'
                          }`}
                        >
                          {selectedJob.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Stage: <span className="text-slate-200">{selectedJob.current_stage}</span> · Routing:{' '}
                        <span className="text-slate-200">{selectedJob.routing_mode}</span> · Est. cost:{' '}
                        <span className="font-mono text-emerald-300">
                          ${(selectedJob.estimated_cost_usd || 0).toFixed(4)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedJob.status === 'awaiting_confirmation' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleControl('start')}
                          className="wf-cta-btn flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
                        >
                          <Play className="h-3 w-3" /> Approve & Queue
                        </button>
                      )}
                      {(selectedJob.status === 'queued' || selectedJob.status === 'processing') && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleRunNext()}
                          className="wf-cta-btn flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
                          title="Run the 7-pass pipeline on the next pending document right now"
                        >
                          {busyAction ? <Loader2 className="h-3 w-3 animate-spin" /> : <StepForward className="h-3 w-3" />}
                          Run Next Chapter
                        </button>
                      )}
                      {selectedJob.status === 'queued' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleControl('pause')}
                          className="wf-glass-btn flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-[11px] text-slate-200"
                        >
                          <Pause className="h-3 w-3" /> Pause
                        </button>
                      )}
                      {selectedJob.status === 'paused' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleControl('resume')}
                          className="wf-cta-btn flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
                        >
                          <Play className="h-3 w-3" /> Resume
                        </button>
                      )}
                      {selectedJob.status === 'failed' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleControl('retry')}
                          className="wf-cta-btn flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
                        >
                          <RotateCcw className="h-3 w-3" /> Retry Failed
                        </button>
                      )}
                      {!['completed', 'cancelled'].includes(selectedJob.status) && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleControl('cancel')}
                          className="wf-glass-btn flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
                        >
                          <XCircle className="h-3 w-3" /> Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Real backend progress bar */}
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {selectedJob.completed_chapters} of {selectedJob.total_chapters} chapter(s) exported
                      </span>
                      <span className="font-mono text-white">{progressPct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--wf-accent)] to-cyan-400 transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Exact Established 7-Pass Strip */}
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                    {passes.map((p) => {
                      const active = selectedJob.current_pass === p.number && selectedJob.status === 'processing';
                      const doneForCurrent =
                        selectedJob.pass_runs?.some(
                          (r) => r.pass_number === p.number && r.status === 'completed'
                        ) ?? false;
                      return (
                        <div
                          key={p.key}
                          title={p.description}
                          className={`rounded-xl border px-2 py-1.5 text-center ${
                            active
                              ? 'border-indigo-400 bg-indigo-500/20 text-white'
                              : doneForCurrent
                                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                                : 'border-white/10 bg-black/20 text-slate-400'
                          }`}
                        >
                          <div className="text-[9px] font-semibold uppercase opacity-75">Pass {p.number}</div>
                          <div className="truncate text-[10.5px] font-medium">{p.label}</div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedJob.error_message && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{selectedJob.error_message}</span>
                    </div>
                  )}
                </div>

                {/* Manifest Table */}
                {selectedJob.manifest && selectedJob.manifest.length > 0 && (
                  <div className="wf-glass-card overflow-hidden rounded-2xl">
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Organization Manifest ({selectedJob.manifest.length} files)
                      </h4>
                      <span className="text-[10px] text-slate-500">
                        Reading Order is kept separate from In-Universe Chronology
                      </span>
                    </div>
                    <div className="max-h-72 overflow-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-white/[0.03] text-[10px] uppercase text-slate-400">
                          <tr>
                            <th className="px-3 py-2">Order</th>
                            <th className="px-3 py-2">File</th>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Chronology</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {selectedJob.manifest.map((item) => (
                            <tr key={item.id} className="hover:bg-white/[0.03]">
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  defaultValue={item.reading_order_index ?? ''}
                                  onBlur={(e) => void handleManifestOrder(item.id, e.target.value)}
                                  className="w-14 rounded border border-white/10 bg-black/30 px-1.5 py-0.5 text-[11px] text-white outline-none"
                                  placeholder="—"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <div className="font-medium text-slate-200">{item.filename}</div>
                                <div className="text-[10px] text-slate-500">
                                  {item.source_path} · {item.word_count.toLocaleString()}w
                                </div>
                                {item.order_uncertainty_note && (
                                  <div className="mt-0.5 text-[10px] text-amber-300/90">
                                    ⚠ {item.order_uncertainty_note}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  value={item.doc_kind}
                                  onChange={(e) => void handleManifestKind(item.id, e.target.value)}
                                  className="rounded border border-white/10 bg-black/30 px-1.5 py-0.5 text-[10.5px] text-slate-200 outline-none"
                                >
                                  {DOC_KINDS.map((k) => (
                                    <option key={k} value={k} className="bg-[#111622]">
                                      {k.replace(/_/g, ' ')}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2 text-slate-400">
                                {item.chronology_hint || '—'}
                              </td>
                              <td className="px-3 py-2">
                                {item.is_duplicate_of ? (
                                  <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] text-slate-300">
                                    Duplicate
                                  </span>
                                ) : item.status === 'completed' ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-300">
                                    <CheckCircle2 className="h-3 w-3" /> Done
                                  </span>
                                ) : (
                                  <span className="capitalize text-slate-400">{item.status}</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Activity Log */}
                <div className="wf-glass-card rounded-2xl p-4">
                  <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Activity Log
                  </h4>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto font-mono text-[10.5px]">
                    {(selectedJob.activity_log ?? []).length === 0 ? (
                      <div className="text-slate-500">No events recorded yet.</div>
                    ) : (
                      [...(selectedJob.activity_log ?? [])].reverse().map((ev, i) => (
                        <div key={`${ev.ts}-${i}`} className="flex gap-2 text-slate-300">
                          <span className="shrink-0 text-slate-500">
                            {new Date(ev.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </span>
                          <span>{ev.msg}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
