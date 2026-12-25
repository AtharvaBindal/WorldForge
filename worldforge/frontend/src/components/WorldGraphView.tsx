import React, { useEffect, useRef, useState } from 'react';
import cytoscape, { type Core } from 'cytoscape';
import { Filter, Network, Pin, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { getTypeMeta, type EntityType, type GraphResponse } from '../types';

interface WorldGraphViewProps {
  worldId: string;
  entityTypes: EntityType[];
  onOpenDocument: (docId: string, title: string) => void;
}

export const WorldGraphView: React.FC<WorldGraphViewProps> = ({
  worldId,
  entityTypes,
  onOpenDocument,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [layoutName, setLayoutName] = useState<'cose' | 'circle' | 'grid' | 'concentric'>('cose');
  const [includeMentions, setIncludeMentions] = useState(true);
  const [yearFilterOn, setYearFilterOn] = useState(false);
  const [year, setYear] = useState(420);
  const [hiddenTypes, setHiddenTypes] = useState<string[]>([]);
  const [selectedNode, setSelectedNode] = useState<{ id: string; label: string; doc_type: string; word_count: number } | null>(null);
  const [hideOrphans, setHideOrphans] = useState(false);

  const load = async () => {
    const data = await api.getGraph(worldId, yearFilterOn ? year : null, includeMentions);
    setGraph(data);
  };

  useEffect(() => {
    void load();
  }, [worldId, includeMentions, yearFilterOn, year]);

  useEffect(() => {
    if (!containerRef.current || !graph) return;

    const colorMap = new Map<string, string>();
    entityTypes.forEach((t) => colorMap.set(t.slug, t.color));

    const visibleNodes = graph.nodes.filter((n) => !hiddenTypes.includes(n.doc_type));
    const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
    const visibleEdges = graph.edges.filter(
      (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)
    );
    const connected = new Set<string>();
    visibleEdges.forEach((e) => {
      connected.add(e.source);
      connected.add(e.target);
    });

    const finalNodes = hideOrphans
      ? visibleNodes.filter((n) => connected.has(n.id))
      : visibleNodes;
    const finalNodeIds = new Set(finalNodes.map((n) => n.id));
    const finalEdges = visibleEdges.filter(
      (e) => finalNodeIds.has(e.source) && finalNodeIds.has(e.target)
    );

    if (cyRef.current) {
      cyRef.current.destroy();
    }

    const cy = cytoscape({
      container: containerRef.current,
      elements: [
        ...finalNodes.map((n) => ({
          data: {
            id: n.id,
            label: n.label,
            doc_type: n.doc_type,
            word_count: n.word_count,
            color: colorMap.get(n.doc_type) ?? getTypeMeta(n.doc_type).color,
          },
        })),
        ...finalEdges.map((e) => ({
          data: {
            id: e.id,
            source: e.source,
            target: e.target,
            label: e.label,
            kind: e.kind,
          },
        })),
      ],
      style: [
        {
          selector: 'node',
          style: {
            'background-color': 'data(color)',
            label: 'data(label)',
            color: '#e2e8f0',
            'font-size': 11,
            'text-valign': 'bottom',
            'text-margin-y': 6,
            'border-width': 2,
            'border-color': '#0f172a',
            width: 34,
            height: 34,
          },
        },
        {
          selector: 'edge',
          style: {
            width: 1.6,
            'line-color': '#475569',
            'target-arrow-color': '#64748b',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            label: 'data(label)',
            'font-size': 9,
            color: '#94a3b8',
            'text-background-color': '#0c1018',
            'text-background-opacity': 0.85,
            'text-background-padding': '2px',
          },
        },
        {
          selector: 'edge[kind = "mention"]',
          style: {
            'line-style': 'dashed',
            'line-color': '#334155',
            width: 1.2,
          },
        },
        {
          selector: 'node:selected',
          style: {
            'border-color': '#ffffff',
            'border-width': 3,
          },
        },
      ],
      layout: { name: layoutName, animate: false, padding: 48 } as cytoscape.LayoutOptions,
    });

    cy.on('tap', 'node', (evt) => {
      const d = evt.target.data();
      setSelectedNode({ id: d.id, label: d.label, doc_type: d.doc_type, word_count: d.word_count });
    });

    cy.on('dbltap', 'node', (evt) => {
      const d = evt.target.data();
      onOpenDocument(d.id, d.label);
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [graph, layoutName, hiddenTypes, hideOrphans, entityTypes, onOpenDocument]);

  const toggleType = (slug: string) =>
    setHiddenTypes((prev) => (prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]));

  const togglePinSelected = () => {
    if (!selectedNode || !cyRef.current) return;
    const node = cyRef.current.getElementById(selectedNode.id);
    if (node.locked()) node.unlock();
    else node.lock();
  };

  const uniqueTypes = Array.from(new Set(graph?.nodes.map((n) => n.doc_type) ?? []));

  return (
    <div className="flex h-full flex-col bg-[#0a0e16]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141f] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-white">
            <Network className="h-4 w-4 text-[var(--wf-accent-hover)]" />
            World Graph
          </span>
          <select
            value={layoutName}
            onChange={(e) => setLayoutName(e.target.value as typeof layoutName)}
            className="rounded border border-slate-700 bg-[#141a26] px-2 py-1 text-xs text-slate-200"
          >
            <option value="cose">Force Cluster</option>
            <option value="circle">Circle</option>
            <option value="concentric">Concentric</option>
            <option value="grid">Grid</option>
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input type="checkbox" checked={includeMentions} onChange={(e) => setIncludeMentions(e.target.checked)} className="accent-[var(--wf-accent)]" />
            Mentions
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input type="checkbox" checked={hideOrphans} onChange={(e) => setHideOrphans(e.target.checked)} className="accent-[var(--wf-accent)]" />
            Hide unconnected
          </label>
        </div>

        {/* World Time Slider */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input type="checkbox" checked={yearFilterOn} onChange={(e) => setYearFilterOn(e.target.checked)} className="accent-[var(--wf-accent)]" />
            Time Slider:
          </label>
          {yearFilterOn && (
            <div className="flex items-center gap-2">
              <input type="range" min={0} max={1000} value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" />
              <span className="font-mono text-[11px] text-amber-300">Yr {year}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            title="Refresh graph"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Type filter chips */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/70 bg-[#0d121c] px-4 py-1.5 text-[11px]">
        <Filter className="h-3 w-3 text-slate-500" />
        {uniqueTypes.map((slug) => {
          const hidden = hiddenTypes.includes(slug);
          const meta = getTypeMeta(slug);
          return (
            <button
              key={slug}
              type="button"
              onClick={() => toggleType(slug)}
              className={`rounded-full border px-2 py-0.5 transition ${
                hidden
                  ? 'border-slate-800 bg-transparent text-slate-600 line-through'
                  : 'border-slate-700 bg-slate-800/80 text-slate-200'
              }`}
            >
              {meta.label}
            </button>
          );
        })}
        <span className="ml-auto text-slate-500">
          {graph?.nodes.length ?? 0} nodes · {graph?.edges.length ?? 0} connections · Double-click node to open
        </span>
      </div>

      {/* Graph Surface */}
      <div className="relative flex-1 overflow-hidden">
        <div ref={containerRef} className="h-full w-full" />
        {selectedNode && (
          <div className="absolute bottom-4 right-4 w-60 rounded-xl border border-slate-700 bg-[#131926]/95 p-3 shadow-2xl">
            <div className="text-xs font-semibold text-white">{selectedNode.label}</div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {getTypeMeta(selectedNode.doc_type).label} · {selectedNode.word_count} words
            </div>
            <div className="mt-2.5 flex gap-1.5">
              <button
                type="button"
                onClick={() => onOpenDocument(selectedNode.id, selectedNode.label)}
                className="flex-1 rounded bg-[var(--wf-accent)] py-1 text-[11px] font-medium text-white"
              >
                Open Card
              </button>
              <button
                type="button"
                onClick={togglePinSelected}
                className="flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
              >
                <Pin className="h-3 w-3" />
                Pin
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
