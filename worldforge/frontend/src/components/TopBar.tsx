import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  ChevronDown,
  Clock as ClockIcon,
  Columns2,
  FileArchive,
  FileText,
  GitBranch,
  Globe,
  LayoutDashboard,
  MapPin,
  MessageSquareText,
  Network,
  PanelLeft,
  Pencil,
  Plus,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Table2,
  Upload,
  Wrench,
  X,
  Loader2,
  AlertCircle,
  WifiOff,
} from 'lucide-react';
import type { SaveStatus, World, WorkspaceTab, WorkspaceToolKind } from '../types';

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
  onOpenTool: (tool: WorkspaceToolKind, title: string) => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onToggleSplit: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

const TOOL_MENU: { id: WorkspaceToolKind; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'import_center', label: 'Story Import Center', icon: FileArchive },
  { id: 'continuity', label: 'Continuity Review', icon: ShieldAlert },
  { id: 'ask', label: 'Ask Universe', icon: MessageSquareText },
  { id: 'graph', label: 'World Graph', icon: Network },
  { id: 'timelines', label: 'Timelines & Calendar', icon: ClockIcon },
  { id: 'maps', label: 'Maps & Travel', icon: MapPin },
  { id: 'trees', label: 'Relationship Trees', icon: GitBranch },
  { id: 'canvas', label: 'Infinite Canvas', icon: Pencil },
  { id: 'table', label: 'Card Table', icon: Table2 },
  { id: 'wiki', label: 'Public Wiki Preview', icon: BookOpen },
  { id: 'utilities', label: 'Writing & Utilities Hub', icon: Wrench },
  { id: 'diagnostics', label: 'Gaps & Daily Question', icon: Activity },
  { id: 'import_export', label: 'Import / Export ZIP', icon: Upload },
  { id: 'archive', label: 'Archive / Restore', icon: Archive },
];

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
  onOpenTool,
  onReorderTabs,
  onToggleSplit,
  onOpenSearch,
  onOpenSettings,
}) => {
  const [worldMenuOpen, setWorldMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [timeStr, setTimeStr] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const [radioOn, setRadioOn] = useState(false);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const audioRef = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeStr(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (audioRef.current) {
        void audioRef.current.ctx.close();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (worldRef.current && !worldRef.current.contains(e.target as Node)) setWorldMenuOpen(false);
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) setToolsMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWorldMenuOpen(false);
        setToolsMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleRadio = () => {
    if (radioOn) {
      if (audioRef.current) {
        void audioRef.current.ctx.close();
        audioRef.current = null;
      }
      setRadioOn(false);
      return;
    }
    try {
      const ctx = new AudioContext();
      const bufferSize = 2 * ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 0.8;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0.08;
      whiteNoise.connect(gain);
      gain.connect(ctx.destination);
      whiteNoise.start(0);
      audioRef.current = { ctx, gain };
      setRadioOn(true);
    } catch {
      setRadioOn(false);
    }
  };

  return (
    <header className="wf-panel flex h-12 shrink-0 items-center gap-1.5 rounded-2xl border px-2.5">
      <button
        type="button"
        onClick={onToggleSidebar}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
          sidebarOpen ? 'border-transparent text-slate-300 hover:bg-slate-800 hover:text-white' : 'border-slate-700/80 bg-slate-800/50 text-white'
        }`}
        title="Toggle sidebar (Ctrl+B)"
        aria-label="Toggle sidebar"
      >
        <PanelLeft className="h-4 w-4" />
      </button>

      {/* Brand */}
      <div className="hidden shrink-0 items-center gap-1.5 pr-1 md:flex">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--wf-accent)] text-white shadow-sm">
          <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l7 4v10l-7 4-7-4V7l7-4z" />
            <path d="M12 12l7-5M12 12v9M12 12L5 7" />
          </svg>
        </div>
        <span className="text-xs font-bold tracking-wide text-slate-200">WorldForge</span>
      </div>

      {/* World Switcher */}
      <div ref={worldRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setWorldMenuOpen((v) => !v)}
          className="flex h-8 max-w-[165px] items-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-900/70 px-2.5 text-xs font-medium text-slate-100 hover:border-slate-600"
        >
          <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--wf-accent-hover)]" />
          <span className="truncate">{activeWorld ? activeWorld.name : 'Select World'}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>

        {worldMenuOpen && (
          <div className="wf-glass-popover absolute left-0 top-10 z-50 w-64 overflow-hidden rounded-2xl p-1.5">
            <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Workspaces ({worlds.length})
            </div>
            <div className="max-h-60 overflow-y-auto">
              {worlds.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => { onSelectWorld(w.id); setWorldMenuOpen(false); }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs ${
                    w.id === activeWorld?.id ? 'bg-[var(--wf-accent-soft)] text-white' : 'text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{w.name}</div>
                    <div className="truncate text-[10px] text-slate-400">{w.genre} · {w.stats?.document_count ?? 0} docs</div>
                  </div>
                </button>
              ))}
            </div>
            <div className="my-1 border-t border-slate-800" />
            <button
              type="button"
              onClick={() => { setWorldMenuOpen(false); onCreateWorld(); }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--wf-accent-hover)] hover:bg-slate-800/80"
            >
              <Plus className="h-3.5 w-3.5" /> Create New World
            </button>
          </div>
        )}
      </div>

      {/* Tools Dropdown */}
      {activeWorld && (
        <div ref={toolsRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setToolsMenuOpen((v) => !v)}
            className="flex h-8 items-center gap-1 rounded-lg border border-slate-700/60 bg-slate-900/70 px-2.5 text-xs font-medium text-slate-200 hover:border-[var(--wf-accent)]"
          >
            <Wrench className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Tools</span>
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>
          {toolsMenuOpen && (
            <div className="wf-glass-popover absolute left-0 top-10 z-50 w-56 rounded-2xl p-1.5">
              {TOOL_MENU.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenTool(item.id, item.label);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--wf-accent-hover)]" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tabs strip */}
      <div className="wf-tab-strip flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1">
        {tabs.map((tab) => {
          const isPrimary = tab.id === activeTabId;
          const isSecondary = splitOpen && tab.id === secondaryTabId;
          const Icon =
            tab.kind === 'dashboard' ? LayoutDashboard : tab.kind === 'new' ? Sparkles : tab.kind === 'tool' ? Wrench : FileText;
          return (
            <div
              key={tab.id}
              draggable
              onDragStart={(e) => { setDragTabId(tab.id); e.dataTransfer.setData('text/wf-tab', tab.id); }}
              onDragOver={(e) => { if (dragTabId && dragTabId !== tab.id) e.preventDefault(); }}
              onDrop={(e) => {
                const from = e.dataTransfer.getData('text/wf-tab') || dragTabId;
                if (from && from !== tab.id) onReorderTabs(from, tab.id);
                setDragTabId(null);
              }}
              onDragEnd={() => setDragTabId(null)}
              onClick={() => onSelectTab(tab.id)}
              title={tab.title}
              className={`wf-glass-btn group flex h-8 max-w-[165px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs ${
                isPrimary
                  ? 'border-white/25 bg-[var(--wf-accent-soft)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_16px_var(--wf-accent-soft)]'
                  : isSecondary
                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-100'
                    : 'border-transparent bg-white/[0.04] text-slate-300/85 hover:border-white/10 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span className="truncate font-medium">{tab.title}</span>
              {(tabs.length > 1 || tab.kind !== 'dashboard') && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onCloseTab(tab.id); }}
                  className="rounded p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100"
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
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Right actions */}
      <div className="flex shrink-0 items-center gap-1">
        {!online && (
          <span className="flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-200" title="Offline — edits will fail until reconnected">
            <WifiOff className="h-3 w-3" /> Offline
          </span>
        )}

        {globalSaveStatus && activeTabId !== `doc:${tabs.find((t) => t.id === activeTabId && t.kind === 'document')?.id}` && globalSaveStatus !== 'saved' && (
          <div
            className={`hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium xl:flex ${
              globalSaveStatus === 'saving'
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                : globalSaveStatus === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
            }`}
          >
            {globalSaveStatus === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
            {(globalSaveStatus === 'error' || globalSaveStatus === 'dirty') && <AlertCircle className="h-3 w-3" />}
            <span>{globalSaveStatus === 'saving' ? 'Saving…' : globalSaveStatus === 'error' ? 'Error' : 'Unsaved'}</span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleRadio}
          title={radioOn ? 'Stop ambient focus audio' : 'Play ambient focus audio (gentle brown noise)'}
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
            radioOn ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Radio className="h-4 w-4" />
        </button>

        <span className="hidden px-1 font-mono text-[11px] text-slate-500 lg:inline">{timeStr}</span>

        {activeWorld && (
          <>
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-900/60 px-2 text-xs text-slate-300 hover:border-slate-600"
              title="Command / Search bar (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <kbd className="hidden rounded border border-slate-700 bg-slate-800 px-1 font-mono text-[9px] text-slate-400 lg:inline">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onToggleSplit}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                splitOpen ? 'border-[var(--wf-accent-ring)] bg-[var(--wf-accent-soft)] text-white' : 'border-transparent text-slate-300 hover:bg-slate-800'
              }`}
              title="Toggle split pane (Ctrl+\)"
            >
              <Columns2 className="h-4 w-4" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
          title="Settings, Types & Preferences"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
