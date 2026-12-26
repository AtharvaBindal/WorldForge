import React, { useEffect, useState } from 'react';
import { Cpu, Palette, Plus, Settings, Shapes, Trash2, X, Globe } from 'lucide-react';
import { api } from '../api/client';
import { AISettingsPanel } from './AISettingsPanel';
import {
  ACCENT_OPTIONS,
  type AccentColor,
  type EntityType,
  type UiSettings,
  type World,
} from '../types';

interface SettingsModalProps {
  open: boolean;
  world: World | null;
  entityTypes: EntityType[];
  uiSettings: UiSettings;
  onClose: () => void;
  onSaveWorld: (payload: {
    name: string;
    description: string;
    genre: string;
    accent_color: AccentColor;
  }) => Promise<void>;
  onUpdateUiSettings: (partial: Partial<UiSettings>) => Promise<void>;
  onTypesChanged: () => Promise<void>;
  onRequestDeleteWorld: () => void;
}

type TabKey = 'world' | 'types' | 'ai' | 'appearance' | 'preferences';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  world,
  entityTypes,
  uiSettings,
  onClose,
  onSaveWorld,
  onUpdateUiSettings,
  onTypesChanged,
  onRequestDeleteWorld,
}) => {
  const [tab, setTab] = useState<TabKey>('world');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('');
  const [accent, setAccent] = useState<AccentColor>('indigo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [newTypeLabel, setNewTypeLabel] = useState('');
  const [newTypeColor, setNewTypeColor] = useState('#a855f7');
  const [newSubtypeMap, setNewSubtypeMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (world) {
      setName(world.name);
      setDescription(world.description);
      setGenre(world.genre);
      setAccent((world.accent_color as AccentColor) || 'indigo');
    }
    setError('');
    setSavedNotice(false);
  }, [open, world]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isDirty =
    !!world &&
    (name.trim() !== world.name ||
      description.trim() !== world.description ||
      genre.trim() !== world.genre ||
      accent !== world.accent_color);

  const handleSaveWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!world) return;
    if (!name.trim()) {
      setError('World name cannot be empty.');
      return;
    }
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await onSaveWorld({
        name: name.trim(),
        description: description.trim(),
        genre: genre.trim() || 'Original',
        accent_color: accent,
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save world settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and preferences"
      onClick={onClose}
    >
      <div
        className="wf-glass-modal flex h-[640px] max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left nav */}
        <aside className="flex w-52 shrink-0 flex-col border-r border-slate-800 bg-[#0f141f] p-3">
          <div className="mb-3 px-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Settings
          </div>
          <nav className="space-y-1">
            {world && (
              <button
                type="button"
                onClick={() => setTab('world')}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                  tab === 'world'
                    ? 'bg-[var(--wf-accent-soft)] text-white'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Globe className="h-4 w-4" />
                World Info
              </button>
            )}
            {world && (
              <button
                type="button"
                onClick={() => setTab('types')}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                  tab === 'types'
                    ? 'bg-[var(--wf-accent-soft)] text-white'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Shapes className="h-4 w-4" />
                Types & Colors
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                tab === 'ai'
                  ? 'bg-[var(--wf-accent-soft)] text-white'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Cpu className="h-4 w-4" />
              AI & Ollama
            </button>
            <button
              type="button"
              onClick={() => setTab('appearance')}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                tab === 'appearance'
                  ? 'bg-[var(--wf-accent-soft)] text-white'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Palette className="h-4 w-4" />
              Appearance
            </button>
            <button
              type="button"
              onClick={() => setTab('preferences')}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                tab === 'preferences'
                  ? 'bg-[var(--wf-accent-soft)] text-white'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Settings className="h-4 w-4" />
              Preferences
            </button>
          </nav>

          <div className="mt-auto rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-[11px] leading-relaxed text-slate-400">
            <div className="font-semibold text-slate-300">WorldForge v0.2</div>
            Full workspace suite backed by SQLite / FastAPI on Vercel Services.
          </div>
        </aside>

        {/* Right body */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-100">
              {tab === 'world'
                ? 'World Info'
                : tab === 'types'
                  ? 'Custom Types, Subtypes & Colors'
                  : tab === 'ai'
                    ? 'AI Router, Ollama & Encrypted Key Vault'
                    : tab === 'appearance'
                      ? 'Appearance'
                      : 'Preferences'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="Close settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {tab === 'world' && world && (
              <div className="space-y-6">
                <form onSubmit={handleSaveWorld} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      World Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setSavedNotice(false);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-[#0c111b] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[var(--wf-accent)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Genre
                    </label>
                    <input
                      type="text"
                      value={genre}
                      onChange={(e) => {
                        setGenre(e.target.value);
                        setSavedNotice(false);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-[#0c111b] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[var(--wf-accent)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setSavedNotice(false);
                      }}
                      className="w-full resize-none rounded-lg border border-slate-700 bg-[#0c111b] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[var(--wf-accent)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      World Accent Color
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setAccent(opt.id);
                            setSavedNotice(false);
                          }}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                            accent === opt.id
                              ? 'border-white/50 bg-slate-800 text-white'
                              : 'border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: opt.swatch }}
                          />
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {error && (
                    <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      {error}
                    </p>
                  )}

                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={saving || !isDirty}
                      className="rounded-lg bg-[var(--wf-accent)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--wf-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {saving ? 'Saving…' : 'Save World Info'}
                    </button>
                    {savedNotice && !isDirty && (
                      <span className="text-xs text-emerald-400">Saved to database</span>
                    )}
                  </div>
                </form>

                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-rose-200">Danger Zone</h3>
                      <p className="mt-0.5 text-xs text-rose-200/75">
                        Permanently delete “{world.name}” along with all its folders and documents.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onRequestDeleteWorld}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-600/20 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-600 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete World
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'types' && world && (
              <div className="space-y-4 text-xs">
                <div className="flex gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                  <input
                    type="text"
                    value={newTypeLabel}
                    onChange={(e) => setNewTypeLabel(e.target.value)}
                    placeholder="New custom type (e.g. Spell, Star System)…"
                    className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0b1019] px-3 py-1.5 text-white outline-none focus:border-[var(--wf-accent)]"
                  />
                  <input
                    type="color"
                    value={newTypeColor}
                    onChange={(e) => setNewTypeColor(e.target.value)}
                    className="h-8 w-10 rounded bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newTypeLabel.trim()) return;
                      await api.createType(world.id, { label: newTypeLabel.trim(), color: newTypeColor });
                      setNewTypeLabel('');
                      await onTypesChanged();
                    }}
                    className="flex items-center gap-1 rounded-lg bg-[var(--wf-accent)] px-3 py-1.5 font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>

                <div className="space-y-2">
                  {entityTypes.map((et) => (
                    <div key={et.id} className="rounded-xl border border-slate-800 bg-[#101622] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={et.color}
                            onChange={async (e) => {
                              await api.updateType(et.id, { color: e.target.value });
                              await onTypesChanged();
                            }}
                            className="h-5 w-6 rounded bg-transparent"
                          />
                          <span className="font-semibold text-white">{et.label}</span>
                          {et.is_builtin && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] uppercase text-slate-400">Built-in</span>}
                        </div>
                        {!et.is_builtin && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteType(et.id);
                              await onTypesChanged();
                            }}
                            className="text-slate-500 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {et.subtypes.map((st) => (
                          <span key={st} className="flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200">
                            {st}
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updateType(et.id, { subtypes: et.subtypes.filter((x) => x !== st) });
                                await onTypesChanged();
                              }}
                              className="text-slate-400 hover:text-white"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                        <input
                          type="text"
                          value={newSubtypeMap[et.id] ?? ''}
                          onChange={(e) => setNewSubtypeMap((m) => ({ ...m, [et.id]: e.target.value }))}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter' && (newSubtypeMap[et.id] ?? '').trim()) {
                              e.preventDefault();
                              await api.updateType(et.id, { subtypes: [...et.subtypes, newSubtypeMap[et.id].trim()] });
                              setNewSubtypeMap((m) => ({ ...m, [et.id]: '' }));
                              await onTypesChanged();
                            }
                          }}
                          placeholder="+ subtype"
                          className="w-20 bg-transparent text-[10px] text-slate-300 placeholder-slate-600 outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'ai' && <AISettingsPanel />}

            {tab === 'appearance' && (
              <div className="space-y-6">
                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-300">
                    Editor Font Size
                  </label>
                  <div className="flex gap-2">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onUpdateUiSettings({ font_scale: sz })}
                        className={`rounded-lg border px-4 py-2 text-xs font-medium capitalize transition ${
                          uiSettings.font_scale === sz
                            ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                            : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {sz === 'sm' ? 'Compact (13.5px)' : sz === 'md' ? 'Default (15px)' : 'Large (17px)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-300">
                    Editor Reading Width
                  </label>
                  <div className="flex gap-2">
                    {(['comfortable', 'wide'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onUpdateUiSettings({ editor_width: w })}
                        className={`rounded-lg border px-4 py-2 text-xs font-medium capitalize transition ${
                          uiSettings.editor_width === w
                            ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                            : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {w === 'comfortable' ? 'Comfortable (760px)' : 'Wide (Full Pane)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-300">
                    Global Accent Override
                  </label>
                  <p className="mb-2 text-xs text-slate-400">
                    Leave on “Use world accent” to let each universe show its own color.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateUiSettings({ accent_override: null })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        uiSettings.accent_override === null
                          ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                          : 'border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      World default
                    </button>
                    {ACCENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateUiSettings({ accent_override: opt.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                          uiSettings.accent_override === opt.id
                            ? 'border-white/50 bg-slate-800 text-white'
                            : 'border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div>
                    <div className="text-sm font-medium text-slate-200">
                      Compact Sidebar Density
                    </div>
                    <div className="text-xs text-slate-400">
                      Reduce vertical padding between folder and document rows.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={uiSettings.sidebar_compact}
                    aria-label="Compact Sidebar Density"
                    onClick={() =>
                      onUpdateUiSettings({ sidebar_compact: !uiSettings.sidebar_compact })
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
                      uiSettings.sidebar_compact
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent)]'
                        : 'border-slate-600 bg-slate-800'
                    }`}
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                        uiSettings.sidebar_compact ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-300">
                    Accessibility Reading Font
                  </label>
                  <div className="flex gap-2">
                    {([['default', 'Standard'], ['readable', 'Wide Readable'], ['mono', 'Monospace']] as const).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onUpdateUiSettings({ accessibility_font: m })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          (uiSettings.accessibility_font ?? 'default') === m
                            ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                            : 'border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div>
                    <div className="text-sm font-medium text-slate-200">
                      Performance Mode
                    </div>
                    <div className="text-xs text-slate-400">
                      Disable backdrop blurs for faster rendering on low-power devices.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(uiSettings.performance_mode)}
                    aria-label="Performance Mode"
                    onClick={() =>
                      onUpdateUiSettings({ performance_mode: !uiSettings.performance_mode })
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
                      uiSettings.performance_mode
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent)]'
                        : 'border-slate-600 bg-slate-800'
                    }`}
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                        uiSettings.performance_mode ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {tab === 'preferences' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="pr-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                      Entity Detection (Phase 2 Preview)
                      <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                        Planned
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Preference saved now for Phase 2 live entity recognition, typed links, and backlinks inside the TipTap editor.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={uiSettings.entity_detection_preview}
                    aria-label="Entity Detection Phase 2 Preview"
                    onClick={() =>
                      onUpdateUiSettings({
                        entity_detection_preview: !uiSettings.entity_detection_preview,
                      })
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
                      uiSettings.entity_detection_preview
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent)]'
                        : 'border-slate-600 bg-slate-800'
                    }`}
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                        uiSettings.entity_detection_preview
                          ? 'translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-xs text-slate-400">
                  <div className="mb-2 font-semibold text-slate-200">Keyboard Shortcuts</div>
                  <ul className="space-y-1.5">
                    <li className="flex justify-between">
                      <span>Global live search</span>
                      <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                        Ctrl + K
                      </kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>New workspace tab</span>
                      <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                        Ctrl + T
                      </kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Toggle split pane</span>
                      <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                        Ctrl + \
                      </kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Toggle sidebar</span>
                      <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                        Ctrl + B
                      </kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Flush save immediately</span>
                      <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                        Ctrl + S
                      </kbd>
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
