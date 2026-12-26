import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Plus, X, AlertCircle, RefreshCw } from 'lucide-react';
import { api } from './api/client';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContinuityReviewView } from './components/ContinuityReviewView';
import { Dashboard } from './components/Dashboard';
import { DocumentPane } from './components/DocumentPane';
import { MapsView } from './components/MapsView';
import { NewTabView } from './components/NewTabView';
import { SearchModal } from './components/SearchModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { StoryImportView } from './components/StoryImportView';
import { TablesView, WikiView } from './components/TableAndWikiView';
import { TimelinesView } from './components/TimelinesView';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { InfiniteCanvasView, RelationshipTreesView } from './components/TreesAndCanvasView';
import { UniverseAskView } from './components/UniverseAskView';
import { UtilitiesView } from './components/UtilitiesView';
import { WorldGraphView } from './components/WorldGraphView';
import { WorldModal } from './components/WorldModal';
import { ArchiveView, DiagnosticsView, ImportExportView } from './components/WorkspaceOpsViews';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import type {
  AccentColor,
  DocType,
  EntityType,
  Folder,
  SaveStatus,
  UiSettings,
  World,
  WorldDocument,
  WorkspaceTab,
} from './types';

export default function App() {
  const {
    activeWorldId,
    sidebarOpen,
    sidebarWidth,
    uiSettings,
    layouts,
    saveStatuses,
    focusedPane,
    setActiveWorldId,
    toggleSidebar,
    setSidebarWidth,
    setUiSettings,
    replaceUiSettings,
    setFocusedPane,
    setSaveStatus,
    ensureWorldLayout,
    pruneMissingDocs,
    openDocumentTab,
    openDashboardTab,
    openToolTab,
    openNewTab,
    setActiveTab,
    closeTab,
    reorderTabs,
    syncDocumentTitle,
    removeDocumentTabs,
    toggleSplitPane,
    setSplitRatio,
    toggleFolderExpanded,
    setFolderExpanded,
    removeWorldLayout,
    pushToast,
  } = useWorkspaceStore();

  const [worlds, setWorlds] = useState<World[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [documents, setDocuments] = useState<WorldDocument[]>([]);
  const [entityTypes, setEntityTypes] = useState<EntityType[]>([]);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState('');

  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [worldModalOpen, setWorldModalOpen] = useState(false);

  const [archiveTargetDoc, setArchiveTargetDoc] = useState<WorldDocument | null>(null);
  const [deleteTargetFolder, setDeleteTargetFolder] = useState<Folder | null>(null);
  const [deleteWorldConfirm, setDeleteWorldConfirm] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const flushMapRef = useRef<Map<string, () => Promise<void>>>(new Map());
  const splitContainerRef = useRef<HTMLDivElement>(null);

  const registerFlush = useCallback((docId: string, fn: () => Promise<void>) => {
    flushMapRef.current.set(docId, fn);
  }, []);

  const activeWorld = useMemo(
    () => worlds.find((w) => w.id === activeWorldId) ?? null,
    [worlds, activeWorldId]
  );

  const effectiveAccent: AccentColor =
    uiSettings.accent_override ?? (activeWorld?.accent_color as AccentColor) ?? 'indigo';

  const layout = activeWorldId ? layouts[activeWorldId] : undefined;
  const tabs: WorkspaceTab[] = layout?.tabs ?? [{ id: 'dashboard', kind: 'dashboard', title: 'Dashboard' }];
  const activeTabId = layout?.activeTabId ?? 'dashboard';
  const splitOpen = layout?.splitOpen ?? false;
  const secondaryTabId = layout?.secondaryTabId ?? null;
  const splitRatio = layout?.splitRatio ?? 0.5;
  const expandedFolders = layout?.expandedFolders ?? [];

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const secondaryTab = secondaryTabId ? tabs.find((t) => t.id === secondaryTabId) ?? null : null;

  const docsById = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const globalSaveStatus: SaveStatus | null = useMemo(() => {
    const openDocIds: string[] = [];
    if (activeTab?.kind === 'document') openDocIds.push(activeTab.docId);
    if (splitOpen && secondaryTab?.kind === 'document') openDocIds.push(secondaryTab.docId);
    if (openDocIds.length === 0) return null;
    const states = openDocIds.map((id) => saveStatuses[id] ?? 'saved');
    if (states.includes('error')) return 'error';
    if (states.includes('saving')) return 'saving';
    if (states.includes('dirty')) return 'dirty';
    return 'saved';
  }, [activeTab, secondaryTab, splitOpen, saveStatuses]);

  // Apply theme, accessibility font & performance mode
  useEffect(() => {
    document.documentElement.dataset.accent = effectiveAccent;
    document.documentElement.dataset.fontScale = uiSettings.font_scale;
    document.documentElement.dataset.fontMode = uiSettings.accessibility_font ?? 'default';
    document.documentElement.dataset.perf = uiSettings.performance_mode ? 'true' : 'false';
  }, [effectiveAccent, uiSettings.font_scale, uiSettings.accessibility_font, uiSettings.performance_mode]);

  const loadWorldData = useCallback(
    async (worldId: string) => {
      try {
        const [fList, dList, tList] = await Promise.all([
          api.listFolders(worldId),
          api.listDocuments(worldId),
          api.listTypes(worldId),
        ]);
        setFolders(fList);
        setDocuments(dList);
        setEntityTypes(tList);
        const topLevelFolderIds = fList.filter((f) => f.parent_folder_id === null).map((f) => f.id);
        ensureWorldLayout(worldId, topLevelFolderIds);
        pruneMissingDocs(worldId, new Set(dList.map((d) => d.id)));
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Failed to load workspace data.');
      }
    },
    [ensureWorldLayout, pruneMissingDocs, pushToast]
  );

  const bootstrap = useCallback(async () => {
    setBootLoading(true);
    setBootError('');
    try {
      const [wList, prefs] = await Promise.all([
        api.listWorlds(),
        api.getPreferences().catch(() => ({} as Record<string, unknown>)),
      ]);
      setWorlds(wList);

      if (prefs && typeof prefs === 'object' && 'ui_settings' in prefs) {
        const remote = prefs.ui_settings as Partial<UiSettings>;
        if (remote && typeof remote === 'object') {
          replaceUiSettings({
            font_scale: remote.font_scale ?? 'md',
            editor_width: remote.editor_width ?? 'comfortable',
            sidebar_compact: Boolean(remote.sidebar_compact),
            accent_override: remote.accent_override ?? null,
            entity_detection_preview: remote.entity_detection_preview ?? true,
            performance_mode: Boolean(remote.performance_mode),
            accessibility_font: remote.accessibility_font ?? 'default',
          });
        }
      }

      if (wList.length > 0) {
        const savedId = useWorkspaceStore.getState().activeWorldId;
        const target = wList.find((w) => w.id === savedId) ?? wList[0];
        setActiveWorldId(target.id);
        await loadWorldData(target.id);
      } else {
        setActiveWorldId(null);
        setFolders([]);
        setDocuments([]);
        setEntityTypes([]);
      }
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Could not reach the WorldForge backend API.');
    } finally {
      setBootLoading(false);
    }
  }, [loadWorldData, replaceUiSettings, setActiveWorldId]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k' && activeWorldId) {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (key === 't' && activeWorldId) {
        e.preventDefault();
        openNewTab(activeWorldId);
      } else if (key === 'b') {
        e.preventDefault();
        toggleSidebar();
      } else if (key === '\\' && activeWorldId) {
        e.preventDefault();
        toggleSplitPane(activeWorldId);
      } else if (key === 's') {
        e.preventDefault();
        const promises = Array.from(flushMapRef.current.values()).map((fn) => fn());
        void Promise.all(promises).then(() => pushToast('success', 'All changes saved.'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeWorldId, openNewTab, toggleSidebar, toggleSplitPane, pushToast]);

  const handleSelectWorld = async (worldId: string) => {
    if (worldId === activeWorldId) return;
    await Promise.all(Array.from(flushMapRef.current.values()).map((fn) => fn()));
    setActiveWorldId(worldId);
    await loadWorldData(worldId);
  };

  const refreshWorldList = async () => setWorlds(await api.listWorlds());

  const handleCreateWorld = async (payload: { name: string; description: string; genre: string; accent_color: AccentColor }) => {
    const created = await api.createWorld(payload);
    setWorlds((prev) => [created, ...prev]);
    setActiveWorldId(created.id);
    await loadWorldData(created.id);
    pushToast('success', `Created world “${created.name}”.`);
  };

  const handleSaveWorldInfo = async (payload: { name: string; description: string; genre: string; accent_color: AccentColor }) => {
    if (!activeWorld) return;
    const updated = await api.updateWorld(activeWorld.id, payload);
    setWorlds((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
    pushToast('success', 'World info saved.');
  };

  const handleDeleteWorld = async () => {
    if (!activeWorld) return;
    setConfirmBusy(true);
    try {
      const removedId = activeWorld.id;
      const removedName = activeWorld.name;
      await api.deleteWorld(removedId);
      removeWorldLayout(removedId);
      const remaining = worlds.filter((w) => w.id !== removedId);
      setWorlds(remaining);
      setDeleteWorldConfirm(false);
      setSettingsOpen(false);
      if (remaining.length > 0) {
        setActiveWorldId(remaining[0].id);
        await loadWorldData(remaining[0].id);
      } else {
        setActiveWorldId(null);
        setFolders([]);
        setDocuments([]);
      }
      pushToast('info', `Deleted world “${removedName}”.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to delete world.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleUpdateUiSettings = async (partial: Partial<UiSettings>) => {
    const next = { ...uiSettings, ...partial };
    setUiSettings(partial);
    try {
      await api.setUiSettings(next);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to persist UI preference.');
    }
  };

  const handleCreateDocument = async (docType: DocType, folderId: string | null = null) => {
    if (!activeWorldId) return;
    try {
      const label = docType.charAt(0).toUpperCase() + docType.slice(1);
      const created = await api.createDocument(activeWorldId, {
        title: `Untitled ${label}`,
        doc_type: docType,
        folder_id: folderId,
        summary: '',
        content: { body: '' },
      });
      setDocuments((prev) => [created, ...prev]);
      if (folderId) setFolderExpanded(activeWorldId, folderId, true);
      openDocumentTab(activeWorldId, created.id, created.title);
      void refreshWorldList();
      pushToast('success', `Created ${label.toLowerCase()}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create document.');
    }
  };

  const handleDocumentSaved = useCallback(
    (updated: WorldDocument) => {
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      syncDocumentTitle(updated.world_id, updated.id, updated.title);
    },
    [syncDocumentTitle]
  );

  const handleDuplicateDocument = async (docId: string) => {
    if (!activeWorldId) return;
    try {
      const copy = await api.duplicateDocument(docId);
      setDocuments((prev) => [copy, ...prev]);
      openDocumentTab(activeWorldId, copy.id, copy.title);
      void refreshWorldList();
      pushToast('success', `Duplicated as “${copy.title}”.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to duplicate.');
    }
  };

  const handleMoveDocument = async (docId: string, folderId: string | null) => {
    try {
      const updated = await api.updateDocument(docId, {
        folder_id: folderId ?? undefined,
        move_to_root: folderId === null,
      });
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      if (activeWorldId && folderId) setFolderExpanded(activeWorldId, folderId, true);
      pushToast('success', folderId ? 'Moved document to folder.' : 'Moved document to root.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to move document.');
    }
  };

  const handleArchiveDocumentConfirm = async () => {
    if (!archiveTargetDoc || !activeWorldId) return;
    setConfirmBusy(true);
    try {
      await api.archiveDocument(archiveTargetDoc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== archiveTargetDoc.id));
      removeDocumentTabs(activeWorldId, archiveTargetDoc.id);
      flushMapRef.current.delete(archiveTargetDoc.id);
      pushToast('info', `Moved “${archiveTargetDoc.title}” to Archive.`);
      setArchiveTargetDoc(null);
      void refreshWorldList();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to archive document.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleCreateFolder = async (name: string, parentFolderId: string | null = null) => {
    if (!activeWorldId) return;
    try {
      const created = await api.createFolder(activeWorldId, { name, parent_folder_id: parentFolderId });
      setFolders((prev) => [...prev, created]);
      setFolderExpanded(activeWorldId, created.id, true);
      if (parentFolderId) setFolderExpanded(activeWorldId, parentFolderId, true);
      void refreshWorldList();
      pushToast('success', `Created folder “${created.name}”.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create folder.');
    }
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    try {
      const updated = await api.updateFolder(folderId, { name });
      setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to rename folder.');
    }
  };

  const handleMoveFolder = async (folderId: string, parentFolderId: string | null) => {
    try {
      const updated = await api.updateFolder(folderId, {
        parent_folder_id: parentFolderId ?? undefined,
        move_to_root: parentFolderId === null,
      });
      setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      if (activeWorldId && parentFolderId) setFolderExpanded(activeWorldId, parentFolderId, true);
      pushToast('success', parentFolderId ? 'Folder moved.' : 'Folder moved to root.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Cannot move folder there.');
    }
  };

  const handleDeleteFolderConfirm = async () => {
    if (!deleteTargetFolder || !activeWorldId) return;
    setConfirmBusy(true);
    try {
      const res = await api.deleteFolder(deleteTargetFolder.id);
      const [fList, dList] = await Promise.all([
        api.listFolders(activeWorldId),
        api.listDocuments(activeWorldId),
      ]);
      setFolders(fList);
      setDocuments(dList);
      pushToast(
        'info',
        `Deleted “${deleteTargetFolder.name}” (${res.reparented_documents} doc(s) & ${res.reparented_folders} folder(s) kept safely).`
      );
      setDeleteTargetFolder(null);
      void refreshWorldList();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to delete folder.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const startSplitResize = (e: React.MouseEvent) => {
    if (!activeWorldId || !splitContainerRef.current) return;
    e.preventDefault();
    const rect = splitContainerRef.current.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => setSplitRatio(activeWorldId, (ev.clientX - rect.left) / rect.width);
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderTabContent = (tab: WorkspaceTab | null) => {
    if (!tab || !activeWorld || !activeWorldId) return null;

    if (tab.kind === 'dashboard') {
      return (
        <Dashboard
          world={activeWorld}
          folders={folders}
          documents={documents}
          onCreateDocument={(t) => void handleCreateDocument(t, null)}
          onCreateFolder={() => void handleCreateFolder('New Folder', null)}
          onOpenDocument={(doc) => openDocumentTab(activeWorldId, doc.id, doc.title)}
          onOpenTool={(tool, title) => openToolTab(activeWorldId, tool, title)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      );
    }

    if (tab.kind === 'new') {
      return (
        <NewTabView
          worldName={activeWorld.name}
          documents={documents}
          onCreateDocument={(t) => void handleCreateDocument(t, null)}
          onOpenDocument={(doc) => openDocumentTab(activeWorldId, doc.id, doc.title)}
          onOpenDashboard={() => openDashboardTab(activeWorldId)}
          onOpenSearch={() => setSearchOpen(true)}
        />
      );
    }

    if (tab.kind === 'tool') {
      switch (tab.tool) {
        case 'import_center':
          return (
            <StoryImportView
              worldId={activeWorldId}
              onWorldUpdated={() => loadWorldData(activeWorldId)}
              onOpenTool={(tool, title) => openToolTab(activeWorldId, tool, title)}
              onNotify={(m) => pushToast('success', m)}
              onError={(m) => pushToast('error', m)}
            />
          );
        case 'continuity':
          return (
            <ContinuityReviewView
              worldId={activeWorldId}
              onNotify={(m) => pushToast('success', m)}
              onError={(m) => pushToast('error', m)}
            />
          );
        case 'ask':
          return (
            <UniverseAskView
              worldId={activeWorldId}
              onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)}
              onError={(m) => pushToast('error', m)}
            />
          );
        case 'graph':
          return <WorldGraphView worldId={activeWorldId} entityTypes={entityTypes} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'timelines':
          return <TimelinesView worldId={activeWorldId} documents={documents} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'maps':
          return <MapsView worldId={activeWorldId} documents={documents} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'trees':
          return <RelationshipTreesView worldId={activeWorldId} documents={documents} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'canvas':
          return <InfiniteCanvasView worldId={activeWorldId} documents={documents} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'table':
          return <TablesView documents={documents} onUpdated={handleDocumentSaved} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'wiki':
          return <WikiView world={activeWorld} documents={documents} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'utilities':
          return (
            <UtilitiesView
              worldId={activeWorldId}
              documents={documents}
              onNotify={(m) => pushToast('success', m)}
              onCreateCardFromUtility={async (title, docType, body) => {
                const created = await api.createDocument(activeWorldId, { title, doc_type: docType, content: { body } });
                setDocuments((prev) => [created, ...prev]);
                openDocumentTab(activeWorldId, created.id, created.title);
                pushToast('success', `Created “${created.title}”.`);
              }}
            />
          );
        case 'archive':
          return <ArchiveView worldId={activeWorldId} onRestored={() => loadWorldData(activeWorldId)} onNotify={(m) => pushToast('success', m)} />;
        case 'diagnostics':
          return <DiagnosticsView worldId={activeWorldId} onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)} />;
        case 'import_export':
          return <ImportExportView worldId={activeWorldId} onImported={() => loadWorldData(activeWorldId)} onNotify={(m) => pushToast('success', m)} />;
      }
    }

    const doc = docsById.get(tab.docId);
    if (!doc) {
      return (
        <div className="flex h-full items-center justify-center p-8 text-sm text-slate-400">
          This document is no longer available.
        </div>
      );
    }

    return (
      <DocumentPane
        doc={doc}
        allDocs={documents}
        folders={folders}
        entityTypes={entityTypes}
        editorWidth={uiSettings.editor_width}
        entityDetectionEnabled={uiSettings.entity_detection_preview}
        onDocumentSaved={handleDocumentSaved}
        onStatusChange={setSaveStatus}
        onDuplicate={(id) => void handleDuplicateDocument(id)}
        onRequestArchive={setArchiveTargetDoc}
        onOpenDocument={(id, t) => openDocumentTab(activeWorldId, id, t)}
        onOpenTool={(tool, t) => openToolTab(activeWorldId, tool, t)}
        onError={(m) => pushToast('error', m)}
        onNotify={(m) => pushToast('success', m)}
        registerFlush={registerFlush}
      />
    );
  };

  const folderDeleteChildCounts = useMemo(() => {
    if (!deleteTargetFolder) return { docs: 0, subfolders: 0 };
    return {
      docs: documents.filter((d) => d.folder_id === deleteTargetFolder.id).length,
      subfolders: folders.filter((f) => f.parent_folder_id === deleteTargetFolder.id).length,
    };
  }, [deleteTargetFolder, documents, folders]);

  if (bootLoading) {
    return (
      <div className="wf-ambient-bg flex h-full items-center justify-center text-sm text-slate-300">
        Loading WorldForge…
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="wf-ambient-bg flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-300">
          <AlertCircle className="h-6 w-6" />
        </div>
        <div className="max-w-md space-y-1">
          <h1 className="text-lg font-semibold text-white">Backend Connection Error</h1>
          <p className="text-sm text-slate-400">{bootError}</p>
          <p className="text-xs text-slate-500">
            Verify that the backend API service is reachable at <code>/api/health</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void bootstrap()}
          className="flex items-center gap-2 rounded-lg bg-[var(--wf-accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--wf-accent-hover)]"
        >
          <RefreshCw className="h-4 w-4" />
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div className="wf-ambient-bg relative flex h-full flex-col overflow-hidden text-slate-100">
      {/* Drifting Liquid Glass Ambient Aurora Orbs */}
      <div aria-hidden="true" className="wf-orb wf-orb-1" />
      <div aria-hidden="true" className="wf-orb wf-orb-2" />
      <div aria-hidden="true" className="wf-orb wf-orb-3" />

      <div className="relative z-10 flex h-full flex-col overflow-hidden p-2 gap-2">
      <TopBar
        worlds={worlds}
        activeWorld={activeWorld}
        tabs={tabs}
        activeTabId={activeTabId}
        secondaryTabId={secondaryTabId}
        splitOpen={splitOpen}
        sidebarOpen={sidebarOpen}
        globalSaveStatus={globalSaveStatus}
        onToggleSidebar={toggleSidebar}
        onSelectWorld={(id) => void handleSelectWorld(id)}
        onCreateWorld={() => setWorldModalOpen(true)}
        onSelectTab={(tabId) => activeWorldId && setActiveTab(activeWorldId, tabId, 'primary')}
        onCloseTab={(tabId) => activeWorldId && closeTab(activeWorldId, tabId)}
        onNewTab={() => activeWorldId && openNewTab(activeWorldId)}
        onOpenTool={(tool, title) => activeWorldId && openToolTab(activeWorldId, tool, title)}
        onReorderTabs={(from, to) => activeWorldId && reorderTabs(activeWorldId, from, to)}
        onToggleSplit={() => activeWorldId && toggleSplitPane(activeWorldId)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {!activeWorld ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--wf-accent-soft)] text-[var(--wf-accent-hover)]">
            <Globe className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Welcome to WorldForge</h1>
          <p className="mt-1.5 max-w-md text-sm text-slate-400">
            No worlds exist yet. Create your first universe workspace to start building.
          </p>
          <button
            type="button"
            onClick={() => setWorldModalOpen(true)}
            className="mt-6 flex items-center gap-2 rounded-lg bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--wf-accent-hover)]"
          >
            <Plus className="h-4 w-4" /> Create Your First World
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-2 overflow-hidden">
          {sidebarOpen && (
            <Sidebar
              width={sidebarWidth}
              compact={uiSettings.sidebar_compact}
              folders={folders}
              documents={documents}
              expandedFolders={expandedFolders}
              activeDocId={activeTab?.kind === 'document' ? activeTab.docId : null}
              dashboardActive={activeTab?.kind === 'dashboard'}
              onResize={setSidebarWidth}
              onOpenDashboard={() => openDashboardTab(activeWorld.id)}
              onOpenDocument={(doc, pane) => openDocumentTab(activeWorld.id, doc.id, doc.title, pane)}
              onCreateDocument={(type, folderId) => void handleCreateDocument(type, folderId)}
              onCreateFolder={handleCreateFolder}
              onRenameFolder={handleRenameFolder}
              onMoveFolder={handleMoveFolder}
              onRequestDeleteFolder={setDeleteTargetFolder}
              onMoveDocument={handleMoveDocument}
              onDuplicateDocument={handleDuplicateDocument}
              onRequestDeleteDocument={setArchiveTargetDoc}
              onToggleFolder={(id) => toggleFolderExpanded(activeWorld.id, id)}
              onOpenSearch={() => setSearchOpen(true)}
            />
          )}

          <main ref={splitContainerRef} className="wf-panel flex min-w-0 flex-1 overflow-hidden rounded-2xl border">
            <section
              style={splitOpen ? { width: `${splitRatio * 100}%` } : undefined}
              onMouseDown={() => setFocusedPane('primary')}
              className={`wf-workspace-glass flex min-w-0 flex-col overflow-hidden transition-[width] duration-75 ${splitOpen ? 'shrink-0' : 'flex-1'} ${
                splitOpen && focusedPane === 'primary' ? 'ring-1 ring-inset ring-[var(--wf-accent-ring)]' : ''
              }`}
            >
              {splitOpen && (
                <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 bg-white/[0.03] px-2.5">
                  <select
                    value={activeTab?.id ?? ''}
                    onChange={(e) => setActiveTab(activeWorld.id, e.target.value, 'primary')}
                    aria-label="Primary pane"
                    className="max-w-[260px] rounded-lg border border-white/10 bg-black/25 px-2 py-0.5 text-xs text-slate-200 outline-none"
                  >
                    {tabs.map((t) => <option key={t.id} value={t.id} className="bg-[#111622]">{t.title}</option>)}
                  </select>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Primary</span>
                </div>
              )}
              <div key={activeTab?.id} className="wf-fade-up min-h-0 flex-1 overflow-hidden">{renderTabContent(activeTab)}</div>
            </section>

            {splitOpen && (
              <>
                <div
                  onMouseDown={startSplitResize}
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize split panes"
                  className="w-1 shrink-0 cursor-col-resize bg-white/10 transition hover:bg-[var(--wf-accent)]"
                />
                <section
                  onMouseDown={() => setFocusedPane('secondary')}
                  className={`wf-workspace-glass flex min-w-0 flex-1 flex-col overflow-hidden ${
                    focusedPane === 'secondary' ? 'ring-1 ring-inset ring-sky-400/40' : ''
                  }`}
                >
                  <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 bg-white/[0.03] px-2.5">
                    <select
                      value={secondaryTab?.id ?? ''}
                      onChange={(e) => setActiveTab(activeWorld.id, e.target.value, 'secondary')}
                      aria-label="Secondary pane"
                      className="max-w-[260px] rounded-lg border border-white/10 bg-black/25 px-2 py-0.5 text-xs text-slate-200 outline-none"
                    >
                      {tabs.map((t) => <option key={t.id} value={t.id} className="bg-[#111622]">{t.title}</option>)}
                    </select>
                    <button type="button" onClick={() => toggleSplitPane(activeWorld.id)} className="wf-glass-btn rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div key={secondaryTab?.id} className="wf-fade-up min-h-0 flex-1 overflow-hidden">{renderTabContent(secondaryTab ?? activeTab)}</div>
                </section>
              </>
            )}
          </main>
        </div>
      )}
      </div>

      <WorldModal open={worldModalOpen} mode="create" onClose={() => setWorldModalOpen(false)} onSubmit={handleCreateWorld} />

      <SearchModal
        open={searchOpen}
        worldId={activeWorldId}
        worldName={activeWorld?.name ?? 'World'}
        onClose={() => setSearchOpen(false)}
        onSelectDocument={(docId, title) => activeWorldId && openDocumentTab(activeWorldId, docId, title)}
        onSelectFolder={(folderId) => activeWorldId && setFolderExpanded(activeWorldId, folderId, true)}
      />

      <SettingsModal
        open={settingsOpen}
        world={activeWorld}
        entityTypes={entityTypes}
        uiSettings={uiSettings}
        onClose={() => setSettingsOpen(false)}
        onSaveWorld={handleSaveWorldInfo}
        onUpdateUiSettings={handleUpdateUiSettings}
        onTypesChanged={async () => {
          if (activeWorldId) setEntityTypes(await api.listTypes(activeWorldId));
        }}
        onRequestDeleteWorld={() => setDeleteWorldConfirm(true)}
      />

      <ConfirmDialog
        open={!!archiveTargetDoc}
        title="Move card to Archive?"
        description={`“${archiveTargetDoc?.title ?? ''}” will be moved to Archive where you can restore it anytime (or permanently delete it).`}
        confirmLabel="Move to Archive"
        busy={confirmBusy}
        onConfirm={() => void handleArchiveDocumentConfirm()}
        onCancel={() => setArchiveTargetDoc(null)}
      />

      <ConfirmDialog
        open={!!deleteTargetFolder}
        title="Delete folder?"
        description={`“${deleteTargetFolder?.name ?? ''}” will be removed. Its ${folderDeleteChildCounts.docs} document(s) and ${folderDeleteChildCounts.subfolders} subfolder(s) will be kept safely and moved up one level.`}
        confirmLabel="Delete Folder"
        danger
        busy={confirmBusy}
        onConfirm={() => void handleDeleteFolderConfirm()}
        onCancel={() => setDeleteTargetFolder(null)}
      />

      <ConfirmDialog
        open={deleteWorldConfirm}
        title={`Delete “${activeWorld?.name ?? ''}”?`}
        description="This permanently removes the entire world along with every folder and document inside it."
        confirmLabel="Delete World"
        danger
        busy={confirmBusy}
        onConfirm={() => void handleDeleteWorld()}
        onCancel={() => setDeleteWorldConfirm(false)}
      />

      <ToastContainer />
    </div>
  );
}
