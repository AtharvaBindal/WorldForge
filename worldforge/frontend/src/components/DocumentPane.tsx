import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Folder as FolderIcon,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  X,
  LayoutTemplate,
  Archive,
} from 'lucide-react';
import { api } from '../api/client';
import { RichTextEditor } from './RichTextEditor';
import {
  getTypeMeta,
  type BacklinksResponse,
  type CardProperty,
  type DocType,
  type DocumentBlock,
  type DocumentComment,
  type DocumentVersion,
  type EntityType,
  type Folder,
  type ImageCrop,
  type PropertyType,
  type SaveStatus,
  type Template,
  type WorkspaceToolKind,
  type WorldDocument,
} from '../types';

interface DocumentPaneProps {
  doc: WorldDocument;
  allDocs: WorldDocument[];
  folders: Folder[];
  entityTypes: EntityType[];
  editorWidth: 'comfortable' | 'wide';
  entityDetectionEnabled: boolean;
  onDocumentSaved: (updated: WorldDocument) => void;
  onStatusChange: (docId: string, status: SaveStatus) => void;
  onDuplicate: (docId: string) => void;
  onRequestArchive: (doc: WorldDocument) => void;
  onOpenDocument: (docId: string, title: string) => void;
  onOpenTool?: (tool: WorkspaceToolKind, title: string) => void;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
  registerFlush?: (docId: string, fn: () => Promise<void>) => void;
}

type SideDrawer = 'none' | 'backlinks' | 'versions' | 'comments' | 'templates';

function plainText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ');
}

export const DocumentPane: React.FC<DocumentPaneProps> = ({
  doc,
  allDocs,
  folders,
  entityTypes,
  editorWidth,
  entityDetectionEnabled,
  onDocumentSaved,
  onStatusChange,
  onDuplicate,
  onRequestArchive,
  onOpenDocument,
  onOpenTool,
  onError,
  onNotify,
  registerFlush,
}) => {
  const [title, setTitle] = useState(doc.title);
  const [docType, setDocType] = useState<DocType>(doc.doc_type);
  const [subtype, setSubtype] = useState(doc.subtype ?? '');
  const [folderId, setFolderId] = useState<string | null>(doc.folder_id);
  const [summary, setSummary] = useState(doc.summary);
  const [aliases, setAliases] = useState<string[]>(doc.aliases ?? []);
  const [tags, setTags] = useState<string[]>(doc.tags ?? []);
  const [properties, setProperties] = useState<CardProperty[]>(doc.properties ?? []);
  const [imageUrl, setImageUrl] = useState(doc.image_url ?? '');
  const [imageCrop, setImageCrop] = useState<ImageCrop>(doc.image_crop ?? { zoom: 1, x: 50, y: 50 });
  const [hideFromWiki, setHideFromWiki] = useState(Boolean(doc.hide_from_wiki));
  const [spoilerYear, setSpoilerYear] = useState<string>(doc.spoiler_year != null ? String(doc.spoiler_year) : '');
  const [body, setBody] = useState(doc.content?.body ?? '');
  const [blocks, setBlocks] = useState<DocumentBlock[]>(doc.content?.blocks ?? []);

  const [status, setStatus] = useState<SaveStatus>('saved');
  const [errorMsg, setErrorMsg] = useState('');
  const [drawer, setDrawer] = useState<SideDrawer>('none');
  const [showImageControls, setShowImageControls] = useState(false);

  const [newAlias, setNewAlias] = useState('');
  const [newTag, setNewTag] = useState('');
  const [newPropName, setNewPropName] = useState('');
  const [newPropType, setNewPropType] = useState<PropertyType>('text');

  // Drawer data
  const [backlinks, setBacklinks] = useState<BacklinksResponse | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [newComment, setNewComment] = useState('');
  const [newLinkTarget, setNewLinkTarget] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('related to');
  const [newLinkSince, setNewLinkSince] = useState('');
  const [newLinkUntil, setNewLinkUntil] = useState('');

  const dirtyRef = useRef(false);
  const editVersionRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const syncedDocIdRef = useRef(doc.id);

  const latestRef = useRef({
    title,
    docType,
    subtype,
    folderId,
    summary,
    aliases,
    tags,
    properties,
    imageUrl,
    imageCrop,
    hideFromWiki,
    spoilerYear,
    body,
    blocks,
  });
  latestRef.current = {
    title,
    docType,
    subtype,
    folderId,
    summary,
    aliases,
    tags,
    properties,
    imageUrl,
    imageCrop,
    hideFromWiki,
    spoilerYear,
    body,
    blocks,
  };

  useEffect(() => {
    if (syncedDocIdRef.current !== doc.id) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      syncedDocIdRef.current = doc.id;
      dirtyRef.current = false;
      editVersionRef.current = 0;
      setTitle(doc.title);
      setDocType(doc.doc_type);
      setSubtype(doc.subtype ?? '');
      setFolderId(doc.folder_id);
      setSummary(doc.summary);
      setAliases(doc.aliases ?? []);
      setTags(doc.tags ?? []);
      setProperties(doc.properties ?? []);
      setImageUrl(doc.image_url ?? '');
      setImageCrop(doc.image_crop ?? { zoom: 1, x: 50, y: 50 });
      setHideFromWiki(Boolean(doc.hide_from_wiki));
      setSpoilerYear(doc.spoiler_year != null ? String(doc.spoiler_year) : '');
      setBody(doc.content?.body ?? '');
      setBlocks(doc.content?.blocks ?? []);
      setStatus('saved');
      setErrorMsg('');
      onStatusChange(doc.id, 'saved');
    } else if (!dirtyRef.current) {
      setTitle(doc.title);
      setDocType(doc.doc_type);
      setSubtype(doc.subtype ?? '');
      setFolderId(doc.folder_id);
      setSummary(doc.summary);
      setAliases(doc.aliases ?? []);
      setTags(doc.tags ?? []);
      setProperties(doc.properties ?? []);
      setImageUrl(doc.image_url ?? '');
      setImageCrop(doc.image_crop ?? { zoom: 1, x: 50, y: 50 });
      setHideFromWiki(Boolean(doc.hide_from_wiki));
      setSpoilerYear(doc.spoiler_year != null ? String(doc.spoiler_year) : '');
      setBody(doc.content?.body ?? '');
      setBlocks(doc.content?.blocks ?? []);
    }
  }, [doc, onStatusChange]);

  const flushSave = useCallback(async () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirtyRef.current) return;

    const saveVersion = editVersionRef.current;
    const s = latestRef.current;
    const cleanTitle = s.title.trim() || 'Untitled Document';
    const parsedSpoiler = s.spoilerYear.trim() !== '' && !Number.isNaN(Number(s.spoilerYear))
      ? Number(s.spoilerYear)
      : null;

    setStatus('saving');
    onStatusChange(doc.id, 'saving');
    setErrorMsg('');

    try {
      const updated = await api.updateDocument(doc.id, {
        title: cleanTitle,
        doc_type: s.docType,
        subtype: s.subtype,
        summary: s.summary,
        aliases: s.aliases,
        tags: s.tags,
        properties: s.properties,
        image_url: s.imageUrl,
        image_crop: s.imageCrop,
        hide_from_wiki: s.hideFromWiki,
        spoiler_year: parsedSpoiler,
        content: { body: s.body, blocks: s.blocks },
        folder_id: s.folderId ?? undefined,
        move_to_root: s.folderId === null,
      });
      if (editVersionRef.current === saveVersion) {
        dirtyRef.current = false;
        setStatus('saved');
        onStatusChange(doc.id, 'saved');
        onDocumentSaved(updated);
      } else {
        onDocumentSaved({ ...updated, title: latestRef.current.title.trim() || updated.title });
        if (!timerRef.current) {
          timerRef.current = window.setTimeout(() => void flushSave(), 250);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save document.';
      setStatus('error');
      setErrorMsg(msg);
      onStatusChange(doc.id, 'error');
      onError(msg);
    }
  }, [doc.id, onDocumentSaved, onStatusChange, onError]);

  useEffect(() => {
    registerFlush?.(doc.id, flushSave);
  }, [doc.id, flushSave, registerFlush]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const scheduleSave = (immediate = false) => {
    dirtyRef.current = true;
    editVersionRef.current += 1;
    setStatus('dirty');
    onStatusChange(doc.id, 'dirty');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => void flushSave(), immediate ? 40 : 550);
  };

  // Load drawer data when opened
  useEffect(() => {
    if (drawer === 'backlinks') {
      void api.getBacklinks(doc.id).then(setBacklinks).catch(() => {});
    } else if (drawer === 'versions') {
      void api.listVersions(doc.id).then(setVersions).catch(() => {});
    } else if (drawer === 'comments') {
      void api.listComments(doc.id).then(setComments).catch(() => {});
    } else if (drawer === 'templates') {
      void api.listTemplates(doc.world_id).then(setTemplates).catch(() => {});
    }
  }, [drawer, doc.id, doc.world_id]);

  // Live entity mention detection across card body & summary
  const detectedMentions = useMemo(() => {
    if (!entityDetectionEnabled) return [];
    const hay = `${summary} ${plainText(body)}`.toLowerCase();
    const matches: WorldDocument[] = [];
    for (const other of allDocs) {
      if (other.id === doc.id) continue;
      const terms = [other.title, ...(other.aliases ?? [])];
      if (terms.some((t) => t.trim().length >= 3 && hay.includes(t.trim().toLowerCase()))) {
        matches.push(other);
      }
    }
    return matches.slice(0, 12);
  }, [entityDetectionEnabled, allDocs, doc.id, summary, body]);

  const activeTypeObj = entityTypes.find((t) => t.slug === docType);
  const typeOptions = useMemo(() => {
    const base = entityTypes.map((t) => ({ slug: t.slug, label: t.label, color: t.color }));
    if (!base.some((b) => b.slug === 'document')) base.unshift({ slug: 'document', label: 'Document', color: '#94a3b8' });
    if (!base.some((b) => b.slug === 'note')) base.unshift({ slug: 'note', label: 'Note', color: '#f59e0b' });
    return base;
  }, [entityTypes]);

  const wordCount = useMemo(() => {
    const extra = blocks.map((b) => b.body).join(' ');
    const txt = plainText(`${summary} ${body} ${extra}`).trim();
    return txt ? txt.split(/\s+/).length : 0;
  }, [summary, body, blocks]);

  const addChip = (kind: 'alias' | 'tag') => {
    if (kind === 'alias') {
      const v = newAlias.trim();
      if (!v || aliases.includes(v)) return;
      setAliases((prev) => [...prev, v]);
      setNewAlias('');
    } else {
      const v = newTag.trim().toLowerCase();
      if (!v || tags.includes(v)) return;
      setTags((prev) => [...prev, v]);
      setNewTag('');
    }
    scheduleSave(true);
  };

  const addProperty = () => {
    const name = newPropName.trim();
    if (!name) return;
    const p: CardProperty = {
      id: `p_${Date.now().toString(36)}`,
      name,
      prop_type: newPropType,
      value: '',
      options: newPropType === 'choice' ? ['Option A', 'Option B', 'Option C'] : [],
    };
    setProperties((prev) => [...prev, p]);
    setNewPropName('');
    scheduleSave(true);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      onError('Image must be under 1.5 MB for inline storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setImageCrop({ zoom: 1, x: 50, y: 50 });
        scheduleSave(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const addBlock = (kind: DocumentBlock['kind']) => {
    const labels: Record<DocumentBlock['kind'], string> = {
      text: 'Extra Section',
      quote: 'Quote / Epigraph',
      callout: 'GM / Author Callout',
      embed_map: 'Embedded Map',
      embed_timeline: 'Embedded Timeline',
      embed_tree: 'Embedded Relationship Tree',
      embed_canvas: 'Embedded Canvas',
    };
    setBlocks((prev) => [
      ...prev,
      { id: `b_${Date.now().toString(36)}`, title: labels[kind], kind, body: '' },
    ]);
    scheduleSave(true);
  };

  const handleAddLink = async () => {
    if (!newLinkTarget) return;
    try {
      await api.createLink(doc.world_id, {
        source_doc_id: doc.id,
        target_doc_id: newLinkTarget,
        relation_label: newLinkLabel.trim() || 'related to',
        kind: 'relation',
        since_year: newLinkSince.trim() ? Number(newLinkSince) : null,
        until_year: newLinkUntil.trim() ? Number(newLinkUntil) : null,
      });
      setNewLinkTarget('');
      setNewLinkLabel('related to');
      setNewLinkSince('');
      setNewLinkUntil('');
      setBacklinks(await api.getBacklinks(doc.id));
      onNotify('Relationship added.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create link.');
    }
  };

  const handleSaveSnapshot = async () => {
    await flushSave();
    const label = `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const v = await api.createVersion(doc.id, label);
    setVersions((prev) => [v, ...prev]);
    onNotify('Version snapshot saved.');
  };

  const handleRestoreVersion = async (versionId: string) => {
    const updated = await api.restoreVersion(doc.id, versionId);
    dirtyRef.current = false;
    onDocumentSaved(updated);
    setVersions(await api.listVersions(doc.id));
    onNotify('Restored version snapshot.');
  };

  const handleApplyTemplate = (tpl: Template) => {
    setProperties((prev) => [...prev, ...tpl.properties.map((p) => ({ ...p, id: `p_${Date.now().toString(36)}_${p.id}` }))]);
    setBody((prev) => (prev ? `${prev}${tpl.body_template}` : tpl.body_template));
    setDrawer('none');
    scheduleSave(true);
    onNotify(`Applied template “${tpl.name}”.`);
  };

  const handleSaveAsTemplate = async () => {
    await flushSave();
    await api.createTemplate(doc.world_id, {
      name: `${title.trim() || 'Card'} Template`,
      doc_type: docType,
      description: summary.slice(0, 120),
      properties,
      body_template: body,
    });
    setTemplates(await api.listTemplates(doc.world_id));
    onNotify('Saved as reusable template.');
  };

  const maxWidthClass = editorWidth === 'wide' ? 'max-w-none' : 'max-w-3xl';
  const typeMeta = getTypeMeta(docType);

  return (
    <div className="flex h-full min-h-0 bg-transparent">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.025] px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={docType}
              onChange={(e) => {
                setDocType(e.target.value);
                setSubtype('');
                scheduleSave(true);
              }}
              aria-label="Document type"
              className="rounded-md border px-2 py-1 text-[11px] font-medium outline-none"
              style={{
                borderColor: `${activeTypeObj?.color ?? typeMeta.color}66`,
                backgroundColor: `${activeTypeObj?.color ?? typeMeta.color}22`,
                color: '#f1f5f9',
              }}
            >
              {typeOptions.map((t) => (
                <option key={t.slug} value={t.slug} className="bg-[#141a26] text-slate-100">
                  {t.label}
                </option>
              ))}
            </select>

            {activeTypeObj && activeTypeObj.subtypes.length > 0 && (
              <select
                value={subtype}
                onChange={(e) => {
                  setSubtype(e.target.value);
                  scheduleSave(true);
                }}
                aria-label="Document subtype"
                className="rounded-md border border-slate-800 bg-[#111622] px-2 py-1 text-[11px] text-slate-300 outline-none"
              >
                <option value="">No subtype</option>
                {activeTypeObj.subtypes.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#111622] px-2 py-1">
              <FolderIcon className="h-3 w-3 text-amber-400/75" />
              <select
                value={folderId ?? '__root__'}
                onChange={(e) => {
                  setFolderId(e.target.value === '__root__' ? null : e.target.value);
                  scheduleSave(true);
                }}
                aria-label="Document folder"
                className="max-w-[120px] bg-transparent text-[11px] text-slate-300 outline-none"
              >
                <option value="__root__" className="bg-[#141a26]">Root</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id} className="bg-[#141a26]">{f.name}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setHideFromWiki((v) => !v);
                scheduleSave(true);
              }}
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                hideFromWiki
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-slate-800 bg-[#111622] text-slate-400 hover:text-slate-200'
              }`}
              title="Hide this card from public Wiki view"
            >
              {hideFromWiki ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              <span className="hidden xl:inline">{hideFromWiki ? 'Hidden' : 'Wiki'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {/* Drawer toggles */}
            {([
              { id: 'backlinks', icon: Link2, label: 'Links & Backlinks' },
              { id: 'templates', icon: LayoutTemplate, label: 'Templates' },
              { id: 'versions', icon: History, label: 'Version History' },
              { id: 'comments', icon: MessageSquare, label: 'Comments' },
            ] as const).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDrawer((d) => (d === item.id ? 'none' : item.id))}
                  title={item.label}
                  className={`rounded-md p-1.5 transition ${
                    drawer === item.id
                      ? 'bg-[var(--wf-accent-soft)] text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}

            {/* Save badge */}
            <div
              className={`ml-1 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                status === 'saving'
                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                  : status === 'error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : status === 'dirty'
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              }`}
              title={errorMsg || 'Auto-saves to database'}
            >
              {status === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
              {status === 'saved' && <CheckCircle2 className="h-3 w-3" />}
              {(status === 'dirty' || status === 'error') && <AlertCircle className="h-3 w-3" />}
              <span className="hidden sm:inline">
                {status === 'saving' ? 'Saving…' : status === 'error' ? 'Error' : status === 'dirty' ? 'Unsaved' : 'Saved'}
              </span>
            </div>

            {status === 'error' && (
              <button
                type="button"
                onClick={() => void flushSave()}
                className="flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[11px] text-rose-200"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDuplicate(doc.id)}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              title="Duplicate card"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onRequestArchive(doc)}
              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
              title="Move to Archive"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Card Canvas */}
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-9">
          <div className={`mx-auto w-full ${maxWidthClass} space-y-5`}>
            {/* Optional Banner / Portrait Image with Crop */}
            {imageUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                <div className="h-44 w-full overflow-hidden">
                  <img
                    src={imageUrl}
                    alt={title}
                    className="h-full w-full object-cover"
                    style={{
                      objectPosition: `${imageCrop.x ?? 50}% ${imageCrop.y ?? 50}%`,
                      transform: `scale(${imageCrop.zoom ?? 1})`,
                    }}
                  />
                </div>
                <div className="absolute right-2 top-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowImageControls((v) => !v)}
                    className="rounded-md bg-black/70 px-2 py-1 text-[11px] text-white backdrop-blur hover:bg-black"
                  >
                    Crop
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      scheduleSave(true);
                    }}
                    className="rounded-md bg-black/70 px-2 py-1 text-[11px] text-rose-200 backdrop-blur hover:bg-rose-600"
                  >
                    Remove
                  </button>
                </div>
                {showImageControls && (
                  <div className="flex flex-wrap items-center gap-4 border-t border-slate-800 bg-[#101520] px-3 py-2 text-[11px] text-slate-300">
                    <label className="flex items-center gap-2">
                      Zoom
                      <input
                        type="range"
                        min={1}
                        max={2.4}
                        step={0.05}
                        value={imageCrop.zoom ?? 1}
                        onChange={(e) => {
                          setImageCrop((c) => ({ ...c, zoom: Number(e.target.value) }));
                          scheduleSave();
                        }}
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      Pan X
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={imageCrop.x ?? 50}
                        onChange={(e) => {
                          setImageCrop((c) => ({ ...c, x: Number(e.target.value) }));
                          scheduleSave();
                        }}
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      Pan Y
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={imageCrop.y ?? 50}
                        onChange={(e) => {
                          setImageCrop((c) => ({ ...c, y: Number(e.target.value) }));
                          scheduleSave();
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-700/80 px-2.5 py-1 text-[11px] text-slate-400 hover:border-[var(--wf-accent)] hover:text-slate-200">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Add Image
                  <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
                </label>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Spoiler gate year:</span>
                  <input
                    type="number"
                    value={spoilerYear}
                    onChange={(e) => {
                      setSpoilerYear(e.target.value);
                      scheduleSave();
                    }}
                    placeholder="None"
                    className="w-20 rounded border border-slate-800 bg-[#101520] px-1.5 py-0.5 text-[11px] text-slate-300 outline-none focus:border-[var(--wf-accent)]"
                  />
                </div>
              </div>
            )}

            {/* Title & Summary with refined monogram avatar */}
            <div className="flex items-start gap-3.5">
              {!imageUrl && (
                <div
                  className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 text-base font-bold text-white shadow-lg"
                  style={{
                    background: `linear-gradient(135deg, ${activeTypeObj?.color ?? typeMeta.color}aa, ${activeTypeObj?.color ?? typeMeta.color}33)`,
                  }}
                >
                  {(title.trim()[0] || '?').toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    scheduleSave();
                  }}
                  onBlur={() => dirtyRef.current && void flushSave()}
                  placeholder="Card Title"
                  aria-label="Document title"
                  className="w-full bg-transparent text-3xl font-bold tracking-tight text-white placeholder-slate-600 outline-none"
                />
                <textarea
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    scheduleSave();
                  }}
                  onBlur={() => dirtyRef.current && void flushSave()}
                  rows={2}
                  placeholder="Short summary or tagline (indexed by live search & Wiki)…"
                  aria-label="Document summary"
                  className="mt-1 w-full resize-none border-b border-white/[0.08] bg-transparent pb-2 text-sm leading-relaxed text-slate-400 placeholder-slate-600 outline-none focus:border-[var(--wf-accent)]"
                />
              </div>
            </div>

            {/* Aliases & Tags */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">Aliases:</span>
                {aliases.map((a) => (
                  <span key={a} className="flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-200">
                    {a}
                    <button
                      type="button"
                      onClick={() => {
                        setAliases((prev) => prev.filter((x) => x !== a));
                        scheduleSave(true);
                      }}
                      className="text-slate-400 hover:text-white"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addChip('alias');
                    }
                  }}
                  placeholder="+ alias"
                  className="w-20 bg-transparent text-[11px] text-slate-300 placeholder-slate-600 outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Tag className="h-3 w-3 text-slate-500" />
                {tags.map((t) => (
                  <span key={t} className="flex items-center gap-1 rounded-full border border-[var(--wf-accent-ring)] bg-[var(--wf-accent-soft)] px-2 py-0.5 text-[11px] text-white">
                    #{t}
                    <button
                      type="button"
                      onClick={() => {
                        setTags((prev) => prev.filter((x) => x !== t));
                        scheduleSave(true);
                      }}
                      className="opacity-70 hover:opacity-100"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addChip('tag');
                    }
                  }}
                  placeholder="+ tag"
                  className="w-16 bg-transparent text-[11px] text-slate-300 placeholder-slate-600 outline-none"
                />
              </div>
            </div>

            {/* Typed Custom Properties */}
            <div className="rounded-xl border border-slate-800/90 bg-[#101622]/75 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Properties
                </span>
              </div>
              <div className="space-y-1.5">
                {properties.map((p) => (
                  <div key={p.id} className="flex items-center gap-2 text-xs">
                    <span className="w-32 shrink-0 truncate font-medium text-slate-400">
                      {p.name}
                    </span>
                    {p.prop_type === 'choice' ? (
                      <input
                        type="text"
                        value={p.value}
                        onChange={(e) => {
                          setProperties((prev) =>
                            prev.map((x) => (x.id === p.id ? { ...x, value: e.target.value } : x))
                          );
                          scheduleSave();
                        }}
                        list={`dl_${p.id}`}
                        className="min-w-0 flex-1 rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-xs text-slate-200 outline-none focus:border-[var(--wf-accent)]"
                      />
                    ) : p.prop_type === 'card_link' ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <select
                          value={p.value}
                          onChange={(e) => {
                            setProperties((prev) =>
                              prev.map((x) => (x.id === p.id ? { ...x, value: e.target.value } : x))
                            );
                            scheduleSave(true);
                          }}
                          className="min-w-0 flex-1 rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-xs text-slate-200 outline-none"
                        >
                          <option value="">Select card…</option>
                          {allDocs.filter((d) => d.id !== doc.id).map((d) => (
                            <option key={d.id} value={d.id}>{d.title}</option>
                          ))}
                        </select>
                        {p.value && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = allDocs.find((d) => d.id === p.value);
                              if (target) onOpenDocument(target.id, target.title);
                            }}
                            className="rounded border border-slate-700 px-2 py-1 text-[10px] text-[var(--wf-accent-hover)] hover:bg-slate-800"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    ) : (
                      <input
                        type={p.prop_type === 'number' ? 'number' : p.prop_type === 'date' ? 'date' : 'text'}
                        value={p.value}
                        onChange={(e) => {
                          setProperties((prev) =>
                            prev.map((x) => (x.id === p.id ? { ...x, value: e.target.value } : x))
                          );
                          scheduleSave();
                        }}
                        className="min-w-0 flex-1 rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-xs text-slate-200 outline-none focus:border-[var(--wf-accent)]"
                      />
                    )}
                    {p.prop_type === 'choice' && p.options && (
                      <datalist id={`dl_${p.id}`}>
                        {p.options.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProperties((prev) => prev.filter((x) => x.id !== p.id));
                        scheduleSave(true);
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-2">
                <input
                  type="text"
                  value={newPropName}
                  onChange={(e) => setNewPropName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addProperty()}
                  placeholder="New property name…"
                  className="min-w-[140px] flex-1 rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-xs text-slate-200 placeholder-slate-600 outline-none focus:border-[var(--wf-accent)]"
                />
                <select
                  value={newPropType}
                  onChange={(e) => setNewPropType(e.target.value as PropertyType)}
                  className="rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-xs text-slate-300 outline-none"
                >
                  <option value="text">Text</option>
                  <option value="choice">Choice</option>
                  <option value="number">Number</option>
                  <option value="date">Date</option>
                  <option value="card_link">Card Link</option>
                </select>
                <button
                  type="button"
                  onClick={addProperty}
                  className="flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-[var(--wf-accent)] hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              </div>
            </div>

            {/* TipTap Rich-Text Body */}
            <RichTextEditor
              value={body}
              onChange={(html) => {
                setBody(html);
                scheduleSave();
              }}
              onBlur={() => dirtyRef.current && void flushSave()}
            />

            {/* Extra Modular Blocks & Embeds */}
            {blocks.length > 0 && (
              <div className="space-y-3">
                {blocks.map((blk) => (
                  <div key={blk.id} className="rounded-xl border border-slate-800 bg-[#101622]/75 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={blk.title}
                        onChange={(e) => {
                          setBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, title: e.target.value } : x))
                          );
                          scheduleSave();
                        }}
                        className="flex-1 bg-transparent text-xs font-semibold uppercase tracking-wider text-slate-300 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setBlocks((prev) => prev.filter((x) => x.id !== blk.id));
                          scheduleSave(true);
                        }}
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {blk.kind.startsWith('embed_') ? (
                      <div className="flex items-center justify-between rounded-lg border border-dashed border-slate-700 bg-[#0b1019] px-3 py-2.5 text-xs text-slate-400">
                        <span>{blk.title} block</span>
                        <button
                          type="button"
                          onClick={() => {
                            const mapTool: Record<string, WorkspaceToolKind> = {
                              embed_map: 'maps',
                              embed_timeline: 'timelines',
                              embed_tree: 'trees',
                              embed_canvas: 'canvas',
                            };
                            const t = mapTool[blk.kind];
                            if (t) onOpenTool?.(t, blk.title.replace('Embedded ', ''));
                          }}
                          className="rounded bg-[var(--wf-accent-soft)] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[var(--wf-accent)]"
                        >
                          Open Interactive View
                        </button>
                      </div>
                    ) : (
                      <textarea
                        rows={3}
                        value={blk.body}
                        onChange={(e) => {
                          setBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, body: e.target.value } : x))
                          );
                          scheduleSave();
                        }}
                        placeholder="Section notes…"
                        className={`w-full resize-y rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-2 text-sm text-slate-200 outline-none ${
                          blk.kind === 'quote' ? 'italic border-l-2 border-l-[var(--wf-accent)]' : ''
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Add Block Bar */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-3">
              <span className="mr-1 text-[11px] text-slate-500">Add block:</span>
              {([
                ['text', 'Section'],
                ['quote', 'Quote'],
                ['callout', 'Callout'],
                ['embed_map', 'Map'],
                ['embed_timeline', 'Timeline'],
                ['embed_tree', 'Tree'],
                ['embed_canvas', 'Canvas'],
              ] as [DocumentBlock['kind'], string][]).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => addBlock(k)}
                  className="rounded-md border border-slate-800 bg-[#121824] px-2 py-1 text-[11px] text-slate-300 hover:border-[var(--wf-accent)] hover:text-white"
                >
                  + {lbl}
                </button>
              ))}
            </div>

            {/* Live Detected Mentions Bar */}
            {detectedMentions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/80 bg-[#0e1420] px-3 py-2">
                <Sparkles className="h-3.5 w-3.5 text-[var(--wf-accent-hover)]" />
                <span className="text-[11px] font-medium text-slate-400">Detected mentions:</span>
                {detectedMentions.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenDocument(m.id, m.title)}
                    className="rounded-full border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-200 hover:border-[var(--wf-accent)] hover:text-white"
                  >
                    {m.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-800/70 bg-[#0b0f17] px-4 py-1.5 text-[11px] text-slate-500">
          <span>{wordCount.toLocaleString()} words · {subtype ? `${typeMeta.label} / ${subtype}` : typeMeta.label}</span>
          <span>Updated {new Date(doc.updated_at).toLocaleString()}</span>
        </div>
      </div>

      {/* Right Contextual Drawer */}
      {drawer !== 'none' && (
        <aside className="wf-slide-in flex w-72 shrink-0 flex-col border-l border-white/10 bg-[#0d1322]/85">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
            <span className="text-xs font-semibold capitalize text-slate-200">
              {drawer === 'backlinks' ? 'Links & Backlinks' : drawer === 'versions' ? 'Version History' : drawer}
            </span>
            <button type="button" onClick={() => setDrawer('none')} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
            {drawer === 'backlinks' && (
              <>
                <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#131926] p-2.5">
                  <div className="text-[11px] font-semibold text-slate-300">Add Relationship</div>
                  <select
                    value={newLinkTarget}
                    onChange={(e) => setNewLinkTarget(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-xs text-slate-200"
                  >
                    <option value="">Target card…</option>
                    {allDocs.filter((d) => d.id !== doc.id).map((d) => (
                      <option key={d.id} value={d.id}>{d.title}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="Relation label (e.g. mentored, rival of)"
                    className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-xs text-slate-200"
                  />
                  <div className="flex gap-1.5">
                    <input type="number" value={newLinkSince} onChange={(e) => setNewLinkSince(e.target.value)} placeholder="From yr" className="w-1/2 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-[11px] text-slate-200" />
                    <input type="number" value={newLinkUntil} onChange={(e) => setNewLinkUntil(e.target.value)} placeholder="To yr" className="w-1/2 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-[11px] text-slate-200" />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAddLink()}
                    disabled={!newLinkTarget}
                    className="w-full rounded bg-[var(--wf-accent)] py-1 text-xs font-medium text-white disabled:opacity-40"
                  >
                    Link Card
                  </button>
                </div>

                {backlinks && (
                  <>
                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Outgoing ({backlinks.outgoing.length})
                      </div>
                      <div className="space-y-1">
                        {backlinks.outgoing.map((lk) => (
                          <div key={lk.id} className="flex items-center justify-between gap-1 rounded bg-slate-800/50 px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenDocument(lk.target_doc_id, lk.peer_title ?? 'Card')}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="truncate font-medium text-slate-200">{lk.peer_title}</div>
                              <div className="text-[10px] text-slate-400">
                                {lk.relation_label}
                                {(lk.since_year != null || lk.until_year != null) && ` (${lk.since_year ?? '…'}–${lk.until_year ?? 'now'})`}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteLink(lk.id);
                                setBacklinks(await api.getBacklinks(doc.id));
                              }}
                              className="text-slate-500 hover:text-rose-300"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Incoming Backlinks ({backlinks.incoming.length})
                      </div>
                      {backlinks.incoming.length === 0 ? (
                        <p className="text-[11px] text-slate-500">No incoming links yet.</p>
                      ) : (
                        <div className="space-y-1">
                          {backlinks.incoming.map((lk) => (
                            <button
                              key={lk.id}
                              type="button"
                              onClick={() => onOpenDocument(lk.source_doc_id, lk.peer_title ?? 'Card')}
                              className="w-full rounded bg-slate-800/50 px-2 py-1.5 text-left hover:bg-slate-800"
                            >
                              <div className="font-medium text-slate-200">{lk.peer_title}</div>
                              <div className="text-[10px] text-slate-400">← {lk.relation_label}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Mentioned In ({backlinks.mentions.length})
                      </div>
                      <div className="space-y-1">
                        {backlinks.mentions.map((m) => (
                          <button
                            key={m.doc_id}
                            type="button"
                            onClick={() => onOpenDocument(m.doc_id, m.title)}
                            className="w-full rounded bg-slate-800/40 px-2 py-1 text-left text-slate-300 hover:bg-slate-800"
                          >
                            {m.title} <span className="text-[10px] text-slate-500">({m.matched})</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {(backlinks.timeline_events.length > 0 || backlinks.map_markers.length > 0) && (
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Timeline & Map Refs
                        </div>
                        {backlinks.timeline_events.map((ev) => (
                          <div key={ev.event_id} className="py-0.5 text-[11px] text-amber-300">
                            • {ev.title} (Year {ev.start_year})
                          </div>
                        ))}
                        {backlinks.map_markers.map((mk) => (
                          <div key={mk.marker_id} className="py-0.5 text-[11px] text-emerald-300">
                            • Pin: {mk.label}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {drawer === 'templates' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleSaveAsTemplate()}
                  className="w-full rounded-lg bg-[var(--wf-accent)] py-1.5 font-medium text-white hover:bg-[var(--wf-accent-hover)]"
                >
                  Save Current Card as Template
                </button>
                <div className="space-y-1.5">
                  {templates.map((tpl) => (
                    <div key={tpl.id} className="rounded-lg border border-slate-800 bg-[#131926] p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-200">{tpl.name}</div>
                          <div className="text-[10px] text-slate-400">{tpl.description}</div>
                        </div>
                        {!tpl.is_builtin && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteTemplate(tpl.id);
                              setTemplates(await api.listTemplates(doc.world_id));
                            }}
                            className="text-slate-500 hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyTemplate(tpl)}
                        className="mt-2 w-full rounded border border-slate-700 py-1 text-[11px] text-slate-200 hover:border-[var(--wf-accent)] hover:text-white"
                      >
                        Apply Template
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawer === 'versions' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleSaveSnapshot()}
                  className="w-full rounded-lg bg-[var(--wf-accent)] py-1.5 font-medium text-white hover:bg-[var(--wf-accent-hover)]"
                >
                  Save Snapshot Now
                </button>
                {versions.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No snapshots yet.</p>
                ) : (
                  versions.map((v) => (
                    <div key={v.id} className="rounded-lg border border-slate-800 bg-[#131926] p-2.5">
                      <div className="font-medium text-slate-200">{v.label}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {v.word_count} words · {new Date(v.created_at).toLocaleString()}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRestoreVersion(v.id)}
                        className="mt-2 w-full rounded border border-slate-700 py-1 text-[11px] text-slate-200 hover:border-amber-400 hover:text-amber-200"
                      >
                        Restore This Version
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {drawer === 'comments' && (
              <div className="space-y-2.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && newComment.trim()) {
                        await api.createComment(doc.id, newComment.trim());
                        setNewComment('');
                        setComments(await api.listComments(doc.id));
                      }
                    }}
                    placeholder="Add a note/comment…"
                    className="min-w-0 flex-1 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-xs text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newComment.trim()) return;
                      await api.createComment(doc.id, newComment.trim());
                      setNewComment('');
                      setComments(await api.listComments(doc.id));
                    }}
                    className="rounded bg-[var(--wf-accent)] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    Post
                  </button>
                </div>
                {comments.map((cm) => (
                  <div
                    key={cm.id}
                    className={`rounded-lg border p-2.5 ${
                      cm.resolved ? 'border-slate-800/60 bg-slate-900/40 opacity-60' : 'border-slate-800 bg-[#131926]'
                    }`}
                  >
                    <p className="text-slate-200">{cm.body}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{cm.author}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleCommentResolved(cm.id, !cm.resolved);
                            setComments(await api.listComments(doc.id));
                          }}
                          className="text-[var(--wf-accent-hover)]"
                        >
                          {cm.resolved ? 'Reopen' : 'Resolve'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteComment(cm.id);
                            setComments(await api.listComments(doc.id));
                          }}
                          className="text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
