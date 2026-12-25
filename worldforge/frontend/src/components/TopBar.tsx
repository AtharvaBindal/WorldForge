import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Columns2,
  FileText,
  Globe,
  LayoutDashboard,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Sparkles,
  X,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { SaveStatus, World, WorkspaceTab } from '../types';

interface TopBarProps {
  worlds: World[];
  activeWorld: World | null;
  tabs: WorkspaceTab[];
  activeTabId: string;
  secondaryTabId: string | null;
  splitOpen: boolean;
  sidebarOpen: boolean;
  globalSaveStatus: SaveStatus | null;
  onToggleSidebar: () => void;
  onSelectWorld: (worldId: string) => void;
  onCreateWorld: () => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onToggleSplit: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  worlds,
  activeWorld,
  tabs,
  activeTabId,
  secondaryTabId,
  splitOpen,
  sidebarOpen,
  globalSaveStatus,
  onToggleSidebar,
  onSelectWorld,
  onCreateWorld,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onReorderTabs,
  onToggleSplit,
  onOpenSearch,
  onOpenSettings,
}) => {
  const [worldMenuOpen, setWorldMenuOpen] = useState(false);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!worldMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setWorldMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [worldMenuOpen]);

  return (
    <header className="wf-panel flex h-12 shrink-0 items-center gap-2 border-b px-2.5">
      {/* Sidebar toggle */}
      <button
        type="button"
        onClick={onToggleSidebar}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
          sidebarOpen
            ? 'border-transparent text-slate-300 hover:bg-slate-800 hover:text-white'
            : 'border-slate-700/80 bg-slate-800/50 text-white'
        }`}
        title="Toggle sidebar (Ctrl+B)"
        aria-label="Toggle sidebar"
      >
        <PanelLeft className="h-4 w-4" />
      </button>

      {/* Brand mark */}
      <div className="hidden shrink-0 items-center gap-1.5 pr-1 sm:flex">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--wf-accent)] text-white shadow-sm">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-3.5 w-3.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3l7 4v10l-7 4-7-4V7l7-4z" />
            <path d="M12 12l7-5M12 12v9M12 12L5 7" />
          </svg>
        </div>
        <span className="text-xs font-bold tracking-wide text-slate-200">
          WorldForge
        </span>
      </div>

      {/* Divider */}
      <div className="hidden h-5 w-px bg-slate-800 sm:block" />

      {/* World Switcher */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setWorldMenuOpen((v) => !v)}
          className="flex h-8 max-w-[190px] items-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-900/70 px-2.5 text-xs font-medium text-slate-100 transition hover:border-slate-600 hover:bg-slate-800/80"
          aria-haspopup="menu"
          aria-expanded={worldMenuOpen}
        >
          <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--wf-accent-hover)]" />
          <span className="truncate">{activeWorld ? activeWorld.name : 'Select World'}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>

        {worldMenuOpen && (
          <div
            role="menu"
            className="absolute left-0 top-10 z-40 w-64 overflow-hidden rounded-xl border border-slate-700/80 bg-[#141a26] p-1.5 shadow-2xl"
          >
            <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Workspaces ({worlds.length})
            </div>
            <div className="max-h-60 overflow-y-auto">
              {worlds.map((w) => {
                const isActive = w.id === activeWorld?.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectWorld(w.id);
                      setWorldMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      isActive
                        ? 'bg-[var(--wf-accent-soft)] text-white'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{w.name}</div>
                      <div className="truncate text-[10px] text-slate-400">
                        {w.genre} · {w.stats?.document_count ?? 0} docs
                      </div>
                    </div>
                    {isActive && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wf-accent-hover)]" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="my-1 border-t border-slate-800" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setWorldMenuOpen(false);
                onCreateWorld();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--wf-accent-hover)] hover:bg-slate-800/80"
            >
              <Plus className="h-3.5 w-3.5" />
              Create New World
            </button>
          </div>
        )}
      </div>

      {/* Tabs strip */}
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1">
        {tabs.map((tab) => {
          const isPrimary = tab.id === activeTabId;
          const isSecondary = splitOpen && tab.id === secondaryTabId;
          const Icon =
            tab.kind === 'dashboard'
              ? LayoutDashboard
              : tab.kind === 'new'
                ? Sparkles
                : FileText;
          return (
            <div
              key={tab.id}
              draggable
              onDragStart={(e) => {
                setDragTabId(tab.id);
                e.dataTransfer.setData('text/wf-tab', tab.id);
              }}
              onDragOver={(e) => {
                if (dragTabId && dragTabId !== tab.id) e.preventDefault();
              }}
              onDrop={(e) => {
                const from = e.dataTransfer.getData('text/wf-tab') || dragTabId;
                if (from && from !== tab.id) onReorderTabs(from, tab.id);
                setDragTabId(null);
              }}
              onDragEnd={() => setDragTabId(null)}
              onClick={() => onSelectTab(tab.id)}
              title={tab.title}
              className={`group flex h-8 max-w-[180px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs transition ${
                isPrimary
                  ? 'border-[var(--wf-accent-ring)] bg-[var(--wf-accent-soft)] text-white'
                  : isSecondary
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-100'
                    : 'border-transparent bg-slate-800/35 text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span className="truncate font-medium">{tab.title}</span>
              {(tabs.length > 1 || tab.kind !== 'dashboard') && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className="ml-0.5 rounded p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100"
                  aria-label={`Close tab ${tab.title}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        {activeWorld && (
          <button
            type="button"
            onClick={onNewTab}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            title="New tab (Ctrl+T)"
            aria-label="New tab"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Right actions */}
      <div className="flex shrink-0 items-center gap-1.5">
        {globalSaveStatus && (
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium md:flex ${
              globalSaveStatus === 'saving'
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                : globalSaveStatus === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : globalSaveStatus === 'dirty'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {globalSaveStatus === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
            {globalSaveStatus === 'saved' && <CheckCircle2 className="h-3 w-3" />}
            {(globalSaveStatus === 'error' || globalSaveStatus === 'dirty') && (
              <AlertCircle className="h-3 w-3" />
            )}
            <span>
              {globalSaveStatus === 'saving'
                ? 'Saving…'
                : globalSaveStatus === 'error'
                  ? 'Save error'
                  : globalSaveStatus === 'dirty'
                    ? 'Unsaved'
                    : 'Saved'}
            </span>
          </div>
        )}

        {activeWorld && (
          <>
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-900/60 px-2.5 text-xs text-slate-300 hover:border-slate-600 hover:text-white"
              title="Search world (Ctrl+K)"
              aria-label="Search world"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden rounded border border-slate-700 bg-slate-800 px-1 py-0.2 font-mono text-[10px] text-slate-400 lg:inline">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onToggleSplit}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                splitOpen
                  ? 'border-[var(--wf-accent-ring)] bg-[var(--wf-accent-soft)] text-white'
                  : 'border-transparent text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Toggle split pane (Ctrl+\)"
              aria-label="Toggle split pane"
            >
              <Columns2 className="h-4 w-4" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
          title="Settings & preferences"
          aria-label="Settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
