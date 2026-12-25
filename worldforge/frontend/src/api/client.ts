import type {
  AccentColor,
  DocType,
  DocumentContent,
  Folder,
  SearchResponse,
  UiSettings,
  World,
  WorldDocument,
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
  health: () => request<{ status: string; app: string; phase: number }>('/api/health'),

  // Worlds
  listWorlds: () => request<World[]>('/api/worlds'),
  createWorld: (payload: {
    name: string;
    description?: string;
    genre?: string;
    accent_color?: AccentColor;
  }) =>
    request<World>('/api/worlds', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWorld: (
    worldId: string,
    payload: Partial<{
      name: string;
      description: string;
      genre: string;
      accent_color: AccentColor;
      settings: Record<string, unknown>;
    }>
  ) =>
    request<World>(`/api/worlds/${worldId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteWorld: (worldId: string) =>
    request<void>(`/api/worlds/${worldId}`, { method: 'DELETE' }),

  // Folders
  listFolders: (worldId: string) => request<Folder[]>(`/api/worlds/${worldId}/folders`),
  createFolder: (
    worldId: string,
    payload: { name: string; parent_folder_id?: string | null; sort_order?: number }
  ) =>
    request<Folder>(`/api/worlds/${worldId}/folders`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFolder: (
    folderId: string,
    payload: {
      name?: string;
      parent_folder_id?: string | null;
      move_to_root?: boolean;
      sort_order?: number;
    }
  ) =>
    request<Folder>(`/api/folders/${folderId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteFolder: (folderId: string) =>
    request<{
      deleted_id: string;
      reparented_folders: number;
      reparented_documents: number;
    }>(`/api/folders/${folderId}`, { method: 'DELETE' }),

  // Documents
  listDocuments: (worldId: string) =>
    request<WorldDocument[]>(`/api/worlds/${worldId}/documents`),
  getDocument: (docId: string) => request<WorldDocument>(`/api/documents/${docId}`),
  createDocument: (
    worldId: string,
    payload: {
      title: string;
      doc_type?: DocType;
      folder_id?: string | null;
      summary?: string;
      content?: DocumentContent;
    }
  ) =>
    request<WorldDocument>(`/api/worlds/${worldId}/documents`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDocument: (
    docId: string,
    payload: {
      title?: string;
      doc_type?: DocType;
      folder_id?: string | null;
      move_to_root?: boolean;
      summary?: string;
      content?: DocumentContent;
      sort_order?: number;
    }
  ) =>
    request<WorldDocument>(`/api/documents/${docId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  duplicateDocument: (docId: string) =>
    request<WorldDocument>(`/api/documents/${docId}/duplicate`, { method: 'POST' }),
  deleteDocument: (docId: string) =>
    request<void>(`/api/documents/${docId}`, { method: 'DELETE' }),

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
};
