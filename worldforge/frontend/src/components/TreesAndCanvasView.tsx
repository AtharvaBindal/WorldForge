import React, { useEffect, useRef, useState } from 'react';
import { GitBranch, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { ToolRecord, WorldDocument } from '../types';

interface TreeNode {
  id: string;
  label: string;
  role: string;
  x: number;
  y: number;
  doc_id?: string;
}
interface TreeEdge {
  id: string;
  from: string;
  to: string;
  label: string;
}

export const RelationshipTreesView: React.FC<{
  worldId: string;
  documents: WorldDocument[];
  onOpenDocument: (docId: string, title: string) => void;
}> = ({ worldId, documents, onOpenDocument }) => {
  const [trees, setTrees] = useState<ToolRecord[]>([]);
  const [activeId, setActiveId] = useState('');
  const [nodeLabel, setNodeLabel] = useState('');
  const [nodeRole, setNodeRole] = useState('');
  const [nodeDocId, setNodeDocId] = useState('');
  const [edgeFrom, setEdgeFrom] = useState('');
  const [edgeTo, setEdgeTo] = useState('');
  const [edgeLabel, setEdgeLabel] = useState('Parent');
  const [newTreeName, setNewTreeName] = useState('');

  const load = async () => {
    const list = await api.listToolRecords(worldId, 'tree');
    setTrees(list);
    if (list.length > 0 && !list.some((t) => t.id === activeId)) setActiveId(list[0].id);
  };

  useEffect(() => {
    void load();
  }, [worldId]);

  const active = trees.find((t) => t.id === activeId) ?? trees[0];
  const nodes = ((active?.data?.nodes as TreeNode[]) ?? []);
  const edges = ((active?.data?.edges as TreeEdge[]) ?? []);

  const saveTree = async (nextNodes: TreeNode[], nextEdges: TreeEdge[]) => {
    if (!active) return;
    await api.updateToolRecord(active.id, { data: { ...active.data, nodes: nextNodes, edges: nextEdges } });
    await load();
  };

  const forkVariant = async () => {
    if (!active) return;
    const forked = await api.createToolRecord(worldId, {
      tool_kind: 'tree',
      title: `${active.title} (Variant)`,
      data: { ...active.data, variant: 'Variant' },
    });
    await load();
    setActiveId(forked.id);
  };

  return (
    <div className="flex h-full flex-col bg-[#0a0e16]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141f] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <GitBranch className="h-4 w-4 text-violet-400" />
          <select value={active?.id ?? ''} onChange={(e) => setActiveId(e.target.value)} className="rounded border border-slate-700 bg-[#141a26] px-2 py-1 text-white">
            {trees.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input value={newTreeName} onChange={(e) => setNewTreeName(e.target.value)} placeholder="New tree…" className="w-28 rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-slate-200" />
          <button
            type="button"
            onClick={async () => {
              if (!newTreeName.trim()) return;
              const rec = await api.createToolRecord(worldId, { tool_kind: 'tree', title: newTreeName.trim(), data: { variant: 'Main', nodes: [], edges: [] } });
              setNewTreeName('');
              await load();
              setActiveId(rec.id);
            }}
            className="rounded border border-slate-700 px-2 py-1 text-slate-200 hover:bg-slate-800"
          >
            + Tree
          </button>
          {active && (
            <button type="button" onClick={() => void forkVariant()} className="rounded border border-violet-500/40 bg-violet-500/15 px-2 py-1 text-violet-200">
              Fork Variant
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex-1 overflow-auto bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]">
          <svg className="pointer-events-none absolute inset-0 h-[700px] w-[1000px]">
            {edges.map((ed) => {
              const a = nodes.find((n) => n.id === ed.from);
              const b = nodes.find((n) => n.id === ed.to);
              if (!a || !b) return null;
              return (
                <g key={ed.id}>
                  <line x1={a.x + 80} y1={a.y + 30} x2={b.x + 80} y2={b.y + 30} stroke="#8b5cf6" strokeWidth="2" />
                  <text x={(a.x + b.x) / 2 + 80} y={(a.y + b.y) / 2 + 24} fill="#cbd5e1" fontSize="11" textAnchor="middle">
                    {ed.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="relative h-[700px] w-[1000px]">
            {nodes.map((n) => (
              <div
                key={n.id}
                style={{ left: n.x, top: n.y }}
                className="absolute w-40 rounded-xl border border-slate-700 bg-[#141a26] p-2.5 shadow-xl"
              >
                <div className="flex items-start justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => n.doc_id && onOpenDocument(n.doc_id, n.label)}
                    className="text-left text-xs font-semibold text-white hover:text-[var(--wf-accent-hover)]"
                  >
                    {n.label}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void saveTree(
                        nodes.filter((x) => x.id !== n.id),
                        edges.filter((e) => e.from !== n.id && e.to !== n.id)
                      )
                    }
                    className="text-slate-500 hover:text-rose-300"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">{n.role}</div>
              </div>
            ))}
          </div>
        </div>

        <aside className="w-64 shrink-0 space-y-4 border-l border-slate-800 bg-[#0f141f] p-3 text-xs">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-200">Add Node</div>
            <input value={nodeLabel} onChange={(e) => setNodeLabel(e.target.value)} placeholder="Name…" className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-white" />
            <input value={nodeRole} onChange={(e) => setNodeRole(e.target.value)} placeholder="Role / title…" className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-white" />
            <select value={nodeDocId} onChange={(e) => setNodeDocId(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
              <option value="">Link card…</option>
              {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </select>
            <button
              type="button"
              onClick={() => {
                if (!nodeLabel.trim()) return;
                const x = 60 + (nodes.length % 4) * 190;
                const y = 50 + Math.floor(nodes.length / 4) * 120;
                void saveTree([...nodes, { id: `n_${Date.now()}`, label: nodeLabel.trim(), role: nodeRole.trim() || 'Member', x, y, doc_id: nodeDocId }], edges);
                setNodeLabel('');
                setNodeRole('');
              }}
              className="w-full rounded bg-[var(--wf-accent)] py-1 font-medium text-white"
            >
              Add to Tree
            </button>
          </div>

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <div className="font-semibold text-slate-200">Connect Nodes</div>
            <select value={edgeFrom} onChange={(e) => setEdgeFrom(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
              <option value="">From…</option>
              {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
            </select>
            <select value={edgeTo} onChange={(e) => setEdgeTo(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
              <option value="">To…</option>
              {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
            </select>
            <input value={edgeLabel} onChange={(e) => setEdgeLabel(e.target.value)} placeholder="Relation…" className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-white" />
            <button
              type="button"
              onClick={() => {
                if (!edgeFrom || !edgeTo || edgeFrom === edgeTo) return;
                void saveTree(nodes, [...edges, { id: `e_${Date.now()}`, from: edgeFrom, to: edgeTo, label: edgeLabel.trim() || 'linked' }]);
              }}
              className="w-full rounded border border-violet-500/40 bg-violet-500/20 py-1 text-violet-100"
            >
              Connect
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

interface CanvasNote { id: string; text: string; x: number; y: number; color: string; doc_id?: string; }
interface CanvasStroke { points: { x: number; y: number }[]; color: string; }

export const InfiniteCanvasView: React.FC<{
  worldId: string;
  documents: WorldDocument[];
  onOpenDocument: (docId: string, title: string) => void;
}> = ({ worldId, documents, onOpenDocument }) => {
  const [canvases, setCanvases] = useState<ToolRecord[]>([]);
  const [activeId, setActiveId] = useState('');
  const [drawMode, setDrawMode] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [linkDocId, setLinkDocId] = useState('');
  const [dragging, setDragging] = useState<{ id: string; ox: number; oy: number } | null>(null);
  const drawingRef = useRef<{ x: number; y: number }[] | null>(null);

  const load = async () => {
    const list = await api.listToolRecords(worldId, 'canvas');
    setCanvases(list);
    if (list.length > 0 && !list.some((c) => c.id === activeId)) setActiveId(list[0].id);
  };

  useEffect(() => {
    void load();
  }, [worldId]);

  const active = canvases.find((c) => c.id === activeId) ?? canvases[0];
  const notes = (active?.data?.notes as CanvasNote[]) ?? [];
  const strokes = (active?.data?.strokes as CanvasStroke[]) ?? [];

  const saveCanvas = async (nextNotes: CanvasNote[], nextStrokes: CanvasStroke[]) => {
    if (!active) return;
    await api.updateToolRecord(active.id, { data: { notes: nextNotes, strokes: nextStrokes } });
    await load();
  };

  return (
    <div className="flex h-full flex-col bg-[#0a0e16]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141f] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Pencil className="h-4 w-4 text-cyan-400" />
          <span className="font-semibold text-white">{active?.title ?? 'Canvas'}</span>
          <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Sticky note text…" className="w-40 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-white" />
          <select value={linkDocId} onChange={(e) => setLinkDocId(e.target.value)} className="rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
            <option value="">No card link</option>
            {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              const title = noteText.trim() || (linkDocId ? documents.find((d) => d.id === linkDocId)?.title ?? 'Card' : 'New note');
              void saveCanvas([...notes, { id: `c_${Date.now()}`, text: title, x: 80 + (notes.length * 24) % 400, y: 80 + (notes.length * 18) % 240, color: '#06b6d4', doc_id: linkDocId || undefined }], strokes);
              setNoteText('');
            }}
            className="flex items-center gap-1 rounded bg-[var(--wf-accent)] px-2.5 py-1 text-white"
          >
            <Plus className="h-3 w-3" /> Add Tile
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setDrawMode((v) => !v)} className={`rounded border px-2.5 py-1 ${drawMode ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-300'}`}>
            {drawMode ? 'Drawing ON' : 'Ink Draw'}
          </button>
          <button type="button" onClick={() => void saveCanvas(notes, [])} className="rounded border border-slate-700 px-2 py-1 text-slate-300 hover:bg-slate-800">
            Clear Ink
          </button>
        </div>
      </div>

      <div
        className={`relative flex-1 overflow-auto bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] ${drawMode ? 'cursor-crosshair' : ''}`}
        onMouseDown={(e) => {
          if (!drawMode) return;
          const r = e.currentTarget.getBoundingClientRect();
          drawingRef.current = [{ x: e.clientX - r.left, y: e.clientY - r.top }];
        }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (drawMode && drawingRef.current) {
            drawingRef.current.push({ x: e.clientX - r.left, y: e.clientY - r.top });
          } else if (dragging) {
            const nx = Math.max(0, e.clientX - r.left - dragging.ox);
            const ny = Math.max(0, e.clientY - r.top - dragging.oy);
            setCanvases((prev) =>
              prev.map((c) =>
                c.id === active?.id
                  ? { ...c, data: { ...c.data, notes: notes.map((n) => (n.id === dragging.id ? { ...n, x: nx, y: ny } : n)) } }
                  : c
              )
            );
          }
        }}
        onMouseUp={() => {
          if (drawMode && drawingRef.current && drawingRef.current.length > 1) {
            void saveCanvas(notes, [...strokes, { points: drawingRef.current, color: '#38bdf8' }]);
          }
          drawingRef.current = null;
          if (dragging) {
            setDragging(null);
            void saveCanvas(notes, strokes);
          }
        }}
      >
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          {strokes.map((st, idx) => (
            <polyline
              key={idx}
              fill="none"
              stroke={st.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={st.points.map((p) => `${p.x},${p.y}`).join(' ')}
            />
          ))}
        </svg>

        {notes.map((n) => (
          <div
            key={n.id}
            style={{ left: n.x, top: n.y, borderTopColor: n.color }}
            onMouseDown={(e) => {
              if (drawMode) return;
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              setDragging({ id: n.id, ox: e.clientX - r.left, oy: e.clientY - r.top });
            }}
            onDoubleClick={() => n.doc_id && onOpenDocument(n.doc_id, n.text)}
            className="absolute w-52 cursor-grab rounded-xl border border-t-4 border-slate-700 bg-[#141a26] p-3 text-xs text-slate-100 shadow-xl active:cursor-grabbing"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="leading-snug">{n.text}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void saveCanvas(notes.filter((x) => x.id !== n.id), strokes);
                }}
                className="text-slate-500 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            {n.doc_id && <div className="mt-1.5 text-[10px] text-cyan-300">Double-click to open card</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
