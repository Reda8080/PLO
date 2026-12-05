import { useQueries, useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/endpoints';
import { qk } from '../../api/queryKeys';
import type { Run, Schedule } from '../../api/types';
import { Button, Card, EmptyState, ErrorState, Field, LoadingState, Select } from '../../components/ui';
import { SimulatedBadge } from '../../components/ui/ModelBasedBadge';
import { fmtDelay, fmtHMS } from '../../lib/format';
import { riskColor } from '../../lib/palette';
import {
  CITY_PRESETS,
  DELAY_CLASS_COLOR,
  delayClass,
  edgeLines,
  hasRealCoordinates,
  type LatLon,
  projectNodes,
  snapshot,
  type Timeline,
  timelinesFromSchedule,
  timelinesFromTrace,
  timeRange,
} from './geo';

const SPEEDS = [10, 30, 60, 120, 300, 600];
const CITY_KEY = 'hawkflow.mapCity';
const NODE_COLOR: Record<string, string> = { station: '#0072B2', stop: '#0072B2', intersection: '#666666' };

interface Source {
  id: string;
  label: string;
  kind: 'plan' | 'sim' | 'run';
}

function loadCity(): LatLon {
  try {
    const raw = localStorage.getItem(CITY_KEY);
    if (raw) {
      const v = JSON.parse(raw);
      if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number')) return v as LatLon;
    }
  } catch {
    /* ignore */
  }
  return CITY_PRESETS[0].center;
}

export function MapPlayback({ run, solutionId, isBest }: { run: Run; solutionId: number; isBest: boolean }) {
  const dataset = useQuery({ queryKey: qk.dataset(run.dataset_id), queryFn: () => api.getDataset(run.dataset_id) });
  const networkId = dataset.data?.network_id;
  const graph = useQuery({ queryKey: qk.networkGraph(networkId ?? -1), queryFn: () => api.getGraph(networkId as number), enabled: networkId != null });
  const plan = useQuery({ queryKey: qk.schedule(run.id, isBest ? null : solutionId), queryFn: () => api.schedule(run.id, isBest ? null : solutionId) });
  const sims = useQuery({ queryKey: qk.simulations(solutionId), queryFn: () => api.listSimulations(solutionId) });
  const others = useQuery({
    queryKey: ['runs', 'list', 'dataset', run.dataset_id, 'completed'],
    queryFn: () => api.listRuns({ dataset_id: run.dataset_id, status: 'completed', limit: 50 }),
  });

  const sources: Source[] = useMemo(() => {
    const list: Source[] = [{ id: `plan:${run.id}`, label: `This run — ${run.algorithm.toUpperCase()} schedule (planned)`, kind: 'plan' }];
    (sims.data ?? [])
      .filter((s) => s.status === 'completed')
      .forEach((s) => list.push({ id: `sim:${s.id}`, label: `Simulated replay of this schedule (seed ${s.seed}, ${s.params?.dist ?? ''})`, kind: 'sim' }));
    (others.data?.items ?? [])
      .filter((r) => r.id !== run.id)
      .forEach((r) => list.push({ id: `run:${r.id}`, label: `Compare: ${r.algorithm.toUpperCase()} run ${r.label ?? r.id.slice(0, 8)} (planned)`, kind: 'run' }));
    return list;
  }, [run, sims.data, others.data]);

  const [sourceId, setSourceId] = useState(`plan:${run.id}`);
  const source = sources.find((s) => s.id === sourceId) ?? sources[0];
  const simId = source.kind === 'sim' ? source.id.slice(4) : null;
  const otherRunId = source.kind === 'run' ? source.id.slice(4) : null;
  const [simQ, otherQ] = useQueries({
    queries: [
      { queryKey: qk.simulation(simId ?? '-'), queryFn: () => api.getSimulation(simId as string), enabled: !!simId },
      { queryKey: qk.schedule(otherRunId ?? '-', null), queryFn: () => api.schedule(otherRunId as string, null), enabled: !!otherRunId },
    ],
  });

  const timelines: Timeline[] | null = useMemo(() => {
    if (!plan.data) return null;
    if (source.kind === 'plan') return timelinesFromSchedule(plan.data.entries);
    if (source.kind === 'sim') return simQ.data?.trace ? timelinesFromTrace(simQ.data.trace, plan.data.entries) : null;
    return otherQ.data ? timelinesFromSchedule((otherQ.data as Schedule).entries) : null;
  }, [plan.data, source.kind, simQ.data, otherQ.data]);

  const [city, setCity] = useState<LatLon>(loadCity);
  const [placing, setPlacing] = useState(false);
  const realCoords = graph.data ? hasRealCoordinates(graph.data.nodes) : false;
  const coords = useMemo(() => (graph.data ? projectNodes(graph.data.nodes, city) : new Map<string, LatLon>()), [graph.data, city]);
  const threshold = dataset.data?.rules?.punctuality_threshold_s ?? 180;

  const [t0, t1] = useMemo(() => (timelines ? timeRange(timelines) : [0, 0]), [timelines]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(60);
  useEffect(() => {
    setTime(t0);
    setPlaying(false);
  }, [t0, sourceId]);

  // animation loop
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((t) => {
        const nt = t + dt * speed;
        if (nt >= t1 + 120) {
          setPlaying(false);
          return t1 + 120;
        }
        return nt;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, t1]);

  const snap = useMemo(() => (timelines ? snapshot(timelines, time, coords, threshold) : null), [timelines, time, coords, threshold]);

  // ---- Leaflet map -------------------------------------------------------
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const netLayer = useRef<L.LayerGroup | null>(null);
  const vehLayer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, L.CircleMarker>());
  const placingRef = useRef(placing);
  placingRef.current = placing;

  useEffect(() => {
    if (!container) return;
    const m = L.map(container, { zoomControl: true, preferCanvas: true }).setView(city, 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    netLayer.current = L.layerGroup().addTo(m);
    vehLayer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (!placingRef.current) return;
      const c: LatLon = [e.latlng.lat, e.latlng.lng];
      setCity(c);
      localStorage.setItem(CITY_KEY, JSON.stringify(c));
      setPlacing(false);
    });
    map.current = m;
    const mks = markers.current;
    return () => {
      m.remove();
      map.current = null;
      mks.clear();
    };
    // the map is created once per container; later centre changes go through fitBounds
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container]);

  // network layer
  const [mapReady, setMapReady] = useState(0);
  useEffect(() => {
    if (container) setMapReady((n) => n + 1);
  }, [container]);
  useEffect(() => {
    const m = map.current;
    const layer = netLayer.current;
    if (!m || !layer || !graph.data) return;
    layer.clearLayers();
    for (const { edge, line } of edgeLines(graph.data.edges, coords)) {
      L.polyline(line, {
        color: riskColor(edge.safety_risk),
        weight: edge.single_track ? 4 : 6,
        opacity: 0.85,
        dashArray: edge.single_track ? '8 6' : undefined,
      })
        .bindTooltip(
          `<b>${edge.id}</b> ${edge.single_track ? '(single track)' : ''}<br/>${(edge.length_m / 1000).toFixed(2)} km · headway ${edge.headway_s}s · capacity ${edge.capacity}<br/>safety risk ${edge.safety_risk.toFixed(2)}`,
          { sticky: true },
        )
        .addTo(layer);
    }
    for (const n of graph.data.nodes) {
      const p = coords.get(n.id);
      if (!p) continue;
      const isStop = n.kind !== 'intersection';
      L.circleMarker(p, {
        radius: isStop ? 6 : 3,
        color: '#ffffff',
        weight: 2,
        fillColor: NODE_COLOR[n.kind] ?? '#0072B2',
        fillOpacity: 1,
      })
        .bindTooltip(`<b>${n.label}</b> (${n.id})<br/>${n.kind}${n.resources.length ? ` · ${n.resources.length} platform/bay(s)` : ''}`)
        .addTo(layer);
    }
    const pts = [...coords.values()];
    if (pts.length) m.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 15 });
  }, [graph.data, coords, mapReady]);

  // vehicle layer (reuse markers between frames)
  useEffect(() => {
    const layer = vehLayer.current;
    if (!layer || !snap) return;
    const seen = new Set<string>();
    for (const p of snap.positions) {
      seen.add(p.vehicle);
      const color = DELAY_CLASS_COLOR[delayClass(p.delay_s, threshold)];
      const tip = `<b>${p.vehicle}</b> (${p.vehicleType})<br/>${p.state} · ${p.where}<br/>delay ${fmtDelay(p.delay_s)}`;
      let mk = markers.current.get(p.vehicle);
      if (!mk) {
        mk = L.circleMarker(p.pos, { radius: 8, color: '#1f2937', weight: 1.5, fillColor: color, fillOpacity: 0.95 }).bindTooltip(tip);
        mk.addTo(layer);
        markers.current.set(p.vehicle, mk);
      } else {
        mk.setLatLng(p.pos);
        mk.setStyle({ fillColor: color, radius: p.state === 'moving' ? 8 : 6 });
        mk.setTooltipContent(tip);
      }
    }
    for (const [id, mk] of markers.current) {
      if (!seen.has(id)) {
        mk.remove();
        markers.current.delete(id);
      }
    }
  }, [snap, threshold, mapReady]);

  // clear vehicle markers when the source changes
  useEffect(() => {
    markers.current.forEach((mk) => mk.remove());
    markers.current.clear();
  }, [sourceId]);

  if (dataset.isLoading || plan.isLoading || graph.isLoading) return <LoadingState label="Loading map data…" />;
  if (dataset.isError || plan.isError || graph.isError)
    return <ErrorState error={dataset.error ?? plan.error ?? graph.error} onRetry={() => { dataset.refetch(); plan.refetch(); graph.refetch(); }} />;

  const loadingSource = (source.kind === 'sim' && simQ.isLoading) || (source.kind === 'run' && otherQ.isLoading);
  const total = timelines?.length ?? 0;

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
      <Card
        padded={false}
        title="Network map & schedule playback"
        subtitle="Vehicles move along the network following the selected schedule. Colour = current delay."
        actions={source.kind === 'sim' ? <SimulatedBadge /> : undefined}
      >
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-4 py-3">
          <Field label="Schedule to play" htmlFor="map-source" className="min-w-[260px] flex-1">
            <Select id="map-source" value={source.id} onChange={(e) => setSourceId(e.target.value)}>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          {!realCoords && (
            <Field label="Place network in" htmlFor="map-city">
              <Select
                id="map-city"
                value={CITY_PRESETS.find((c) => c.center[0] === city[0] && c.center[1] === city[1])?.id ?? 'custom'}
                onChange={(e) => {
                  const c = CITY_PRESETS.find((p) => p.id === e.target.value);
                  if (c) {
                    setCity(c.center);
                    localStorage.setItem(CITY_KEY, JSON.stringify(c.center));
                  }
                }}
              >
                {CITY_PRESETS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
                <option value="custom" disabled>
                  Custom (clicked)
                </option>
              </Select>
            </Field>
          )}
          {!realCoords && (
            <Button variant={placing ? 'primary' : 'secondary'} onClick={() => setPlacing((p) => !p)}>
              {placing ? 'Click on the map…' : 'Move network'}
            </Button>
          )}
        </div>
        <div className="relative">
          <div ref={setContainer} className={`h-[560px] w-full ${placing ? 'cursor-crosshair' : ''}`} data-testid="osm-map" />
          {loadingSource && (
            <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/60">
              <LoadingState label="Loading schedule…" />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-3">
          <Button onClick={() => (time >= t1 + 120 ? (setTime(t0), setPlaying(true)) : setPlaying((p) => !p))} disabled={!timelines}>
            {playing ? 'Pause' : time >= t1 + 120 ? 'Replay' : 'Play'}
          </Button>
          <Button variant="secondary" onClick={() => { setPlaying(false); setTime(t0); }} disabled={!timelines}>
            Reset
          </Button>
          <span className="w-20 text-center font-mono text-lg tabular-nums text-slate-900" aria-label="Simulation clock">
            {fmtHMS(time)}
          </span>
          <input
            type="range"
            aria-label="Playback time"
            className="min-w-[200px] flex-1"
            min={t0}
            max={t1 + 120}
            step={1}
            value={Math.min(time, t1 + 120)}
            onChange={(e) => { setPlaying(false); setTime(Number(e.target.value)); }}
            disabled={!timelines}
          />
          <label className="flex items-center gap-1 text-xs text-slate-600">
            Speed
            <Select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-24">
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  ×{s}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {!realCoords && (
          <p className="px-4 pb-3 text-xs text-slate-500">
            This dataset has no real coordinates: its layout (in metres) is projected around the chosen city, at true scale. Lines are drawn
            straight between stations/stops, not along real streets or tracks. Add <code>lat</code>/<code>lon</code> to the nodes of a dataset
            to place it exactly.
          </p>
        )}
      </Card>

      <div className="flex flex-col gap-4">
        <Card title="Live status" subtitle={source.kind === 'sim' ? 'Simulated replication 1' : 'Planned schedule'}>
          {!timelines ? (
            source.kind === 'sim' && simQ.data && !simQ.data.trace ? (
              <EmptyState title="No trace" description="This simulation has no event trace. Run a new simulation from the Simulation tab." />
            ) : (
              <LoadingState label="Preparing…" />
            )
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Stat label="On the network" value={`${snap?.active ?? 0} / ${total}`} />
              <Stat label="Finished" value={`${snap?.finished ?? 0}`} />
              <Stat label="Moving" value={`${snap?.moving ?? 0}`} />
              <Stat label="At stations / stops" value={`${snap?.dwelling ?? 0}`} />
              <Stat label="Mean current delay" value={fmtDelay(snap?.meanDelay ?? 0)} />
              <Stat label={`Late (> ${Math.round(threshold / 60)} min)`} value={`${snap?.late ?? 0}`} warn={(snap?.late ?? 0) > 0} />
            </dl>
          )}
        </Card>
        <Card title="Legend">
          <ul className="space-y-1.5 text-sm text-slate-700">
            <LegendDot color={DELAY_CLASS_COLOR.on_time} label="Vehicle on time (≤ 1 min)" />
            <LegendDot color={DELAY_CLASS_COLOR.minor} label={`Vehicle delayed (≤ ${Math.round(threshold / 60)} min)`} />
            <LegendDot color={DELAY_CLASS_COLOR.late} label={`Vehicle late (> ${Math.round(threshold / 60)} min)`} />
            <LegendDot color="#0072B2" label="Station / stop" small />
            <LegendDot color="#666666" label="Intersection" small />
            <li className="flex items-center gap-2">
              <span className="inline-block h-0 w-6 border-t-4 border-dashed border-slate-500" /> Single-track section
            </li>
            <li className="text-xs text-slate-500">Line colour = model-based safety risk (light → dark).</li>
          </ul>
        </Card>
        {snap && snap.positions.some((p) => p.delay_s > 60) && (
          <Card title="Most delayed now">
            <ul className="space-y-1 text-sm">
              {[...snap.positions]
                .sort((a, b) => b.delay_s - a.delay_s)
                .slice(0, 6)
                .map((p) => (
                  <li key={p.vehicle} className="flex justify-between gap-2">
                    <span className="font-medium text-slate-800">{p.vehicle}</span>
                    <span className="tabular-nums text-slate-600">{fmtDelay(p.delay_s)}</span>
                  </li>
                ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${warn ? 'text-[#D55E00]' : 'text-slate-900'}`}>{value}</dd>
    </div>
  );
}

function LegendDot({ color, label, small }: { color: string; label: string; small?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`inline-block rounded-full border border-slate-700 ${small ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'}`} style={{ backgroundColor: color }} />
      {label}
    </li>
  );
}
