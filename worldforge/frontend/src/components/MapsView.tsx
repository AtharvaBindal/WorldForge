import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Layers, MapPin, Plus, Trash2, Upload } from 'lucide-react';
import { api } from '../api/client';
import type { MapMarker, WorldDocument, WorldMap } from '../types';

interface MapsViewProps {
  worldId: string;
  documents: WorldDocument[];
  onOpenDocument: (docId: string, title: string) => void;
}

const TRAVEL_MODES = [
  { id: 'walk', label: 'Foot (30 km/day)', speed: 30 },
  { id: 'sail', label: 'Solar Ferry / Ship (160 km/day)', speed: 160 },
  { id: 'rail', label: 'High-Speed Rail / Tether (600 km/day)', speed: 600 },
];

export const MapsView: React.FC<MapsViewProps> = ({
  worldId,
  documents,
  onOpenDocument,
}) => {
  const [maps, setMaps] = useState<WorldMap[]>([]);
  const [activeId, setActiveId] = useState('');
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]);
  const [tilt3d, setTilt3d] = useState(false);
  const [yearFilter, setYearFilter] = useState<string>('');
  const [placing, setPlacing] = useState(false);
  const [pinLabel, setPinLabel] = useState('');
  const [pinLayer, setPinLayer] = useState('Settlements');
  const [pinDocId, setPinDocId] = useState('');
  const [selectedMarker, setSelectedMarker] = useState<MapMarker | null>(null);
  const [fromPin, setFromPin] = useState('');
  const [toPin, setToPin] = useState('');
  const [travelMode, setTravelMode] = useState(TRAVEL_MODES[1].id);
  const [newMapName, setNewMapName] = useState('');

  const load = async () => {
    const list = await api.listMaps(worldId);
    setMaps(list);
    if (list.length > 0 && !list.some((m) => m.id === activeId)) {
      setActiveId(list[0].id);
    }
  };

  useEffect(() => {
    void load();
  }, [worldId]);

  const active = maps.find((m) => m.id === activeId) ?? maps[0];
  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const visibleMarkers = (active?.markers ?? []).filter((mk) => {
    if (hiddenLayers.includes(mk.layer)) return false;
    if (yearFilter.trim() !== '') {
      const yr = Number(yearFilter);
      if (mk.year_from != null && yr < mk.year_from) return false;
      if (mk.year_until != null && yr > mk.year_until) return false;
    }
    return true;
  });

  const handleCanvasClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placing || !active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const label = pinLabel.trim() || `Pin ${(active.markers?.length ?? 0) + 1}`;
    await api.createMarker(active.id, {
      label,
      x,
      y,
      layer: pinLayer,
      icon_kind: pinLayer === 'Hazards' ? 'hazard' : pinLayer === 'Routes' ? 'route' : 'station',
      color: pinLayer === 'Hazards' ? '#f59e0b' : pinLayer === 'Routes' ? '#06b6d4' : '#10b981',
      linked_doc_id: pinDocId || null,
    });
    setPinLabel('');
    setPlacing(false);
    await load();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !active) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await api.updateMap(active.id, { image_url: reader.result });
        await load();
      }
    };
    reader.readAsDataURL(file);
  };

  const travelResult = useMemo(() => {
    if (!active || !fromPin || !toPin || fromPin === toPin) return null;
    const a = active.markers.find((m) => m.id === fromPin);
    const b = active.markers.find((m) => m.id === toPin);
    if (!a || !b) return null;
    const distUnits = Math.hypot(b.x - a.x, b.y - a.y);
    const km = Math.round((distUnits / 100) * active.scale_km_per_100);
    const speed = TRAVEL_MODES.find((t) => t.id === travelMode)?.speed ?? 160;
    const days = Math.max(0.1, km / speed);
    return { km, days: days.toFixed(1) };
  }, [active, fromPin, toPin, travelMode]);

  const bgGradient =
    active?.theme === 'parchment'
      ? 'radial-gradient(circle at 45% 40%, #3d3122, #1c1610 75%)'
      : active?.theme === 'ocean'
        ? 'radial-gradient(circle at 50% 45%, #12364d, #07131e 75%)'
        : 'radial-gradient(circle at 50% 45%, #132238, #060911 80%)';

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#090d14]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f141f] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="h-4 w-4 text-emerald-400" />
          <select value={active?.id ?? ''} onChange={(e) => setActiveId(e.target.value)} className="rounded border border-slate-700 bg-[#141a26] px-2 py-1 text-white">
            {maps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <input value={newMapName} onChange={(e) => setNewMapName(e.target.value)} placeholder="New map…" className="w-28 rounded border border-slate-800 bg-[#0b1019] px-2 py-1 text-slate-200" />
          <button
            type="button"
            onClick={async () => {
              if (!newMapName.trim()) return;
              const m = await api.createMap(worldId, { name: newMapName.trim() });
              setNewMapName('');
              await load();
              setActiveId(m.id);
            }}
            className="rounded border border-slate-700 px-2 py-1 text-slate-200 hover:bg-slate-800"
          >
            + Map
          </button>
          <label className="flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-2 py-1 text-slate-300 hover:bg-slate-800">
            <Upload className="h-3 w-3" />
            Upload Image
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            placeholder="Year filter"
            className="w-24 rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200"
          />
          <button
            type="button"
            onClick={() => setTilt3d((v) => !v)}
            className={`rounded border px-2 py-1 ${tilt3d ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-white' : 'border-slate-700 text-slate-300'}`}
          >
            3D Tilt
          </button>
          <button
            type="button"
            onClick={() => setPlacing((v) => !v)}
            className={`flex items-center gap-1 rounded px-2.5 py-1 font-medium ${placing ? 'bg-amber-500 text-slate-950' : 'bg-[var(--wf-accent)] text-white'}`}
          >
            <Plus className="h-3 w-3" />
            {placing ? 'Click map to place' : 'Add Pin'}
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Map surface */}
        <div className="flex flex-1 items-center justify-center overflow-auto p-6" style={{ perspective: '1000px' }}>
          {active && (
            <div
              onClick={handleCanvasClick}
              className={`relative aspect-[16/10] w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-700/80 shadow-2xl transition-transform duration-500 ${
                placing ? 'cursor-crosshair ring-2 ring-amber-400' : ''
              }`}
              style={{
                background: active.image_url ? '#090d14' : bgGradient,
                transform: tilt3d ? 'rotateX(24deg) scale(0.95)' : 'none',
              }}
            >
              {active.image_url ? (
                <img src={active.image_url} alt={active.name} className="h-full w-full object-cover" />
              ) : (
                <svg className="absolute inset-0 h-full w-full opacity-25" viewBox="0 0 100 100" preserveAspectRatio="none">
                  {[20, 40, 60, 80].map((v) => (
                    <g key={v}>
                      <line x1={v} y1={0} x2={v} y2={100} stroke="#38bdf8" strokeWidth="0.15" />
                      <line x1={0} y1={v} x2={100} y2={v} stroke="#38bdf8" strokeWidth="0.15" />
                    </g>
                  ))}
                  <circle cx="50" cy="50" r="28" fill="none" stroke="#06b6d4" strokeWidth="0.25" strokeDasharray="1 1" />
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#64748b" strokeWidth="0.2" strokeDasharray="2 2" />
                </svg>
              )}

              {/* Markers */}
              {visibleMarkers.map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMarker(mk);
                  }}
                  style={{ left: `${mk.x}%`, top: `${mk.y}%` }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <span
                    className="block h-4 w-4 rounded-full border-2 border-white shadow-lg transition group-hover:scale-125"
                    style={{ backgroundColor: mk.color }}
                  />
                  <span className="mt-1 block whitespace-nowrap rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
                    {mk.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <aside className="flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-l border-slate-800 bg-[#0f141f] p-3 text-xs">
          {placing && (
            <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5">
              <div className="font-semibold text-amber-200">New Pin Details</div>
              <input value={pinLabel} onChange={(e) => setPinLabel(e.target.value)} placeholder="Label…" className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-white" />
              <select value={pinLayer} onChange={(e) => setPinLayer(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
                {(active?.layers ?? ['Settlements', 'Routes', 'Hazards']).map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <select value={pinDocId} onChange={(e) => setPinDocId(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
                <option value="">Link card…</option>
                {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-300">
              <Layers className="h-3.5 w-3.5" />
              Layers
            </div>
            {(active?.layers ?? []).map((layer) => (
              <label key={layer} className="flex cursor-pointer items-center gap-2 py-1 text-slate-300">
                <input
                  type="checkbox"
                  checked={!hiddenLayers.includes(layer)}
                  onChange={() =>
                    setHiddenLayers((prev) =>
                      prev.includes(layer) ? prev.filter((x) => x !== layer) : [...prev, layer]
                    )
                  }
                  className="accent-[var(--wf-accent)]"
                />
                {layer}
              </label>
            ))}
          </div>

          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#131926] p-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Compass className="h-3.5 w-3.5 text-cyan-400" />
              Travel-Time Checker
            </div>
            <select value={fromPin} onChange={(e) => setFromPin(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
              <option value="">From…</option>
              {active?.markers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <select value={toPin} onChange={(e) => setToPin(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
              <option value="">To…</option>
              {active?.markers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <select value={travelMode} onChange={(e) => setTravelMode(e.target.value)} className="w-full rounded border border-slate-700 bg-[#0b1019] px-2 py-1 text-slate-200">
              {TRAVEL_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            {travelResult && (
              <div className="rounded bg-cyan-500/15 px-2 py-1.5 text-[11px] text-cyan-200">
                ~{travelResult.km} km · <strong>{travelResult.days} days</strong>
              </div>
            )}
          </div>

          {selectedMarker && (
            <div className="space-y-2 rounded-lg border border-slate-700 bg-[#131926] p-2.5">
              <div className="font-semibold text-white">{selectedMarker.label}</div>
              <div className="text-[11px] text-slate-400">{selectedMarker.layer} · {selectedMarker.notes || 'No notes'}</div>
              {selectedMarker.linked_doc_id && docMap.has(selectedMarker.linked_doc_id) && (
                <button
                  type="button"
                  onClick={() => {
                    const d = docMap.get(selectedMarker.linked_doc_id!)!;
                    onOpenDocument(d.id, d.title);
                  }}
                  className="w-full rounded bg-[var(--wf-accent)] py-1 text-[11px] font-medium text-white"
                >
                  Open Linked Card
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await api.deleteMarker(selectedMarker.id);
                  setSelectedMarker(null);
                  await load();
                }}
                className="flex w-full items-center justify-center gap-1 rounded border border-rose-500/35 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3 w-3" />
                Delete Pin
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
