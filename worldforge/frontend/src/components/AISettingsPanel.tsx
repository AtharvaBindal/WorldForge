import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { api } from '../api/client';
import type { AIProviderConfigItem, AIUsageSummary, OllamaStatus } from '../types';

const PROVIDERS = ['ollama', 'openai', 'gemini', 'anthropic', 'openrouter'];

export const AISettingsPanel: React.FC = () => {
  const [ollamaUrl, setOllamaUrl] = useState('http://127.0.0.1:11434');
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);

  const [providers, setProviders] = useState<AIProviderConfigItem[]>([]);
  const [usage, setUsage] = useState<AIUsageSummary | null>(null);

  const [newKeyProvider, setNewKeyProvider] = useState('openai');
  const [newKeyLabel, setNewKeyLabel] = useState('Primary Key');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [preferredModels, setPreferredModels] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [pList, uSum] = await Promise.all([api.listAIProviders(), api.getAIUsage()]);
      setProviders(pList);
      setUsage(uSum);
      const modelMap: Record<string, string> = {};
      for (const p of pList) modelMap[p.provider_name] = p.preferred_model;
      setPreferredModels(modelMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load AI settings.');
    }
  }, []);

  const checkOllama = useCallback(async (url?: string) => {
    setCheckingOllama(true);
    try {
      const status = await api.getOllamaStatus(url ?? ollamaUrl);
      setOllama(status);
    } catch (err) {
      setOllama({
        endpoint: url ?? ollamaUrl,
        reachable: false,
        models: [],
        note: err instanceof Error ? err.message : 'Could not check Ollama.',
      });
    } finally {
      setCheckingOllama(false);
    }
  }, [ollamaUrl]);

  useEffect(() => {
    void loadAll();
    void checkOllama();
  }, [loadAll, checkOllama]);

  const handleSaveProvider = async (name: string, enabled: boolean, priority = 10) => {
    setError('');
    setNotice('');
    try {
      await api.upsertAIProvider({
        provider_name: name,
        enabled,
        priority,
        endpoint_url: name === 'ollama' ? ollamaUrl : '',
        preferred_model: preferredModels[name] ?? '',
        is_local: name === 'ollama',
      });
      setNotice(`Saved ${name} settings.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save provider.');
    }
  };

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newKeyValue.trim().length < 4) return;
    setError('');
    setNotice('');
    try {
      await api.addAIKey({
        provider_name: newKeyProvider,
        label: newKeyLabel.trim() || 'Default Key',
        api_key: newKeyValue.trim(),
      });
      setNewKeyValue('');
      setNotice(`Encrypted & saved ${newKeyProvider} key.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store API key.');
    }
  };

  const handleDeleteKey = async (keyId: string) => {
    try {
      await api.deleteAIKey(keyId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove key.');
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-emerald-200">
          {notice}
        </div>
      )}

      {/* Local Ollama Connector */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-slate-100">
            <Cpu className="h-4 w-4 text-cyan-300" />
            Local Ollama Connector (Optional)
          </div>
          {ollama && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                ollama.reachable
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
              }`}
            >
              {ollama.reachable ? <CheckCircle2 className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {ollama.reachable ? 'Connected' : 'Offline'}
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={ollamaUrl}
            onChange={(e) => setOllamaUrl(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-slate-100 outline-none focus:border-[var(--wf-accent)]"
          />
          <button
            type="button"
            disabled={checkingOllama}
            onClick={() => void checkOllama()}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-slate-200 hover:bg-slate-700"
          >
            {checkingOllama ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Test
          </button>
        </div>

        {ollama && <p className="text-[11px] text-slate-400">{ollama.note}</p>}

        {ollama?.models && ollama.models.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {ollama.models.map((m) => (
              <button
                key={m.model_id}
                type="button"
                onClick={() => setPreferredModels((prev) => ({ ...prev, ollama: m.model_id }))}
                className={`rounded-full border px-2.5 py-0.5 text-[10.5px] ${
                  preferredModels.ollama === m.model_id
                    ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                {m.model_id}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Add Encrypted API Key */}
      <form onSubmit={handleAddKey} className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="flex items-center gap-2 font-semibold text-slate-100">
          <KeyRound className="h-4 w-4 text-amber-300" />
          Encrypted API Key Vault
        </div>
        <p className="text-[11px] text-slate-400">
          Keys are encrypted server-side using Fernet (`WORLDFORGE_ENCRYPTION_KEY`) and never exposed back to the browser.
        </p>
        <div className="grid gap-2 sm:grid-cols-4">
          <select
            value={newKeyProvider}
            onChange={(e) => setNewKeyProvider(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-slate-100 outline-none"
          >
            {PROVIDERS.filter((p) => p !== 'ollama').map((p) => (
              <option key={p} value={p} className="bg-[#0b1019]">
                {p}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newKeyLabel}
            onChange={(e) => setNewKeyLabel(e.target.value)}
            placeholder="Label"
            className="rounded-lg border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-slate-100 outline-none"
          />
          <input
            type="password"
            value={newKeyValue}
            onChange={(e) => setNewKeyValue(e.target.value)}
            placeholder="sk-..."
            className="rounded-lg border border-slate-700 bg-[#0b1019] px-2.5 py-1.5 text-slate-100 outline-none sm:col-span-2"
          />
        </div>
        <button
          type="submit"
          disabled={newKeyValue.trim().length < 4}
          className="flex items-center gap-1 rounded-lg bg-[var(--wf-accent)] px-3 py-1.5 font-medium text-white disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" /> Encrypt & Save Key
        </button>
      </form>

      {/* Configured Providers */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Providers & Preferred Models
        </div>
        {PROVIDERS.map((name) => {
          const cfg = providers.find((p) => p.provider_name === name);
          const enabled = cfg ? cfg.enabled : name === 'ollama';
          return (
            <div key={name} className="rounded-xl border border-slate-800 bg-[#101622] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold capitalize text-white">{name}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={preferredModels[name] ?? ''}
                    onChange={(e) => setPreferredModels((prev) => ({ ...prev, [name]: e.target.value }))}
                    placeholder="Default model"
                    className="w-40 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-[11px] text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveProvider(name, !enabled)}
                    className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-medium ${
                      enabled
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    {enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveProvider(name, enabled)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[10.5px] text-slate-200 hover:bg-slate-700"
                  >
                    Save
                  </button>
                </div>
              </div>
              {cfg && cfg.keys.length > 0 && (
                <div className="mt-2 space-y-1">
                  {cfg.keys.map((k) => (
                    <div
                      key={k.id}
                      className="flex items-center justify-between rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="text-slate-300">
                        {k.label} <span className="font-mono text-slate-500">••••{k.last4}</span>
                        {k.last_error && <span className="ml-2 text-rose-300">{k.last_error}</span>}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteKey(k.id)}
                        className="text-slate-500 hover:text-rose-300"
                        aria-label={`Delete key ${k.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Usage Ledger */}
      {usage && (
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Usage & Cost Ledger</span>
            <span className="font-mono text-emerald-300">
              ${usage.total_estimated_cost_usd.toFixed(4)} est.
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            {usage.total_requests} request(s) · {usage.local_requests} local · {usage.cloud_requests} cloud. {usage.note}
          </div>
        </div>
      )}
    </div>
  );
};
