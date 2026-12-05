"""Independent schedule validator (ADR-007).

Deliberately implemented with a different algorithm than the decoder: per-resource sorted
sweeps over the *output* schedule only. Returns typed violations and a constraint-instance
count used for the compliance percentage.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

from app.core.enums import ResourceKind
from app.core.instance import Instance
from app.core.schedule import Schedule, Violation

TOL = 1e-6


@dataclass
class ValidationReport:
    violations: list[Violation]
    checked: int

    @property
    def feasible(self) -> bool:
        return not self.violations

    @property
    def compliance_pct(self) -> float:
        if self.checked == 0:
            return 100.0
        return 100.0 * (1 - len(self.violations) / self.checked)


class ScheduleValidator:
    def __init__(self, instance: Instance, tol: float = TOL) -> None:
        self.inst = instance
        self.idx = instance.index
        self.tol = tol

    def validate(self, schedule: Schedule) -> list[Violation]:
        return self.report(schedule).violations

    def report(self, schedule: Schedule) -> ValidationReport:
        idx, tol = self.idx, self.tol
        viol: list[Violation] = []
        checked = 0
        by_v = schedule.by_vehicle()
        node_occ: dict[str, list[tuple[float, float, str]]] = defaultdict(list)
        link_occ: dict[str, list[tuple[float, float, int, str]]] = defaultdict(list)

        for vid in idx.vehicle_order:
            v = idx.vehicles[vid]
            ents = by_v.get(vid, [])
            if len(ents) != len(v.route):
                viol.append(Violation("HC-7", (vid,), None, 0.0, 0.0,
                                      f"{vid}: {len(ents)} schedule entries for {len(v.route)} stops"))
                checked += 1
                continue
            legs = idx.legs[vid]
            for k, e in enumerate(ents):
                s = v.route[k]
                checked += 1
                if e.resource_id not in idx.node_resources[s.node_id] or e.node_id != s.node_id:
                    viol.append(Violation("HC-7", (vid,), e.resource_id, e.arrival_s, 0.0,
                                          f"{vid} stop {k}: resource {e.resource_id} not at node {s.node_id}"))
                else:
                    node_occ[e.resource_id].append((e.arrival_s, e.departure_s, vid))
                checked += 1
                if e.departure_s < e.arrival_s + s.min_dwell_s - tol:
                    viol.append(Violation("HC-3", (vid,), e.resource_id, e.arrival_s,
                                          e.arrival_s + s.min_dwell_s - e.departure_s, f"{vid} stop {k}: dwell too short"))
                if k == 0:
                    checked += 1
                    lb = v.release_s
                    if s.planned_departure_s is not None:
                        lb = max(lb, s.planned_departure_s)
                    if e.departure_s < lb - tol:
                        viol.append(Violation("HC-1", (vid,), None, e.departure_s, lb - e.departure_s,
                                              f"{vid}: departs before release/planned time"))
                elif k < len(ents) - 1 and s.commercial and s.planned_departure_s is not None:
                    checked += 1
                    if e.departure_s < s.planned_departure_s - tol:
                        viol.append(Violation("HC-1", (vid,), None, e.departure_s,
                                              s.planned_departure_s - e.departure_s, f"{vid} stop {k}: early departure"))
                if k < len(ents) - 1:
                    leg = legs[k]
                    nxt = ents[k + 1]
                    checked += 1
                    if nxt.arrival_s < e.departure_s + leg.running_time_s - tol:
                        viol.append(Violation("HC-2", (vid,), leg.link_id, e.departure_s,
                                              e.departure_s + leg.running_time_s - nxt.arrival_s,
                                              f"{vid} leg {k}: running time too short"))
                    link_occ[leg.link_id].append((e.departure_s, nxt.arrival_s, leg.direction, vid))

        # node resources: exclusivity with separation
        for rid, occ in node_occ.items():
            r = idx.resources[rid]
            code = "HC-9" if r.kind == ResourceKind.CONFLICT_ZONE else "HC-6"
            occ.sort()
            for (s1, e1, v1), (s2, e2, v2) in zip(occ, occ[1:]):
                checked += 1
                if s2 < e1 + r.separation_s - tol:
                    viol.append(Violation(code, (v1, v2), rid, s2, e1 + r.separation_s - s2,
                                          f"{v1}/{v2} on {rid}: separation {s2 - e1:.1f}s < {r.separation_s:.1f}s"))

        # links
        for lid, occ in link_occ.items():
            l = idx.links[lid]
            for direction in (1, -1):
                same = sorted([o for o in occ if o[2] == direction])
                for (n1, x1, _, v1), (n2, x2, _, v2) in zip(same, same[1:]):
                    checked += 2
                    if n2 < n1 + l.headway_s - tol:
                        viol.append(Violation("HC-4", (v1, v2), lid, n2, n1 + l.headway_s - n2,
                                              f"{v1}/{v2} on {lid}: entry headway {n2 - n1:.1f}s"))
                    if x2 < x1 - tol:
                        viol.append(Violation("HC-10", (v1, v2), lid, x2, x1 - x2, f"{v2} overtakes {v1} on {lid}"))
                    elif x2 < x1 + l.headway_s - tol:
                        viol.append(Violation("HC-4", (v1, v2), lid, x2, x1 + l.headway_s - x2,
                                              f"{v1}/{v2} on {lid}: exit headway {x2 - x1:.1f}s"))
                # capacity sweep
                events = sorted([(n, 1, v) for n, x, _, v in same] + [(x, -1, v) for n, x, _, v in same],
                                key=lambda e: (e[0], e[1]))
                cnt = 0
                checked += 1
                for t, dlt, vv in events:
                    cnt += dlt
                    if cnt > l.capacity:
                        viol.append(Violation("HC-8", (vv,), lid, t, 0.0, f"{lid}: {cnt} vehicles > capacity {l.capacity}"))
                        break
            if l.single_track:
                fw = [o for o in occ if o[2] == 1]
                bw = [o for o in occ if o[2] == -1]
                for n1, x1, _, v1 in fw:
                    for n2, x2, _, v2 in bw:
                        checked += 1
                        if not (x1 + l.clearance_s <= n2 + tol or x2 + l.clearance_s <= n1 + tol):
                            viol.append(Violation("HC-5", (v1, v2), lid, max(n1, n2), 0.0,
                                                  f"{v1}/{v2}: opposing movements on single-track {lid}"))
        return ValidationReport(viol, checked)
