import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  LayoutDashboard,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  Columns2,
  FolderInput,
} from 'lucide-react';
import {
  DOC_TYPE_META,
  getTypeMeta,
  type DocType,
  type Folder,
  type WorldDocument,
} from '../types';

interface SidebarProps {
  width: number;
  compact: boolean;
  folders: Folder[];
  documents: WorldDocument[];
  expandedFolders: string[];
  activeDocId: string | null;
  dashboardActive: boolean;
  onResize: (width: number) => void;
  onOpenDashboard: () => void;
  onOpenDocument: (doc: WorldDocument, pane?: 'primary' | 'secondary') => void;
  onCreateDocument: (docType: DocType, folderId?: string | null) => void;
  onCreateFolder: (name: string, parentFolderId?: string | null) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onMoveFolder: (folderId: string, parentFolderId: string | null) => Promise<void>;
  onRequestDeleteFolder: (folder: Folder) => void;
  onMoveDocument: (docId: string, folderId: string | null) => Promise<void>;
  onDuplicateDocument: (docId: string) => Promise<void>;
  onRequestDeleteDocument: (doc: WorldDocument) => void;
  onToggleFolder: (folderId: string) => void;
  onOpenSearch: () => void;
}

const CREATE_DOC_TYPES: DocType[] = [
  'document',
  'note',
  'character',
  'location',
  'faction',
  'item',
  'event',
  'lore',
  'ecology',
];

export const Sidebar: React.FC<SidebarProps> = ({
  width,
  compact,
  folders,
  documents,
  expandedFolders,
  activeDocId,
  dashboardActive,
  onResize,
  onOpenDashboard,
  onOpenDocument,
  onCreateDocument,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onRequestDeleteFolder,
  onMoveDocument,
  onDuplicateDocument,
  onRequestDeleteDocument,
  onToggleFolder,
  onOpenSearch,
}) => {
  const [filterText, setFilterText] = useState('');
  const [typeFilter, setTypeFilter] = useState<DocType | 'all'>('all');
  const [sortBy, setSortBy] = useState<'manual' | 'title' | 'updated' | 'words'>('manual');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [creatingFolderParent, setCreatingFolderParent] = useState<string | null | undefined>(
    undefined
  );
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [openMenu, setOpenMenu] = useState<{
    key: string;
    top: number;
    left: number;
  } | null>(null);
  const [dragTarget, setDragTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenu && !newMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setNewMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu, newMenuOpen]);

  const openContextMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    key: string,
    estimatedHeight: number
  ) => {
    e.stopPropagation();
    if (openMenu?.key === key) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 196;
    const left = Math.min(
      Math.max(8, rect.right - menuWidth + 12),
      window.innerWidth - menuWidth - 8
    );
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const top =
      spaceBelow >= estimatedHeight
        ? rect.bottom + 4
        : Math.max(8, rect.top - estimatedHeight - 4);
    setOpenMenu({ key, top, left });
  };

  const expandedSet = useMemo(() => new Set(expandedFolders), [expandedFolders]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, Folder[]>();
    for (const f of folders) {
      const key = f.parent_folder_id ?? '__root__';
      const arr = map.get(key) ?? [];
      arr.push(f);
      map.set(key, arr);
    }
    return map;
  }, [folders]);

  const docsByFolder = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const map = new Map<string, WorldDocument[]>();
    for (const d of documents) {
      if (typeFilter !== 'all' && d.doc_type !== typeFilter) continue;
      if (
        q &&
        !d.title.toLowerCase().includes(q) &&
        !d.summary.toLowerCase().includes(q)
      ) {
        continue;
      }
      const key = d.folder_id ?? '__root__';
      const arr = map.get(key) ?? [];
      arr.push(d);
      map.set(key, arr);
    }
    for (const arr of map.values()) {
      if (sortBy === 'title') arr.sort((a, b) => a.title.localeCompare(b.title));
      else if (sortBy === 'updated') arr.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
      else if (sortBy === 'words') arr.sort((a, b) => (b.word_count || 0) - (a.word_count || 0));
    }
    return map;
  }, [documents, filterText, typeFilter, sortBy]);

  const isFiltering = filterText.trim().length > 0 || typeFilter !== 'all';

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => onResize(startW + (ev.clientX - startX));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const submitNewFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || creatingFolderParent === undefined) {
      setCreatingFolderParent(undefined);
      return;
    }
    await onCreateFolder(trimmed, creatingFolderParent);
    setNewFolderName('');
    setCreatingFolderParent(undefined);
  };

  const submitRenameFolder = async (folderId: string) => {
    const trimmed = renameValue.trim();
    setRenamingFolderId(null);
    if (!trimmed) return;
    await onRenameFolder(folderId, trimmed);
  };

  const handleDropOnFolder = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    const docId = e.dataTransfer.getData('text/wf-doc');
    const folderId = e.dataTransfer.getData('text/wf-folder');
    if (docId) {
      await onMoveDocument(docId, targetFolderId);
    } else if (folderId && folderId !== targetFolderId) {
      await onMoveFolder(folderId, targetFolderId);
    }
  };

  const rowPad = compact ? 'py-1' : 'py-1.5';

  const renderDocRow = (doc: WorldDocument, depth: number) => {
    const isActive = doc.id === activeDocId;
    const meta = DOC_TYPE_META[doc.doc_type] ?? DOC_TYPE_META.document;
    const menuKey = `doc:${doc.id}`;
    return (
      <div
        key={doc.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/wf-doc', doc.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        className="relative"
      >
        <div
          onClick={() => onOpenDocument(doc)}
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className={`group flex cursor-pointer items-center gap-2 rounded-lg pr-1.5 text-xs transition ${rowPad} ${
            isActive
              ? 'bg-[var(--wf-accent-soft)] text-white'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <input
            type="checkbox"
            checked={selectedIds.includes(doc.id)}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              setSelectedIds((prev) =>
                e.target.checked ? [...prev, doc.id] : prev.filter((id) => id !== doc.id)
              )
            }
            aria-label={`Select ${doc.title}`}
            className="hidden h-3 w-3 shrink-0 accent-[var(--wf-accent)] group-hover:block checked:block"
          />
          <FileText className="h-3.5 w-3.5 shrink-0 opacity-70" />
          <span className="min-w-0 flex-1 truncate font-medium">{doc.title}</span>
          <span
            className={`hidden shrink-0 rounded px-1 py-0.2 text-[9px] font-medium uppercase opacity-75 group-hover:hidden xl:inline ${getTypeMeta(doc.doc_type).badgeClass}`}
          >
            {meta.label.slice(0, 4)}
          </span>
          <button
            type="button"
            onClick={(e) => openContextMenu(e, menuKey, 270)}
            className="hidden rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white group-hover:flex"
            aria-label={`Actions for ${doc.title}`}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {openMenu?.key === menuKey && (
          <div
            className="fixed z-50 w-48 rounded-xl border border-slate-700 bg-[#141a26] p-1 shadow-2xl"
            style={{ top: openMenu.top, left: openMenu.left }}
            onMouseLeave={() => setOpenMenu(null)}
          >
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onOpenDocument(doc, 'secondary');
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
            >
              <Columns2 className="h-3.5 w-3.5 text-slate-400" />
              Open in split pane
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onDuplicateDocument(doc.id);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5 text-slate-400" />
              Duplicate
            </button>

            <div className="my-1 border-t border-slate-800" />
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Move to folder
            </div>
            <div className="max-h-28 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onMoveDocument(doc.id, null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-xs text-slate-300 hover:bg-slate-800"
              >
                <FolderInput className="h-3 w-3 text-slate-500" />
                Root (no folder)
              </button>
              {folders
                .filter((f) => f.id !== doc.folder_id)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onMoveDocument(doc.id, f.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-xs text-slate-300 hover:bg-slate-800"
                  >
                    <FolderIcon className="h-3 w-3 text-amber-400/75" />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
            </div>

            <div className="my-1 border-t border-slate-800" />
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onRequestDeleteDocument(doc);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-300 hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete document
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderFolder = (folder: Folder, depth: number) => {
    const isExpanded = isFiltering || expandedSet.has(folder.id);
    const childFolders = childrenByParent.get(folder.id) ?? [];
    const childDocs = docsByFolder.get(folder.id) ?? [];
    const menuKey = `folder:${folder.id}`;
    const isDropOver = dragTarget === folder.id;

    return (
      <div key={folder.id} className="select-none">
        <div
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('text/wf-folder', folder.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget(folder.id);
          }}
          onDragLeave={() => setDragTarget((curr) => (curr === folder.id ? null : curr))}
          onDrop={(e) => handleDropOnFolder(e, folder.id)}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className={`group flex cursor-pointer items-center gap-1.5 rounded-lg pr-1.5 text-xs transition ${rowPad} ${
            isDropOver
              ? 'bg-[var(--wf-accent-soft)] ring-1 ring-[var(--wf-accent)]'
              : 'text-slate-200 hover:bg-slate-800/60'
          }`}
          onClick={() => onToggleFolder(folder.id)}
        >
          <span className="text-slate-500">
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </span>
          {isExpanded ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-400/90" />
          ) : (
            <FolderIcon className="h-3.5 w-3.5 shrink-0 text-amber-400/75" />
          )}

          {renamingFolderId === folder.id ? (
            <input
              type="text"
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onBlur={() => submitRenameFolder(folder.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitRenameFolder(folder.id);
                if (e.key === 'Escape') setRenamingFolderId(null);
              }}
              className="min-w-0 flex-1 rounded border border-[var(--wf-accent)] bg-[#0b1019] px-1.5 py-0.5 text-xs text-white outline-none"
            />
          ) : (
            <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
          )}

          <button
            type="button"
            onClick={(e) => openContextMenu(e, menuKey, 185)}
            className="hidden rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white group-hover:flex"
            aria-label={`Folder actions for ${folder.name}`}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {openMenu?.key === menuKey && (
          <div
            className="fixed z-50 w-44 rounded-xl border border-slate-700 bg-[#141a26] p-1 shadow-2xl"
            style={{ top: openMenu.top, left: openMenu.left }}
            onMouseLeave={() => setOpenMenu(null)}
          >
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onCreateDocument('document', folder.id);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-slate-400" />
              New document here
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setCreatingFolderParent(folder.id);
                setNewFolderName('');
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
            >
              <FolderPlus className="h-3.5 w-3.5 text-slate-400" />
              New subfolder
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setRenamingFolderId(folder.id);
                setRenameValue(folder.name);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5 text-slate-400" />
              Rename folder
            </button>
            {folder.parent_folder_id && (
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onMoveFolder(folder.id, null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
              >
                <FolderInput className="h-3.5 w-3.5 text-slate-400" />
                Move to root
              </button>
            )}
            <div className="my-1 border-t border-slate-800" />
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onRequestDeleteFolder(folder);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-300 hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete folder
            </button>
          </div>
        )}

        {isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {creatingFolderParent === folder.id && (
              <form
                onSubmit={submitNewFolder}
                style={{ paddingLeft: `${22 + depth * 14}px` }}
                className="pr-2 py-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onBlur={() => setCreatingFolderParent(undefined)}
                  placeholder="Subfolder name…"
                  className="w-full rounded border border-[var(--wf-accent)] bg-[#0b1019] px-2 py-1 text-xs text-white outline-none"
                />
              </form>
            )}
            {childFolders.map((cf) => renderFolder(cf, depth + 1))}
            {childDocs.map((doc) => renderDocRow(doc, depth + 1))}
            {childFolders.length === 0 &&
              childDocs.length === 0 &&
              !isFiltering &&
              creatingFolderParent !== folder.id && (
                <div
                  style={{ paddingLeft: `${28 + depth * 14}px` }}
                  className="py-1 text-[11px] italic text-slate-600"
                >
                  Empty folder
                </div>
              )}
          </div>
        )}
      </div>
    );
  };

  const rootFolders = childrenByParent.get('__root__') ?? [];
  const rootDocs = docsByFolder.get('__root__') ?? [];

  return (
    <aside
      style={{ width }}
      className="wf-panel relative flex h-full shrink-0 flex-col border-r"
    >
      {/* Top explorer controls */}
      <div className="space-y-2 border-b border-slate-800/80 p-2.5">
        <button
          type="button"
          onClick={onOpenDashboard}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            dashboardActive
              ? 'bg-[var(--wf-accent-soft)] text-white'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          World Dashboard
        </button>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d121c] px-2 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter explorer…"
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-200 placeholder-slate-500 outline-none"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="text-[10px] text-slate-500 hover:text-slate-200"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DocType | 'all')}
            aria-label="Filter by document type"
            className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-[#0d121c] px-1.5 py-1 text-[11px] text-slate-300 outline-none focus:border-[var(--wf-accent)]"
          >
            <option value="all">All types</option>
            {CREATE_DOC_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOC_TYPE_META[t].label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort documents"
            className="rounded-lg border border-slate-800 bg-[#0d121c] px-1.5 py-1 text-[11px] text-slate-300 outline-none"
          >
            <option value="manual">Manual</option>
            <option value="title">A–Z</option>
            <option value="updated">Recent</option>
            <option value="words">Words</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setCreatingFolderParent(null);
              setNewFolderName('');
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0d121c] text-slate-300 hover:border-slate-600 hover:text-white"
            title="New folder"
            aria-label="New folder"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0d121c] text-slate-300 hover:border-slate-600 hover:text-white"
            title="Full-text search (Ctrl+K)"
            aria-label="Full-text search"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Tree list */}
      <div
        className={`flex-1 space-y-0.5 overflow-y-auto p-2 ${
          dragTarget === '__root__' ? 'ring-1 ring-inset ring-[var(--wf-accent)]' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.target === e.currentTarget) setDragTarget('__root__');
        }}
        onDragLeave={() => setDragTarget((c) => (c === '__root__' ? null : c))}
        onDrop={(e) => handleDropOnFolder(e, null)}
      >
        {creatingFolderParent === null && (
          <form onSubmit={submitNewFolder} className="mb-1 px-1">
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onBlur={() => setCreatingFolderParent(undefined)}
              placeholder="New folder name…"
              className="w-full rounded-md border border-[var(--wf-accent)] bg-[#0b1019] px-2.5 py-1 text-xs text-white outline-none"
            />
          </form>
        )}

        {rootFolders.map((f) => renderFolder(f, 0))}

        {rootDocs.length > 0 && (
          <div className="pt-1.5">
            {rootFolders.length > 0 && (
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                Unfiled
              </div>
            )}
            {rootDocs.map((d) => renderDocRow(d, 0))}
          </div>
        )}

        {rootFolders.length === 0 && rootDocs.length === 0 && (
          <div className="px-3 py-8 text-center text-xs text-slate-500">
            {isFiltering
              ? 'No items match your filter.'
              : 'No documents yet. Click + New Document below to begin.'}
          </div>
        )}
      </div>

      {/* Bulk selection bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between gap-1 border-t border-slate-800 bg-[#141a26] px-2.5 py-1.5 text-[11px]">
          <span className="font-medium text-white">{selectedIds.length} selected</span>
          <div className="flex items-center gap-1">
            <select
              defaultValue=""
              onChange={async (e) => {
                const target = e.target.value;
                if (!target) return;
                for (const id of selectedIds) {
                  await onMoveDocument(id, target === '__root__' ? null : target);
                }
                setSelectedIds([]);
              }}
              className="rounded border border-slate-700 bg-[#0b1019] px-1 py-0.5 text-[10px] text-slate-200"
            >
              <option value="">Move…</option>
              <option value="__root__">Root</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <button type="button" onClick={() => setSelectedIds([])} className="text-slate-400 hover:text-white">×</button>
          </div>
        </div>
      )}

      {/* Bottom quick-create */}
      <div className="relative border-t border-slate-800/80 p-2.5">
        <button
          type="button"
          onClick={() => setNewMenuOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--wf-accent)] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[var(--wf-accent-hover)]"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          New Document
        </button>

        {newMenuOpen && (
          <div
            className="absolute bottom-14 left-2.5 right-2.5 z-40 rounded-xl border border-slate-700 bg-[#141a26] p-1.5 shadow-2xl"
            onMouseLeave={() => setNewMenuOpen(false)}
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Choose type
            </div>
            <div className="grid grid-cols-2 gap-0.5">
              {CREATE_DOC_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setNewMenuOpen(false);
                    onCreateDocument(t, null);
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white"
                >
                  {DOC_TYPE_META[t].label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Resize handle */}
      <div
        onMouseDown={startResize}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        className="absolute bottom-0 right-0 top-0 w-1 cursor-col-resize transition hover:bg-[var(--wf-accent)]"
      />
    </aside>
  );
};
