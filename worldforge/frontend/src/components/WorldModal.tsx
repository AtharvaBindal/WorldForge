import React, { useEffect, useState } from 'react';
import { Globe, X } from 'lucide-react';
import { ACCENT_OPTIONS, type AccentColor, type World } from '../types';

interface WorldModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialWorld?: World | null;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    description: string;
    genre: string;
    accent_color: AccentColor;
  }) => Promise<void>;
}

const GENRE_PRESETS = [
  'Fantasy',
  'Solar Sci-Fi',
  'Cyberpunk',
  'Mystery',
  'Historical',
  'Contemporary',
  'Mythic',
];

export const WorldModal: React.FC<WorldModalProps> = ({
  open,
  mode,
  initialWorld,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('Original');
  const [accentColor, setAccentColor] = useState<AccentColor>('indigo');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialWorld) {
      setName(initialWorld.name);
      setDescription(initialWorld.description);
      setGenre(initialWorld.genre || 'Original');
      setAccentColor((initialWorld.accent_color as AccentColor) || 'indigo');
    } else {
      setName('');
      setDescription('');
      setGenre('Fantasy');
      setAccentColor('indigo');
    }
    setError('');
    setSubmitting(false);
  }, [open, mode, initialWorld]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a world name.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        name: trimmed,
        description: description.trim(),
        genre: genre.trim() || 'Original',
        accent_color: accentColor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save world.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-modal-title"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-700/80 bg-[#131926] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--wf-accent-soft)] text-[var(--wf-accent-hover)]">
              <Globe className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="world-modal-title" className="text-base font-semibold text-slate-100">
                {mode === 'create' ? 'Create New World' : 'Edit World Info'}
              </h2>
              <p className="text-xs text-slate-400">
                {mode === 'create'
                  ? 'Start a separate workspace for a fictional universe.'
                  : 'Update details and visual accent for this workspace.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              World Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Sovereign Reach"
              maxLength={140}
              className="w-full rounded-lg border border-slate-700 bg-[#0d121c] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-[var(--wf-accent)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Genre
            </label>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Fantasy, Sci-Fi, Mystery…"
              maxLength={80}
              className="w-full rounded-lg border border-slate-700 bg-[#0d121c] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-[var(--wf-accent)]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {GENRE_PRESETS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenre(g)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                    genre === g
                      ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white'
                      : 'border-slate-700/80 bg-slate-800/50 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief premise, tone, or central conflict of this universe…"
              rows={3}
              maxLength={2000}
              className="w-full resize-none rounded-lg border border-slate-700 bg-[#0d121c] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-[var(--wf-accent)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Workspace Accent
            </label>
            <div className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccentColor(opt.id)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    accentColor === opt.id
                      ? 'border-white/50 bg-slate-800 text-white'
                      : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[var(--wf-accent)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--wf-accent-hover)] disabled:opacity-50"
            >
              {submitting
                ? mode === 'create'
                  ? 'Creating…'
                  : 'Saving…'
                : mode === 'create'
                  ? 'Create World'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
