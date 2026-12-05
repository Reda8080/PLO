"""Serial schedule-generation decoder (feasible by construction, ADR-005/007).

Vehicles are scheduled one at a time in priority order. Each vehicle reserves its whole route
before the next one is processed, so no deadlock can occur; each step takes the earliest time
satisfying temporal constraints (HC-1..3) and all separation rules (HC-4..10) against the
reservations already made. If a vehicle cannot keep occupying its current platform while
waiting, the decoder backtracks and makes it arrive later.
"""

from __future__ import annotations

import math

import numpy as np

from app.core.instance import Instance
from app.core.schedule import Schedule, ScheduleEntry
from app.scheduling.resources import EPS, ResourceTimetable

_MAX_STEPS = 200_000


class DecodingError(RuntimeError):
    pass


class SerialScheduleDecoder:
    def __init__(self, instance: Instance) -> None:
        self.inst = instance
        self.idx = instance.index

    def slots(self) -> list[list[int]]:
        idx = self.idx
        return [[len(idx.node_resources[s.node_id]) for s in idx.vehicles[v].route] for v in idx.vehicle_order]

    def decode(self, permutation: list[int], buffers_s: np.ndarray | None = None,
               platform_prefs: list[list[int]] | None = None) -> Schedule:
        idx = self.idx
        tt = ResourceTimetable(idx)
        entries: list[ScheduleEntry] = []
        order = [idx.vehicle_order[i] for i in permutation]
        for vi in permutation:
            vid = idx.vehicle_order[vi]
            buf = float(buffers_s[vi]) if buffers_s is not None else 0.0
            prefs = platform_prefs[vi] if platform_prefs is not None else None
            entries.extend(self._schedule_vehicle(vid, buf, prefs, tt))
        return Schedule(self.inst.id, entries, order)

    # ------------------------------------------------------------------
    def _candidates(self, node_id: str, pref: int | None) -> list[str]:
        lst = self.idx.node_resources[node_id]
        if pref is None or pref >= len(lst):
            return list(lst)
        return [lst[pref]] + [r for k, r in enumerate(lst) if k != pref]

    def _schedule_vehicle(self, vid: str, buffer_s: float, prefs: list[int] | None,
                          tt: ResourceTimetable) -> list[ScheduleEntry]:
        idx = self.idx
        v = idx.vehicles[vid]
        route = v.route
        legs = idx.legs[vid]
        m = len(route) - 1
        pref = (lambda i: prefs[i]) if prefs is not None else (lambda i: None)

        o0 = route[0]
        origin_lb = max(v.release_s, o0.planned_departure_s if o0.planned_departure_s is not None else v.release_s)
        origin_lb += buffer_s
        dep_lb = [-math.inf] * (m + 1)
        a = [0.0] * (m + 1)
        d = [0.0] * (m + 1)
        res: list[str | None] = [None] * (m + 1)

        def required_stay(i: int, arrival: float) -> float:
            s = route[i]
            end = arrival + s.min_dwell_s
            if i < m and s.commercial and s.planned_departure_s is not None:
                end = max(end, s.planned_departure_s)
            return end - arrival

        i = 0
        steps = 0
        while i < m:
            steps += 1
            if steps > _MAX_STEPS:
                raise DecodingError(f"vehicle {vid}: decoder did not converge")
            stop = route[i]
            leg = legs[i]
            link_tt = tt.links[leg.link_id]
            tau = leg.running_time_s
            if i == 0:
                lb = origin_lb
            else:
                lb = a[i] + stop.min_dwell_s
                if stop.commercial and stop.planned_departure_s is not None:
                    lb = max(lb, stop.planned_departure_s)
            t = max(lb, dep_lb[i])
            backtrack_to: float | None = None
            while True:
                steps += 1
                if steps > _MAX_STEPS:
                    raise DecodingError(f"vehicle {vid}: decoder did not converge")
                t = link_tt.earliest_entry(t, tau, leg.direction)
                arr = t + tau
                nxt_node = route[i + 1].node_id
                dur = required_stay(i + 1, arr)
                q = next((r for r in self._candidates(nxt_node, pref(i + 1)) if tt.nodes[r].is_free(arr, arr + dur)), None)
                if q is None:
                    nxt_free = min(tt.nodes[r].earliest_window(arr, dur) for r in idx.node_resources[nxt_node])
                    t = max(nxt_free - tau, t + EPS)
                    continue
                if i == 0:
                    start = t - stop.min_dwell_s
                    p = next((r for r in self._candidates(stop.node_id, pref(0)) if tt.nodes[r].is_free(start, t)), None)
                    if p is None:
                        w = min(tt.nodes[r].earliest_window(start, stop.min_dwell_s) for r in idx.node_resources[stop.node_id])
                        t = max(w + stop.min_dwell_s, t + EPS)
                        continue
                    res[0] = p
                    a[0] = start
                    break
                cur = res[i]
                assert cur is not None
                if tt.nodes[cur].is_free(a[i], t):
                    break
                alt = next((r for r in self._candidates(stop.node_id, pref(i)) if tt.nodes[r].is_free(a[i], t)), None)
                if alt is not None:
                    res[i] = alt
                    break
                # cannot wait here until t: arrive later at stop i
                ends = []
                for r in idx.node_resources[stop.node_id]:
                    blk = tt.nodes[r].blocking(a[i], t)
                    if blk is not None:
                        ends.append(blk.end + tt.nodes[r].sep)
                backtrack_to = max(min(ends), a[i] + EPS)
                break
            if backtrack_to is not None:
                prev_tau = legs[i - 1].running_time_s
                dep_lb[i - 1] = max(dep_lb[i - 1], backtrack_to - prev_tau, d[i - 1] + EPS)
                i -= 1
                continue
            d[i] = t
            a[i + 1] = t + tau
            res[i + 1] = q
            i += 1
        d[m] = a[m] + route[m].min_dwell_s

        entries: list[ScheduleEntry] = []
        for k in range(m + 1):
            rid = res[k]
            assert rid is not None
            tt.nodes[rid].reserve(a[k], d[k], vid)
            if k < m:
                tt.links[legs[k].link_id].reserve(d[k], a[k + 1], legs[k].direction, vid)
            s = route[k]
            if k == 0:
                delay = max(0.0, d[0] - s.planned_departure_s) if s.planned_departure_s is not None else 0.0
            else:
                delay = max(0.0, a[k] - s.planned_arrival_s) if s.planned_arrival_s is not None else 0.0
            entries.append(ScheduleEntry(vid, k, s.node_id, rid, a[k], d[k],
                                         legs[k].link_id if k < m else None, delay))
        return entries


def fcfs_permutation(instance: Instance, order_by: str = "planned_departure") -> list[int]:
    idx = instance.index
    def key(i: int):
        v = idx.vehicles[idx.vehicle_order[i]]
        pd = v.route[0].planned_departure_s
        if order_by == "release":
            return (v.release_s, i)
        return (max(v.release_s, pd if pd is not None else v.release_s), i)
    return sorted(range(len(idx.vehicle_order)), key=key)
