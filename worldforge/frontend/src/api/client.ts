import type {
  AccentColor,
  AIProviderConfigItem,
  AIUsageSummary,
  AskUniverseResponse,
  BacklinksResponse,
  CardLink,
  CardProperty,
  ContinuityIssue,
  DiagnosticsResponse,
  DocType,
  DocumentComment,
  DocumentContent,
  DocumentVersion,
  EntityType,
  Folder,
  GraphResponse,
  ImageCrop,
  ImportJob,
  IntelligencePassDef,
  MapMarker,
  OllamaStatus,
  RoutingMode,
  SearchResponse,
  Template,
  Timeline,
  TimelineEvent,
  ToolRecord,
  UiSettings,
  World,
  WorldDocument,
  WorldMap,
} from '../types';

const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        message = data.detail[0].msg;
      }
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  baseUrl: BASE,
  health: () => request<{ status: string; app: string; phase: number; version?: string }>('/api/health'),

  // Worlds
  listWorlds: () => request<World[]>('/api/worlds'),
  createWorld: (payload: { name: string; description?: string; genre?: string; accent_color?: AccentColor }) =>
    request<World>('/api/worlds', { method: 'POST', body: JSON.stringify(payload) }),
  updateWorld: (
    worldId: string,
    payload: Partial<{ name: string; description: string; genre: string; accent_color: AccentColor; settings: Record<string, unknown> }>
  ) => request<World>(`/api/worlds/${worldId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteWorld: (worldId: string) => request<void>(`/api/worlds/${worldId}`, { method: 'DELETE' }),

  // Folders
  listFolders: (worldId: string) => request<Folder[]>(`/api/worlds/${worldId}/folders`),
  createFolder: (worldId: string, payload: { name: string; parent_folder_id?: string | null; sort_order?: number }) =>
    request<Folder>(`/api/worlds/${worldId}/folders`, { method: 'POST', body: JSON.stringify(payload) }),
  updateFolder: (folderId: string, payload: { name?: string; parent_folder_id?: string | null; move_to_root?: boolean; sort_order?: number }) =>
    request<Folder>(`/api/folders/${folderId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteFolder: (folderId: string) =>
    request<{ deleted_id: string; reparented_folders: number; reparented_documents: number }>(`/api/folders/${folderId}`, { method: 'DELETE' }),

  // Documents / Cards
  listDocuments: (worldId: string) => request<WorldDocument[]>(`/api/worlds/${worldId}/documents`),
  getDocument: (docId: string) => request<WorldDocument>(`/api/documents/${docId}`),
  createDocument: (
    worldId: string,
    payload: {
      title: string;
      doc_type?: DocType;
      subtype?: string;
      folder_id?: string | null;
      summary?: string;
      aliases?: string[];
      tags?: string[];
      properties?: CardProperty[];
      image_url?: string;
      image_crop?: ImageCrop;
      hide_from_wiki?: boolean;
      spoiler_year?: number | null;
      content?: DocumentContent;
    }
  ) => request<WorldDocument>(`/api/worlds/${worldId}/documents`, { method: 'POST', body: JSON.stringify(payload) }),
  updateDocument: (
    docId: string,
    payload: Partial<{
      title: string;
      doc_type: DocType;
      subtype: string;
      folder_id: string | null;
      move_to_root: boolean;
      summary: string;
      aliases: string[];
      tags: string[];
      properties: CardProperty[];
      image_url: string;
      image_crop: ImageCrop;
      hide_from_wiki: boolean;
      spoiler_year: number | null;
      content: DocumentContent;
      sort_order: number;
    }>
  ) => request<WorldDocument>(`/api/documents/${docId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  duplicateDocument: (docId: string) => request<WorldDocument>(`/api/documents/${docId}/duplicate`, { method: 'POST' }),
  deleteDocument: (docId: string) => request<void>(`/api/documents/${docId}`, { method: 'DELETE' }),

  // Archive
  listArchived: (worldId: string) => request<WorldDocument[]>(`/api/worlds/${worldId}/archive`),
  archiveDocument: (docId: string) => request<WorldDocument>(`/api/documents/${docId}/archive`, { method: 'POST' }),
  restoreDocument: (docId: string) => request<WorldDocument>(`/api/documents/${docId}/restore`, { method: 'POST' }),

  // Entity Types
  listTypes: (worldId: string) => request<EntityType[]>(`/api/worlds/${worldId}/types`),
  createType: (worldId: string, payload: { label: string; color: string; subtypes?: string[] }) =>
    request<EntityType>(`/api/worlds/${worldId}/types`, { method: 'POST', body: JSON.stringify(payload) }),
  updateType: (typeId: string, payload: Partial<{ label: string; color: string; subtypes: string[]; hidden_from_pickers: boolean }>) =>
    request<EntityType>(`/api/types/${typeId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteType: (typeId: string) => request<void>(`/api/types/${typeId}`, { method: 'DELETE' }),

  // Links, Backlinks & Graph
  listLinks: (worldId: string) => request<CardLink[]>(`/api/worlds/${worldId}/links`),
  createLink: (
    worldId: string,
    payload: { source_doc_id: string; target_doc_id: string; relation_label: string; kind?: string; since_year?: number | null; until_year?: number | null; notes?: string }
  ) => request<CardLink>(`/api/worlds/${worldId}/links`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteLink: (linkId: string) => request<void>(`/api/links/${linkId}`, { method: 'DELETE' }),
  getBacklinks: (docId: string) => request<BacklinksResponse>(`/api/documents/${docId}/backlinks`),
  getGraph: (worldId: string, year?: number | null, includeMentions = true) => {
    const p = new URLSearchParams({ include_mentions: String(includeMentions) });
    if (year !== null && year !== undefined) p.set('year', String(year));
    return request<GraphResponse>(`/api/worlds/${worldId}/graph?${p.toString()}`);
  },

  // Templates
  listTemplates: (worldId: string) => request<Template[]>(`/api/worlds/${worldId}/templates`),
  createTemplate: (worldId: string, payload: { name: string; doc_type: string; description?: string; properties: CardProperty[]; body_template: string }) =>
    request<Template>(`/api/worlds/${worldId}/templates`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteTemplate: (templateId: string) => request<void>(`/api/templates/${templateId}`, { method: 'DELETE' }),

  // Versions & Comments
  listVersions: (docId: string) => request<DocumentVersion[]>(`/api/documents/${docId}/versions`),
  createVersion: (docId: string, label: string) =>
    request<DocumentVersion>(`/api/documents/${docId}/versions`, { method: 'POST', body: JSON.stringify({ label }) }),
  restoreVersion: (docId: string, versionId: string) =>
    request<WorldDocument>(`/api/documents/${docId}/versions/${versionId}/restore`, { method: 'POST' }),
  listComments: (docId: string) => request<DocumentComment[]>(`/api/documents/${docId}/comments`),
  createComment: (docId: string, body: string, author = 'Author') =>
    request<DocumentComment>(`/api/documents/${docId}/comments`, { method: 'POST', body: JSON.stringify({ author, body }) }),
  toggleCommentResolved: (commentId: string, resolved: boolean) =>
    request<DocumentComment>(`/api/comments/${commentId}`, { method: 'PATCH', body: JSON.stringify({ resolved }) }),
  deleteComment: (commentId: string) => request<void>(`/api/comments/${commentId}`, { method: 'DELETE' }),

  // Timelines
  listTimelines: (worldId: string) => request<Timeline[]>(`/api/worlds/${worldId}/timelines`),
  createTimeline: (worldId: string, payload: { name: string; description?: string; calendar?: Timeline['calendar'] }) =>
    request<Timeline>(`/api/worlds/${worldId}/timelines`, { method: 'POST', body: JSON.stringify(payload) }),
  updateTimeline: (timelineId: string, payload: Partial<{ name: string; description: string; calendar: Timeline['calendar'] }>) =>
    request<Timeline>(`/api/timelines/${timelineId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createTimelineEvent: (timelineId: string, payload: Partial<TimelineEvent> & { title: string; start_year: number }) =>
    request<TimelineEvent>(`/api/timelines/${timelineId}/events`, { method: 'POST', body: JSON.stringify(payload) }),
  updateTimelineEvent: (eventId: string, payload: Partial<TimelineEvent>) =>
    request<TimelineEvent>(`/api/timeline-events/${eventId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTimelineEvent: (eventId: string) => request<void>(`/api/timeline-events/${eventId}`, { method: 'DELETE' }),

  // Maps
  listMaps: (worldId: string) => request<WorldMap[]>(`/api/worlds/${worldId}/maps`),
  createMap: (worldId: string, payload: { name: string; description?: string; image_url?: string; theme?: string; scale_km_per_100?: number; version_year?: number | null }) =>
    request<WorldMap>(`/api/worlds/${worldId}/maps`, { method: 'POST', body: JSON.stringify(payload) }),
  updateMap: (mapId: string, payload: Partial<{ name: string; description: string; image_url: string; theme: string; scale_km_per_100: number; layers: string[]; version_year: number | null }>) =>
    request<WorldMap>(`/api/maps/${mapId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createMarker: (mapId: string, payload: Partial<MapMarker> & { label: string; x: number; y: number }) =>
    request<MapMarker>(`/api/maps/${mapId}/markers`, { method: 'POST', body: JSON.stringify(payload) }),
  updateMarker: (markerId: string, payload: Partial<MapMarker>) =>
    request<MapMarker>(`/api/markers/${markerId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteMarker: (markerId: string) => request<void>(`/api/markers/${markerId}`, { method: 'DELETE' }),

  // Polymorphic tool records
  listToolRecords: (worldId: string, toolKind?: string) => {
    const qs = toolKind ? `?tool_kind=${encodeURIComponent(toolKind)}` : '';
    return request<ToolRecord[]>(`/api/worlds/${worldId}/tool-records${qs}`);
  },
  createToolRecord: (worldId: string, payload: { tool_kind: string; title: string; data: Record<string, unknown>; linked_doc_id?: string | null }) =>
    request<ToolRecord>(`/api/worlds/${worldId}/tool-records`, { method: 'POST', body: JSON.stringify(payload) }),
  updateToolRecord: (recordId: string, payload: Partial<{ title: string; data: Record<string, unknown>; linked_doc_id: string | null }>) =>
    request<ToolRecord>(`/api/tool-records/${recordId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteToolRecord: (recordId: string) => request<void>(`/api/tool-records/${recordId}`, { method: 'DELETE' }),

  // Diagnostics / Import / Export
  getDiagnostics: (worldId: string) => request<DiagnosticsResponse>(`/api/worlds/${worldId}/diagnostics`),
  exportWorldZipUrl: (worldId: string) => `${BASE}/api/worlds/${worldId}/export`,
  importItems: (
    worldId: string,
    items: { title: string; doc_type: string; summary?: string; body: string; aliases?: string[]; tags?: string[] }[],
    commit: boolean
  ) =>
    request<{
      committed: boolean;
      count: number;
      duplicate_count: number;
      preview: { title: string; doc_type: string; word_count: number; duplicate: boolean }[];
      created_ids: string[];
    }>(`/api/worlds/${worldId}/import`, { method: 'POST', body: JSON.stringify({ items, commit }) }),

  // Search
  searchWorld: (worldId: string, q: string, docType?: DocType | '') => {
    const params = new URLSearchParams({ q });
    if (docType) params.set('doc_type', docType);
    return request<SearchResponse>(`/api/worlds/${worldId}/search?${params.toString()}`);
  },

  // Preferences
  getPreferences: (worldId?: string) => {
    const qs = worldId ? `?world_id=${encodeURIComponent(worldId)}` : '';
    return request<Record<string, unknown>>(`/api/preferences${qs}`);
  },
  setUiSettings: (settings: UiSettings) =>
    request<{ key: string; value: UiSettings }>('/api/preferences/ui_settings', {
      method: 'PUT',
      body: JSON.stringify({ value: settings }),
    }),

  // Story Intelligence Engine & Shared Bridge API
  listIntelligencePasses: () => request<IntelligencePassDef[]>('/api/intelligence/passes'),
  uploadStoryZip: async (
    worldId: string,
    file: File,
    opts: { auto_mode: boolean; routing_mode: RoutingMode; max_cost_usd?: number | null }
  ): Promise<ImportJob> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('auto_mode', String(opts.auto_mode));
    fd.append('routing_mode', opts.routing_mode);
    if (opts.max_cost_usd !== undefined && opts.max_cost_usd !== null && !Number.isNaN(opts.max_cost_usd)) {
      fd.append('max_cost_usd', String(opts.max_cost_usd));
    }
    const res = await fetch(`${BASE}/api/intelligence/worlds/${worldId}/upload-zip`, {
      method: 'POST',
      body: fd,
    });
    if (!res.ok) {
      let message = `Upload failed (${res.status})`;
      try {
        const data = await res.json();
        if (typeof data?.detail === 'string') message = data.detail;
      } catch {
        // ignore
      }
      throw new ApiError(message, res.status);
    }
    return (await res.json()) as ImportJob;
  },
  listImportJobs: (worldId: string) => request<ImportJob[]>(`/api/intelligence/worlds/${worldId}/jobs`),
  getImportJob: (jobId: string) => request<ImportJob>(`/api/intelligence/jobs/${jobId}`),
  patchManifestItem: (
    jobId: string,
    importDocId: string,
    payload: Partial<{
      doc_kind: string;
      book_title: string;
      chapter_number: number | null;
      reading_order_index: number | null;
      chronology_hint: string;
    }>
  ) =>
    request<{ id: string; doc_kind: string; reading_order_index: number | null }>(
      `/api/intelligence/jobs/${jobId}/manifest/${importDocId}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  controlImportJob: (jobId: string, action: 'start' | 'pause' | 'resume' | 'cancel' | 'retry') =>
    request<ImportJob>(`/api/intelligence/jobs/${jobId}/${action}`, { method: 'POST' }),
  runNextImportChapter: (jobId: string) =>
    request<ImportJob>(`/api/intelligence/jobs/${jobId}/run-next`, { method: 'POST' }),

  // Continuity & Provenance
  listContinuityIssues: (worldId: string, classification?: string, reviewStatus?: string) => {
    const p = new URLSearchParams();
    if (classification) p.set('classification', classification);
    if (reviewStatus) p.set('review_status', reviewStatus);
    const qs = p.toString() ? `?${p.toString()}` : '';
    return request<ContinuityIssue[]>(`/api/intelligence/worlds/${worldId}/continuity${qs}`);
  },
  updateContinuityIssue: (
    issueId: string,
    payload: { review_status: ContinuityIssue['review_status']; suggested_resolution?: string }
  ) =>
    request<{ id: string; review_status: string }>(`/api/intelligence/continuity/${issueId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Universe Q&A
  askUniverse: (worldId: string, question: string, routingMode: RoutingMode = 'local_first') =>
    request<AskUniverseResponse>(`/api/intelligence/worlds/${worldId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question, routing_mode: routingMode }),
    }),

  // AI Router, Ollama & Encrypted Key Vault
  getOllamaStatus: (endpoint?: string) => {
    const qs = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
    return request<OllamaStatus>(`/api/ai/ollama/status${qs}`);
  },
  listAIProviders: () => request<AIProviderConfigItem[]>('/api/ai/providers'),
  upsertAIProvider: (payload: {
    provider_name: string;
    enabled: boolean;
    priority: number;
    endpoint_url?: string;
    preferred_model?: string;
    is_local?: boolean;
  }) => request<{ id: string; provider_name: string; enabled: boolean }>('/api/ai/providers', {
    method: 'PUT',
    body: JSON.stringify(payload),
  }),
  addAIKey: (payload: { provider_name: string; label: string; api_key: string; priority?: number }) =>
    request<{ id: string; provider_name: string; label: string; last4: string; enabled: boolean }>('/api/ai/keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAIKey: (keyId: string) => request<void>(`/api/ai/keys/${keyId}`, { method: 'DELETE' }),
  getAIUsage: () => request<AIUsageSummary>('/api/ai/usage'),
};
