import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SaveStatus, UiSettings, WorkspaceTab, WorkspaceToolKind } from '../types';

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

interface WorldLayoutState {
  tabs: WorkspaceTab[];
  activeTabId: string;
  splitOpen: boolean;
  secondaryTabId: string | null;
  splitRatio: number; // 0.25 - 0.75
  expandedFolders: string[];
}

const DASHBOARD_TAB: WorkspaceTab = {
  id: 'dashboard',
  kind: 'dashboard',
  title: 'Dashboard',
};

function defaultWorldLayout(): WorldLayoutState {
  return {
    tabs: [DASHBOARD_TAB],
    activeTabId: 'dashboard',
    splitOpen: false,
    secondaryTabId: null,
    splitRatio: 0.5,
    expandedFolders: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface WorkspaceStore {
  activeWorldId: string | null;
  sidebarOpen: boolean;
  sidebarWidth: number;
  uiSettings: UiSettings;
  layouts: Record<string, WorldLayoutState>;
  saveStatuses: Record<string, SaveStatus>;
  focusedPane: 'primary' | 'secondary';
  toasts: ToastItem[];

  setActiveWorldId: (worldId: string | null) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setUiSettings: (partial: Partial<UiSettings>) => void;
  replaceUiSettings: (settings: UiSettings) => void;
  setFocusedPane: (pane: 'primary' | 'secondary') => void;
  setSaveStatus: (docId: string, status: SaveStatus) => void;

  // Layout helpers
  ensureWorldLayout: (worldId: string, defaultExpandedFolderIds?: string[]) => void;
  pruneMissingDocs: (worldId: string, validDocIds: Set<string>) => void;
  openDocumentTab: (
    worldId: string,
    docId: string,
    title: string,
    targetPane?: 'primary' | 'secondary'
  ) => void;
  openDashboardTab: (worldId: string) => void;
  openToolTab: (worldId: string, tool: WorkspaceToolKind, title: string) => void;
  openNewTab: (worldId: string) => void;
  setActiveTab: (worldId: string, tabId: string, pane?: 'primary' | 'secondary') => void;
  closeTab: (worldId: string, tabId: string) => void;
  reorderTabs: (worldId: string, fromId: string, toId: string) => void;
  syncDocumentTitle: (worldId: string, docId: string, title: string) => void;
  removeDocumentTabs: (worldId: string, docId: string) => void;
  toggleSplitPane: (worldId: string) => void;
  setSplitRatio: (worldId: string, ratio: number) => void;
  toggleFolderExpanded: (worldId: string, folderId: string) => void;
  setFolderExpanded: (worldId: string, folderId: string, expanded: boolean) => void;
  removeWorldLayout: (worldId: string) => void;

  // Toasts
  pushToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: string) => void;
}

export const useWorkspaceStore = create<WorkspaceStore>()(
  persist(
    (set) => ({
      activeWorldId: null,
      sidebarOpen: true,
      sidebarWidth: 272,
      uiSettings: {
        font_scale: 'md',
        editor_width: 'comfortable',
        sidebar_compact: false,
        accent_override: null,
        entity_detection_preview: true,
      },
      layouts: {},
      saveStatuses: {},
      focusedPane: 'primary',
      toasts: [],

      setActiveWorldId: (worldId) => set({ activeWorldId: worldId, focusedPane: 'primary' }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      setSidebarWidth: (width) =>
        set({ sidebarWidth: Math.min(440, Math.max(210, Math.round(width))) }),
      setUiSettings: (partial) =>
        set((s) => ({ uiSettings: { ...s.uiSettings, ...partial } })),
      replaceUiSettings: (settings) => set({ uiSettings: settings }),
      setFocusedPane: (pane) => set({ focusedPane: pane }),
      setSaveStatus: (docId, status) =>
        set((s) => ({ saveStatuses: { ...s.saveStatuses, [docId]: status } })),

      ensureWorldLayout: (worldId, defaultExpandedFolderIds) =>
        set((s) => {
          if (s.layouts[worldId]) return s;
          const layout = defaultWorldLayout();
          if (defaultExpandedFolderIds?.length) {
            layout.expandedFolders = defaultExpandedFolderIds;
          }
          return { layouts: { ...s.layouts, [worldId]: layout } };
        }),

      pruneMissingDocs: (worldId, validDocIds) =>
        set((s) => {
          const layout = s.layouts[worldId];
          if (!layout) return s;
          const tabs = layout.tabs.filter(
            (t) => t.kind !== 'document' || validDocIds.has(t.docId)
          );
          const nextTabs = tabs.length > 0 ? tabs : [DASHBOARD_TAB];
          const validTabIds = new Set(nextTabs.map((t) => t.id));
          const activeTabId = validTabIds.has(layout.activeTabId)
            ? layout.activeTabId
            : nextTabs[0].id;
          const secondaryTabId =
            layout.secondaryTabId && validTabIds.has(layout.secondaryTabId)
              ? layout.secondaryTabId
              : null;
          return {
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs, activeTabId, secondaryTabId },
            },
          };
        }),

      openDocumentTab: (worldId, docId, title, targetPane) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const existing = layout.tabs.find(
            (t) => t.kind === 'document' && t.docId === docId
          );
          let nextTabs = layout.tabs;
          let tabId = existing?.id;

          if (!tabId) {
            tabId = `doc:${docId}`;
            const newTab: WorkspaceTab = { id: tabId, kind: 'document', docId, title };
            // Replace an active "new" tab in place if opening from New Tab view
            const activeTab = layout.tabs.find((t) => t.id === layout.activeTabId);
            if (!targetPane && activeTab?.kind === 'new') {
              nextTabs = layout.tabs.map((t) => (t.id === activeTab.id ? newTab : t));
            } else {
              nextTabs = [...layout.tabs, newTab];
            }
          }

          const pane = targetPane ?? (layout.splitOpen ? s.focusedPane : 'primary');
          if (pane === 'secondary') {
            return {
              focusedPane: 'secondary',
              layouts: {
                ...s.layouts,
                [worldId]: {
                  ...layout,
                  tabs: nextTabs,
                  splitOpen: true,
                  secondaryTabId: tabId,
                },
              },
            };
          }

          return {
            focusedPane: 'primary',
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs, activeTabId: tabId },
            },
          };
        }),

      openDashboardTab: (worldId) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const exists = layout.tabs.some((t) => t.id === 'dashboard');
          const nextTabs = exists ? layout.tabs : [DASHBOARD_TAB, ...layout.tabs];
          return {
            focusedPane: 'primary',
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs, activeTabId: 'dashboard' },
            },
          };
        }),

      openToolTab: (worldId, tool, title) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const tabId = `tool:${tool}`;
          const exists = layout.tabs.some((t) => t.id === tabId);
          const nextTabs: WorkspaceTab[] = exists
            ? layout.tabs
            : [...layout.tabs, { id: tabId, kind: 'tool', tool, title }];
          return {
            focusedPane: 'primary',
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs, activeTabId: tabId },
            },
          };
        }),

      openNewTab: (worldId) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const existingNew = layout.tabs.find((t) => t.kind === 'new');
          if (existingNew) {
            return {
              focusedPane: 'primary',
              layouts: {
                ...s.layouts,
                [worldId]: { ...layout, activeTabId: existingNew.id },
              },
            };
          }
          const newTab: WorkspaceTab = {
            id: makeId('new'),
            kind: 'new',
            title: 'New Tab',
          };
          return {
            focusedPane: 'primary',
            layouts: {
              ...s.layouts,
              [worldId]: {
                ...layout,
                tabs: [...layout.tabs, newTab],
                activeTabId: newTab.id,
              },
            },
          };
        }),

      setActiveTab: (worldId, tabId, pane) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const target = pane ?? 'primary';
          if (target === 'secondary') {
            return {
              focusedPane: 'secondary',
              layouts: {
                ...s.layouts,
                [worldId]: { ...layout, secondaryTabId: tabId, splitOpen: true },
              },
            };
          }
          return {
            focusedPane: 'primary',
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, activeTabId: tabId },
            },
          };
        }),

      closeTab: (worldId, tabId) =>
        set((s) => {
          const layout = s.layouts[worldId];
          if (!layout) return s;
          const idx = layout.tabs.findIndex((t) => t.id === tabId);
          if (idx === -1) return s;
          let nextTabs = layout.tabs.filter((t) => t.id !== tabId);
          if (nextTabs.length === 0) {
            nextTabs = [DASHBOARD_TAB];
          }
          let activeTabId = layout.activeTabId;
          if (activeTabId === tabId) {
            const fallback = nextTabs[Math.min(idx, nextTabs.length - 1)];
            activeTabId = fallback.id;
          }
          let secondaryTabId = layout.secondaryTabId;
          let splitOpen = layout.splitOpen;
          if (nextTabs.length <= 1) {
            secondaryTabId = null;
            splitOpen = false;
          } else if (secondaryTabId === tabId) {
            const alt = nextTabs.find((t) => t.id !== activeTabId) ?? null;
            secondaryTabId = alt ? alt.id : null;
            if (!alt) splitOpen = false;
          }
          return {
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs, activeTabId, secondaryTabId, splitOpen },
            },
          };
        }),

      reorderTabs: (worldId, fromId, toId) =>
        set((s) => {
          if (fromId === toId) return s;
          const layout = s.layouts[worldId];
          if (!layout) return s;
          const fromIdx = layout.tabs.findIndex((t) => t.id === fromId);
          const toIdx = layout.tabs.findIndex((t) => t.id === toId);
          if (fromIdx === -1 || toIdx === -1) return s;
          const nextTabs = [...layout.tabs];
          const [moved] = nextTabs.splice(fromIdx, 1);
          nextTabs.splice(toIdx, 0, moved);
          return {
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs },
            },
          };
        }),

      syncDocumentTitle: (worldId, docId, title) =>
        set((s) => {
          const layout = s.layouts[worldId];
          if (!layout) return s;
          const nextTabs = layout.tabs.map((t) =>
            t.kind === 'document' && t.docId === docId ? { ...t, title } : t
          );
          return {
            layouts: {
              ...s.layouts,
              [worldId]: { ...layout, tabs: nextTabs },
            },
          };
        }),

      removeDocumentTabs: (worldId, docId) =>
        set((s) => {
          const layout = s.layouts[worldId];
          if (!layout) return s;
          const targetId = `doc:${docId}`;
          const nextTabs = layout.tabs.filter(
            (t) => !(t.kind === 'document' && t.docId === docId)
          );
          const finalTabs = nextTabs.length > 0 ? nextTabs : [DASHBOARD_TAB];
          const valid = new Set(finalTabs.map((t) => t.id));
          const activeTabId = valid.has(layout.activeTabId)
            ? layout.activeTabId
            : finalTabs[0].id;
          const secondaryTabId =
            layout.secondaryTabId && layout.secondaryTabId !== targetId && valid.has(layout.secondaryTabId)
              ? layout.secondaryTabId
              : null;
          return {
            layouts: {
              ...s.layouts,
              [worldId]: {
                ...layout,
                tabs: finalTabs,
                activeTabId,
                secondaryTabId,
                splitOpen: secondaryTabId ? layout.splitOpen : false,
              },
            },
          };
        }),

      toggleSplitPane: (worldId) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          if (layout.splitOpen) {
            return {
              focusedPane: 'primary',
              layouts: {
                ...s.layouts,
                [worldId]: { ...layout, splitOpen: false },
              },
            };
          }
          // Pick a different open tab for the right pane if available, otherwise duplicate dashboard or create new tab
          const other = layout.tabs.find((t) => t.id !== layout.activeTabId);
          let nextTabs = layout.tabs;
          let secondaryTabId = other?.id ?? null;
          if (!secondaryTabId) {
            const newTab: WorkspaceTab = {
              id: makeId('new'),
              kind: 'new',
              title: 'New Tab',
            };
            nextTabs = [...layout.tabs, newTab];
            secondaryTabId = newTab.id;
          }
          return {
            focusedPane: 'secondary',
            layouts: {
              ...s.layouts,
              [worldId]: {
                ...layout,
                tabs: nextTabs,
                splitOpen: true,
                secondaryTabId,
              },
            },
          };
        }),

      setSplitRatio: (worldId, ratio) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const clamped = Math.min(0.75, Math.max(0.25, ratio));
          return {
            layouts: { ...s.layouts, [worldId]: { ...layout, splitRatio: clamped } },
          };
        }),

      toggleFolderExpanded: (worldId, folderId) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const exists = layout.expandedFolders.includes(folderId);
          const expandedFolders = exists
            ? layout.expandedFolders.filter((id) => id !== folderId)
            : [...layout.expandedFolders, folderId];
          return {
            layouts: { ...s.layouts, [worldId]: { ...layout, expandedFolders } },
          };
        }),

      setFolderExpanded: (worldId, folderId, expanded) =>
        set((s) => {
          const layout = s.layouts[worldId] ?? defaultWorldLayout();
          const exists = layout.expandedFolders.includes(folderId);
          if (expanded === exists) return s;
          const expandedFolders = expanded
            ? [...layout.expandedFolders, folderId]
            : layout.expandedFolders.filter((id) => id !== folderId);
          return {
            layouts: { ...s.layouts, [worldId]: { ...layout, expandedFolders } },
          };
        }),

      removeWorldLayout: (worldId) =>
        set((s) => {
          const { [worldId]: _removed, ...rest } = s.layouts;
          return { layouts: rest };
        }),

      pushToast: (kind, message) =>
        set((s) => ({
          toasts: [...s.toasts.slice(-4), { id: makeId('toast'), kind, message }],
        })),

      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: 'worldforge-workspace-v1',
      partialize: (state) => ({
        activeWorldId: state.activeWorldId,
        sidebarOpen: state.sidebarOpen,
        sidebarWidth: state.sidebarWidth,
        uiSettings: state.uiSettings,
        layouts: state.layouts,
      }),
    }
  )
);
