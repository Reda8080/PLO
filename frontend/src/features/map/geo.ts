/**
 * Geo helpers for the OpenStreetMap playback.
 *
 * Datasets store node coordinates in metres (x east, y north). When a node carries real
 * WGS84 `lat`/`lon` we use them as-is; otherwise the network is projected around an
 * anchor point (a city centre the user can change) with a local equirectangular
 * projection, which is accurate to well under 1 % over a few tens of kilometres.
 */
import type { GraphEdge, GraphNode, ScheduleEntry } from '../../api/types';

export type LatLon = [number, number];

export interface CityPreset {
  id: string;
  label: string;
  center: LatLon;
}

export const CITY_PRESETS: CityPreset[] = [
  { id: 'paris', label: 'Paris', center: [48.8566, 2.3522] },
  { id: 'london', label: 'London', center: [51.5074, -0.1278] },
  { id: 'berlin', label: 'Berlin', center: [52.52, 13.405] },
  { id: 'madrid', label: 'Madrid', center: [40.4168, -3.7038] },
  { id: 'algiers', label: 'Algiers', center: [36.7538, 3.0588] },
  { id: 'casablanca', label: 'Casablanca', center: [33.5731, -7.5898] },
  { id: 'tunis', label: 'Tunis', center: [36.8065, 10.1815] },
  { id: 'cairo', label: 'Cairo', center: [30.0444, 31.2357] },
  { id: 'newyork', label: 'New York', center: [40.7128, -74.006] },
];

const M_PER_DEG_LAT = 111_320;

export function hasRealCoordinates(nodes: GraphNode[]): boolean {
  return nodes.length > 0 && nodes.every((n) => n.lat != null && n.lon != null);
}

/** Node id → [lat, lon]. Uses real coordinates when every node has them, else projects x/y around `anchor`. */
export function projectNodes(nodes: GraphNode[], anchor: LatLon): Map<string, LatLon> {
  const out = new Map<string, LatLon>();
  if (hasRealCoordinates(nodes)) {
    nodes.forEach((n) => out.set(n.id, [n.lat as number, n.lon as number]));
    return out;
  }
  if (!nodes.length) return out;
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const mPerDegLon = M_PER_DEG_LAT * Math.cos((anchor[0] * Math.PI) / 180);
  nodes.forEach((n) => out.set(n.id, [anchor[0] + (n.y - cy) / M_PER_DEG_LAT, anchor[1] + (n.x - cx) / mPerDegLon]));
  return out;
}

export function lerp(a: LatLon, b: LatLon, f: number): LatLon {
  const t = Math.min(1, Math.max(0, f));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** One stop of a vehicle timeline (planned schedule or simulated trace). */
export interface TimelineStop {
  node: string;
  arrival_s: number;
  departure_s: number;
  /** Delay against the published plan at this stop (s), if known. */
  delay_s: number;
}

export interface Timeline {
  vehicle: string;
  vehicleType: string;
  stops: TimelineStop[];
}

export type VehicleState = 'waiting' | 'dwelling' | 'moving' | 'arrived';

export interface VehiclePosition {
  vehicle: string;
  vehicleType: string;
  pos: LatLon;
  state: VehicleState;
  /** Current delay (s): delay of the stop being served, or of the next stop while moving. */
  delay_s: number;
  /** Node id (when dwelling) or "A→B" (when moving). */
  where: string;
}

/** Build per-vehicle timelines from schedule entries (sorted by stop). */
export function timelinesFromSchedule(entries: ScheduleEntry[]): Timeline[] {
  const by = new Map<string, Timeline>();
  for (const e of [...entries].sort((a, b) => a.stop_seq - b.stop_seq)) {
    let t = by.get(e.vehicle);
    if (!t) {
      t = { vehicle: e.vehicle, vehicleType: e.vehicle_type, stops: [] };
      by.set(e.vehicle, t);
    }
    t.stops.push({ node: e.node, arrival_s: e.arrival_s, departure_s: e.departure_s, delay_s: e.delay_s });
  }
  return [...by.values()];
}

export interface TraceEntry {
  vehicle: string;
  stop: number;
  node: string;
  arrival_s: number;
  departure_s: number;
}

/**
 * Build timelines from a simulation trace (replication 1). Delays are measured against the
 * planned arrival of the same stop in `plan` (the optimized schedule that was simulated).
 */
export function timelinesFromTrace(trace: TraceEntry[], plan: ScheduleEntry[]): Timeline[] {
  const planned = new Map<string, ScheduleEntry>();
  plan.forEach((e) => planned.set(`${e.vehicle}|${e.stop_seq}`, e));
  const by = new Map<string, Timeline>();
  for (const e of [...trace].sort((a, b) => a.stop - b.stop)) {
    const p = planned.get(`${e.vehicle}|${e.stop}`);
    let t = by.get(e.vehicle);
    if (!t) {
      t = { vehicle: e.vehicle, vehicleType: p?.vehicle_type ?? '', stops: [] };
      by.set(e.vehicle, t);
    }
    const ref = p?.planned_arrival_s ?? p?.planned_departure_s ?? null;
    const own = p?.planned_arrival_s != null ? e.arrival_s : e.departure_s;
    t.stops.push({
      node: e.node,
      arrival_s: e.arrival_s,
      departure_s: e.departure_s,
      delay_s: ref == null ? 0 : Math.max(0, own - ref),
    });
  }
  return [...by.values()];
}

export function timeRange(timelines: Timeline[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const t of timelines) {
    if (!t.stops.length) continue;
    lo = Math.min(lo, t.stops[0].arrival_s);
    hi = Math.max(hi, t.stops[t.stops.length - 1].departure_s);
  }
  return Number.isFinite(lo) ? [lo, hi] : [0, 0];
}

/** Where is the vehicle at time t? Returns null before it appears. */
export function positionAt(tl: Timeline, t: number, coords: Map<string, LatLon>, linger_s = 120): VehiclePosition | null {
  const s = tl.stops;
  if (!s.length || t < s[0].arrival_s) return null;
  const base = { vehicle: tl.vehicle, vehicleType: tl.vehicleType };
  for (let k = 0; k < s.length; k++) {
    const st = s[k];
    const here = coords.get(st.node);
    if (!here) return null;
    if (t <= st.departure_s) {
      const state: VehicleState = k === 0 && t < st.departure_s ? 'waiting' : k === s.length - 1 ? 'arrived' : 'dwelling';
      return { ...base, pos: here, state, delay_s: st.delay_s, where: st.node };
    }
    const next = s[k + 1];
    if (!next) {
      // after the terminus: keep it visible for a short while, then remove
      return t <= st.departure_s + linger_s ? { ...base, pos: here, state: 'arrived', delay_s: st.delay_s, where: st.node } : null;
    }
    if (t < next.arrival_s) {
      const to = coords.get(next.node);
      if (!to) return null;
      const f = (t - st.departure_s) / Math.max(1e-9, next.arrival_s - st.departure_s);
      return { ...base, pos: lerp(here, to, f), state: 'moving', delay_s: next.delay_s, where: `${st.node}→${next.node}` };
    }
  }
  return null;
}

/** Delay class used for colouring vehicles. */
export function delayClass(delay_s: number, threshold_s: number): 'on_time' | 'minor' | 'late' {
  if (delay_s <= 60) return 'on_time';
  if (delay_s <= threshold_s) return 'minor';
  return 'late';
}

export const DELAY_CLASS_COLOR: Record<'on_time' | 'minor' | 'late', string> = {
  on_time: '#009E73', // bluish green
  minor: '#E69F00', // orange
  late: '#D55E00', // vermillion
};

export interface Snapshot {
  positions: VehiclePosition[];
  active: number;
  moving: number;
  dwelling: number;
  meanDelay: number;
  late: number;
  finished: number;
}

export function snapshot(timelines: Timeline[], t: number, coords: Map<string, LatLon>, threshold_s: number): Snapshot {
  const positions: VehiclePosition[] = [];
  let moving = 0;
  let dwelling = 0;
  let sum = 0;
  let late = 0;
  let finished = 0;
  for (const tl of timelines) {
    const last = tl.stops[tl.stops.length - 1];
    if (last && t > last.departure_s) finished += 1;
    const p = positionAt(tl, t, coords);
    if (!p) continue;
    positions.push(p);
    if (p.state === 'moving') moving += 1;
    else if (p.state === 'dwelling' || p.state === 'waiting') dwelling += 1;
    sum += p.delay_s;
    if (p.delay_s > threshold_s) late += 1;
  }
  return {
    positions,
    active: positions.length,
    moving,
    dwelling,
    meanDelay: positions.length ? sum / positions.length : 0,
    late,
    finished,
  };
}

/** Edge polylines as lat/lon pairs. */
export function edgeLines(edges: GraphEdge[], coords: Map<string, LatLon>): { edge: GraphEdge; line: [LatLon, LatLon] }[] {
  const out: { edge: GraphEdge; line: [LatLon, LatLon] }[] = [];
  for (const e of edges) {
    const a = coords.get(e.source);
    const b = coords.get(e.target);
    if (a && b) out.push({ edge: e, line: [a, b] });
  }
  return out;
}
