import type { Mode, ScheduleEntry } from '../../api/types';
import { fmtDelay, fmtHMS } from '../../lib/format';
import { TYPE_PALETTE } from '../../lib/palette';
import type { GanttBar, GanttLane } from './GanttChart';

export type LaneMode = 'resource' | 'vehicle';

export const DELAY_THRESHOLD_S: Record<Mode, number> = { railway: 180, urban: 120 };

export function typeColors(types: string[]): Record<string, string> {
  const uniq = [...new Set(types)].sort();
  return Object.fromEntries(uniq.map((t, i) => [t, TYPE_PALETTE[i % TYPE_PALETTE.length]]));
}

function naturalCmp(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true });
}

function tooltipFor(e: ScheduleEntry, threshold: number) {
  return (
    <div className="space-y-0.5">
      <div className="font-semibold text-slate-800">
        {e.vehicle} <span className="font-normal text-slate-500">({e.vehicle_type})</span>
      </div>
      <div>
        Node <span className="font-mono">{e.node}</span> · resource <span className="font-mono">{e.resource}</span>
      </div>
      <div className="tabular-nums">
        Arrival {fmtHMS(e.arrival_s)}
        {e.planned_arrival_s != null && <span className="text-slate-500"> (plan {fmtHMS(e.planned_arrival_s)})</span>}
      </div>
      <div className="tabular-nums">
        Departure {fmtHMS(e.departure_s)}
        {e.planned_departure_s != null && <span className="text-slate-500"> (plan {fmtHMS(e.planned_departure_s)})</span>}
      </div>
      <div className={e.delay_s > threshold ? 'font-semibold text-[#D55E00]' : 'text-slate-600'}>Delay {fmtDelay(e.delay_s)}</div>
    </div>
  );
}

export function buildGantt(entries: ScheduleEntry[], mode: Mode, laneMode: LaneMode) {
  const threshold = DELAY_THRESHOLD_S[mode];
  const colors = typeColors(entries.map((e) => e.vehicle_type));
  let lanes: GanttLane[];
  const bars: GanttBar[] = [];
  if (laneMode === 'resource') {
    const res = new Map<string, string>();
    for (const e of entries) res.set(e.resource, e.node);
    lanes = [...res.entries()]
      .sort((a, b) => naturalCmp(a[1], b[1]) || naturalCmp(a[0], b[0]))
      .map(([r, node]) => ({ id: r, label: r, group: node }));
    entries.forEach((e, i) =>
      bars.push({
        id: `${e.vehicle}-${e.stop_seq}-${i}`,
        lane: e.resource,
        start: e.arrival_s,
        end: e.departure_s,
        color: colors[e.vehicle_type],
        label: e.vehicle,
        delayed: e.delay_s > threshold,
        tooltip: tooltipFor(e, threshold),
      }),
    );
  } else {
    const byVehicle = new Map<string, ScheduleEntry[]>();
    for (const e of entries) {
      if (!byVehicle.has(e.vehicle)) byVehicle.set(e.vehicle, []);
      byVehicle.get(e.vehicle)!.push(e);
    }
    const vs = [...byVehicle.entries()].map(([v, es]) => [v, es.sort((a, b) => a.stop_seq - b.stop_seq)] as const);
    vs.sort((a, b) => naturalCmp(a[1][0].vehicle_type, b[1][0].vehicle_type) || a[1][0].arrival_s - b[1][0].arrival_s);
    lanes = vs.map(([v, es]) => ({ id: v, label: v, group: es[0].vehicle_type }));
    for (const [v, es] of vs) {
      es.forEach((e, i) => {
        bars.push({
          id: `${v}-${e.stop_seq}-${i}`,
          lane: v,
          start: e.arrival_s,
          end: e.departure_s,
          color: colors[e.vehicle_type],
          label: e.node,
          delayed: e.delay_s > threshold,
          tooltip: tooltipFor(e, threshold),
        });
        const next = es[i + 1];
        if (next) {
          bars.push({
            id: `${v}-${e.stop_seq}-run`,
            lane: v,
            start: e.departure_s,
            end: next.arrival_s,
            color: colors[e.vehicle_type],
            variant: 'run',
            delayed: next.delay_s > threshold,
          });
        }
      });
    }
  }
  const lo = Math.min(...entries.map((e) => e.arrival_s));
  const hi = Math.max(...entries.map((e) => e.departure_s));
  const pad = Math.max(60, (hi - lo) * 0.02);
  return { lanes, bars, timeRange: [Math.max(0, lo - pad), hi + pad] as [number, number], colors, threshold };
}

export interface VehicleDelayRow {
  vehicle: string;
  type: string;
  origin: string;
  destination: string;
  departure_s: number;
  planned_departure_s: number | null;
  arrival_s: number;
  planned_arrival_s: number | null;
  final_delay_s: number;
  max_delay_s: number;
  stops: number;
}

export function vehicleDelays(entries: ScheduleEntry[], finalByVehicle?: Record<string, number>): VehicleDelayRow[] {
  const byVehicle = new Map<string, ScheduleEntry[]>();
  for (const e of entries) {
    if (!byVehicle.has(e.vehicle)) byVehicle.set(e.vehicle, []);
    byVehicle.get(e.vehicle)!.push(e);
  }
  return [...byVehicle.entries()].map(([v, es]) => {
    es.sort((a, b) => a.stop_seq - b.stop_seq);
    const f = es[0];
    const l = es[es.length - 1];
    return {
      vehicle: v,
      type: f.vehicle_type,
      origin: f.node,
      destination: l.node,
      departure_s: f.departure_s,
      planned_departure_s: f.planned_departure_s ?? null,
      arrival_s: l.arrival_s,
      planned_arrival_s: l.planned_arrival_s ?? null,
      final_delay_s: finalByVehicle?.[v] ?? l.delay_s,
      max_delay_s: Math.max(...es.map((e) => e.delay_s)),
      stops: es.length,
    };
  });
}
