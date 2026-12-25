export type AccentColor = 'indigo' | 'cyan' | 'emerald' | 'amber' | 'rose';

export type DocType = string;

export type PropertyType = 'text' | 'choice' | 'number' | 'date' | 'card_link';

export interface CardProperty {
  id: string;
  name: string;
  prop_type: PropertyType;
  value: string;
  options?: string[];
}

export interface ImageCrop {
  zoom?: number;
  x?: number;
  y?: number;
}

export interface WorldStats {
  document_count: number;
  folder_count: number;
  total_words: number;
  type_counts: Record<string, number>;
  link_count?: number;
  archived_count?: number;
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

export interface DocumentBlock {
  id: string;
  title: string;
  kind: 'text' | 'quote' | 'callout' | 'embed_map' | 'embed_timeline' | 'embed_tree' | 'embed_canvas';
  body: string;
  ref_id?: string;
}

export interface DocumentContent {
  body: string;
  blocks?: DocumentBlock[];
  [key: string]: unknown;
}

export interface WorldDocument {
  id: string;
  world_id: string;
  folder_id: string | null;
  title: string;
  doc_type: DocType;
  subtype?: string;
  summary: string;
  aliases?: string[];
  tags?: string[];
  properties?: CardProperty[];
  image_url?: string;
  image_crop?: ImageCrop;
  hide_from_wiki?: boolean;
  spoiler_year?: number | null;
  archived_at?: string | null;
  content: DocumentContent;
  word_count: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EntityType {
  id: string;
  world_id: string;
  slug: string;
  label: string;
  color: string;
  subtypes: string[];
  default_image_mode: string;
  hidden_from_pickers: boolean;
  is_builtin: boolean;
}

export interface CardLink {
  id: string;
  world_id: string;
  source_doc_id: string;
  target_doc_id: string;
  relation_label: string;
  kind: string;
  since_year: number | null;
  until_year: number | null;
  notes: string;
  created_at: string;
  peer_title?: string;
  peer_type?: string;
}

export interface BacklinksResponse {
  outgoing: CardLink[];
  incoming: CardLink[];
  mentions: { doc_id: string; title: string; doc_type: string; matched: string }[];
  timeline_events: { event_id: string; title: string; start_year: number }[];
  map_markers: { marker_id: string; map_id: string; label: string }[];
}

export interface GraphResponse {
  nodes: {
    id: string;
    label: string;
    doc_type: string;
    subtype: string;
    word_count: number;
    hide_from_wiki: boolean;
    tags: string[];
  }[];
  edges: {
    id: string;
    source: string;
    target: string;
    label: string;
    kind: string;
    since_year: number | null;
    until_year: number | null;
  }[];
}

export interface Template {
  id: string;
  world_id: string;
  name: string;
  doc_type: string;
  description: string;
  properties: CardProperty[];
  body_template: string;
  is_builtin: boolean;
  created_at: string;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  label: string;
  title: string;
  summary: string;
  content: DocumentContent;
  properties: CardProperty[];
  word_count: number;
  created_at: string;
}

export interface DocumentComment {
  id: string;
  document_id: string;
  author: string;
  body: string;
  resolved: boolean;
  created_at: string;
}

export interface TimelineEvent {
  id: string;
  timeline_id: string;
  title: string;
  kind: 'event' | 'era';
  start_year: number;
  end_year: number | null;
  month_label: string;
  day_num: number | null;
  color: string;
  summary: string;
  linked_doc_ids: string[];
  caused_by_event_id: string | null;
}

export interface Timeline {
  id: string;
  world_id: string;
  name: string;
  description: string;
  calendar: { unit: string; era_prefix: string; months: string[] };
  created_at: string;
  events: TimelineEvent[];
}

export interface MapMarker {
  id: string;
  map_id: string;
  label: string;
  x: number;
  y: number;
  layer: string;
  icon_kind: string;
  color: string;
  notes: string;
  linked_doc_id: string | null;
  year_from: number | null;
  year_until: number | null;
}

export interface WorldMap {
  id: string;
  world_id: string;
  name: string;
  description: string;
  image_url: string;
  theme: string;
  scale_km_per_100: number;
  layers: string[];
  version_year: number | null;
  created_at: string;
  markers: MapMarker[];
}

export interface ToolRecord {
  id: string;
  world_id: string;
  tool_kind: string;
  title: string;
  data: Record<string, unknown>;
  linked_doc_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiagnosticsResponse {
  world_name: string;
  daily_question: string;
  total_docs: number;
  orphan_count: number;
  gaps: { id: string; title: string; doc_type: string; issues: string[] }[];
  duplicates: { key: string; matches: { id: string; title: string; reason: string }[] }[];
  contradictions: { doc_id: string; title: string; message: string }[];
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
  performance_mode?: boolean;
  accessibility_font?: 'default' | 'readable' | 'mono';
}

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

export type WorkspaceToolKind =
  | 'graph'
  | 'timelines'
  | 'maps'
  | 'trees'
  | 'canvas'
  | 'table'
  | 'wiki'
  | 'utilities'
  | 'archive'
  | 'diagnostics'
  | 'import_export';

export type WorkspaceTab =
  | { id: string; kind: 'dashboard'; title: string }
  | { id: string; kind: 'document'; docId: string; title: string }
  | { id: string; kind: 'tool'; tool: WorkspaceToolKind; title: string }
  | { id: string; kind: 'new'; title: string };

export const DOC_TYPE_META: Record<
  string,
  { label: string; badgeClass: string; color: string }
> = {
  document: { label: 'Document', badgeClass: 'bg-slate-700/60 text-slate-200 border-slate-600/60', color: '#94a3b8' },
  note: { label: 'Note', badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30', color: '#f59e0b' },
  character: { label: 'Character', badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30', color: '#6366f1' },
  location: { label: 'Location', badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', color: '#10b981' },
  faction: { label: 'Faction', badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30', color: '#f43f5e' },
  item: { label: 'Item', badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30', color: '#0ea5e9' },
  event: { label: 'Event', badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30', color: '#8b5cf6' },
  lore: { label: 'Lore', badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30', color: '#06b6d4' },
  ecology: { label: 'Ecology', badgeClass: 'bg-lime-500/15 text-lime-300 border-lime-500/30', color: '#84cc16' },
};

export function getTypeMeta(docType: string) {
  return (
    DOC_TYPE_META[docType] ?? {
      label: docType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
      color: '#d946ef',
    }
  );
}

export const ACCENT_OPTIONS: { id: AccentColor; label: string; swatch: string }[] = [
  { id: 'indigo', label: 'Indigo', swatch: '#6366f1' },
  { id: 'cyan', label: 'Cyan', swatch: '#06b6d4' },
  { id: 'emerald', label: 'Emerald', swatch: '#10b981' },
  { id: 'amber', label: 'Amber', swatch: '#f59e0b' },
  { id: 'rose', label: 'Rose', swatch: '#f43f5e' },
];
