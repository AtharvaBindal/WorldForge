export type AccentColor = 'indigo' | 'cyan' | 'emerald' | 'amber' | 'rose';

export type DocType =
  | 'document'
  | 'note'
  | 'character'
  | 'location'
  | 'faction'
  | 'item'
  | 'event'
  | 'lore'
  | 'ecology';

export interface WorldStats {
  document_count: number;
  folder_count: number;
  total_words: number;
  type_counts: Record<string, number>;
}

export interface World {
  id: string;
  name: string;
  description: string;
  genre: string;
  accent_color: AccentColor;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  stats: WorldStats | null;
}

export interface Folder {
  id: string;
  world_id: string;
  parent_folder_id: string | null;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentContent {
  body: string;
  [key: string]: unknown;
}

export interface WorldDocument {
  id: string;
  world_id: string;
  folder_id: string | null;
  title: string;
  doc_type: DocType;
  summary: string;
  content: DocumentContent;
  word_count: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SearchResultDocument {
  id: string;
  world_id: string;
  folder_id: string | null;
  title: string;
  doc_type: DocType;
  summary: string;
  snippet: string;
  word_count: number;
  updated_at: string;
}

export interface SearchResultFolder {
  id: string;
  world_id: string;
  parent_folder_id: string | null;
  name: string;
}

export interface SearchResponse {
  query: string;
  documents: SearchResultDocument[];
  folders: SearchResultFolder[];
}

export interface UiSettings {
  font_scale: 'sm' | 'md' | 'lg';
  editor_width: 'comfortable' | 'wide';
  sidebar_compact: boolean;
  accent_override: AccentColor | null;
  entity_detection_preview: boolean;
}

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

export type WorkspaceTab =
  | { id: string; kind: 'dashboard'; title: string }
  | { id: string; kind: 'document'; docId: string; title: string }
  | { id: string; kind: 'new'; title: string };

export const DOC_TYPE_META: Record<
  DocType,
  { label: string; badgeClass: string }
> = {
  document: { label: 'Document', badgeClass: 'bg-slate-700/60 text-slate-200 border-slate-600/60' },
  note: { label: 'Note', badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  character: { label: 'Character', badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
  location: { label: 'Location', badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  faction: { label: 'Faction', badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  item: { label: 'Item', badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  event: { label: 'Event', badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30' },
  lore: { label: 'Lore', badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  ecology: { label: 'Ecology', badgeClass: 'bg-lime-500/15 text-lime-300 border-lime-500/30' },
};

export const ACCENT_OPTIONS: { id: AccentColor; label: string; swatch: string }[] = [
  { id: 'indigo', label: 'Indigo', swatch: '#6366f1' },
  { id: 'cyan', label: 'Cyan', swatch: '#06b6d4' },
  { id: 'emerald', label: 'Emerald', swatch: '#10b981' },
  { id: 'amber', label: 'Amber', swatch: '#f59e0b' },
  { id: 'rose', label: 'Rose', swatch: '#f43f5e' },
];
