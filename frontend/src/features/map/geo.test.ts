import { describe, expect, it } from 'vitest';
import type { GraphNode, ScheduleEntry } from '../../api/types';
import { delayClass, positionAt, projectNodes, snapshot, timelinesFromSchedule, timelinesFromTrace, timeRange } from './geo';

const node = (id: string, x: number, y: number, extra: Partial<GraphNode> = {}): GraphNode => ({
  id, label: id, kind: 'station', x, y, security_risk: 0, resources: [], ...extra,
});
const entry = (vehicle: string, stop_seq: number, nodeId: string, a: number, d: number, delay = 0): ScheduleEntry => ({
  vehicle, vehicle_type: 'IC', stop_seq, node: nodeId, resource: `${nodeId}.P1`, link: null,
  arrival_s: a, departure_s: d, delay_s: delay, planned_arrival_s: a - delay, planned_departure_s: d - delay,
});

describe('projection', () => {
  it('projects metres around the anchor at true scale', () => {
    const c = projectNodes([node('A', 0, 0), node('B', 11132, 0)], [0, 0]);
    const a = c.get('A')!;
    const b = c.get('B')!;
    expect(b[1] - a[1]).toBeCloseTo(0.1, 3); // 11.132 km = 0.1° of longitude at the equator
    expect((a[1] + b[1]) / 2).toBeCloseTo(0, 6); // centred on the anchor
  });
  it('uses real coordinates when every node has them', () => {
    const c = projectNodes([node('A', 0, 0, { lat: 48.8, lon: 2.3 }), node('B', 5, 5, { lat: 48.9, lon: 2.4 })], [0, 0]);
    expect(c.get('B')).toEqual([48.9, 2.4]);
  });
});

describe('playback', () => {
  const coords = projectNodes([node('A', 0, 0), node('B', 1000, 0), node('C', 2000, 0)], [0, 0]);
  const tl = timelinesFromSchedule([entry('t1', 2, 'C', 300, 300, 200), entry('t1', 0, 'A', 0, 60), entry('t1', 1, 'B', 160, 200, 30)]);

  it('orders stops and computes the time range', () => {
    expect(tl[0].stops.map((s) => s.node)).toEqual(['A', 'B', 'C']);
    expect(timeRange(tl)).toEqual([0, 300]);
  });
  it('waits, moves (interpolated), dwells, arrives and disappears', () => {
    expect(positionAt(tl[0], -1, coords)).toBeNull();
    expect(positionAt(tl[0], 30, coords)!.state).toBe('waiting');
    const mid = positionAt(tl[0], 110, coords)!; // halfway between A (dep 60) and B (arr 160)
    expect(mid.state).toBe('moving');
    expect(mid.pos[1]).toBeCloseTo((coords.get('A')![1] + coords.get('B')![1]) / 2, 9);
    expect(mid.delay_s).toBe(30);
    expect(positionAt(tl[0], 180, coords)!.state).toBe('dwelling');
    expect(positionAt(tl[0], 350, coords)!.state).toBe('arrived');
    expect(positionAt(tl[0], 1000, coords)).toBeNull();
  });
  it('summarises a snapshot', () => {
    const s = snapshot(tl, 110, coords, 180);
    expect(s.active).toBe(1);
    expect(s.moving).toBe(1);
    expect(snapshot(tl, 1000, coords, 180).finished).toBe(1);
  });
  it('builds simulated timelines with delay against the plan', () => {
    const plan = [entry('t1', 0, 'A', 0, 60), entry('t1', 1, 'B', 160, 200)];
    const sim = timelinesFromTrace(
      [{ vehicle: 't1', stop: 1, node: 'B', arrival_s: 250, departure_s: 260 }, { vehicle: 't1', stop: 0, node: 'A', arrival_s: 0, departure_s: 60 }],
      plan,
    );
    expect(sim[0].stops.map((s) => s.delay_s)).toEqual([0, 90]);
  });
  it('classifies delays', () => {
    expect(delayClass(30, 180)).toBe('on_time');
    expect(delayClass(120, 180)).toBe('minor');
    expect(delayClass(400, 180)).toBe('late');
  });
});
