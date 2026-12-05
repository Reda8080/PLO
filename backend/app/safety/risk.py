"""Model-based safety (f2) and security (f3) risk indicators (ADR-008).

These are *model-based* indicators, not certified safety assessments.
"""

from __future__ import annotations

from collections import defaultdict

from app.core.instance import Instance
from app.core.schedule import Schedule


def _margin_term(gap: float, sep: float, beta: float) -> float:
    if sep <= 0:
        return 0.0
    return max(0.0, 1.0 - (gap - sep) / (beta * sep))


class SafetyRiskModel:
    """f2 = sum_r kappaS_r * headway-margin deficit + gamma * crowding (vehicle-seconds over threshold)."""

    def __init__(self, instance: Instance) -> None:
        self.inst = instance
        self.idx = instance.index

    def evaluate(self, schedule: Schedule) -> dict[str, float]:
        idx, rules = self.idx, self.inst.rules
        beta = rules.headway_buffer_ratio
        margin = 0.0
        near_min = 0
        min_margin = float("inf")
        node_occ: dict[str, list[tuple[float, float]]] = defaultdict(list)
        node_vis: dict[str, list[tuple[float, float]]] = defaultdict(list)
        link_occ: dict[tuple[str, int], list[tuple[float, float]]] = defaultdict(list)
        by_v = schedule.by_vehicle()
        for vid, ents in by_v.items():
            legs = idx.legs[vid]
            for k, e in enumerate(ents):
                node_occ[e.resource_id].append((e.arrival_s, e.departure_s))
                node_vis[e.node_id].append((e.arrival_s, e.departure_s))
                if k < len(ents) - 1:
                    link_occ[(legs[k].link_id, legs[k].direction)].append((e.departure_s, ents[k + 1].arrival_s))
        for rid, occ in node_occ.items():
            r = idx.resources[rid]
            occ.sort()
            for (s1, e1), (s2, _e2) in zip(occ, occ[1:]):
                term = _margin_term(s2 - e1, r.separation_s, beta)
                margin += r.safety_risk * term
                if r.separation_s > 0:
                    min_margin = min(min_margin, s2 - e1 - r.separation_s)
                    near_min += term > 0
        for (lid, _d), occ in link_occ.items():
            l = idx.links[lid]
            occ.sort()
            for (n1, x1), (n2, x2) in zip(occ, occ[1:]):
                gap = min(n2 - n1, x2 - x1)
                term = _margin_term(gap, l.headway_s, beta)
                margin += l.safety_risk * term
                if l.headway_s > 0:
                    min_margin = min(min_margin, gap - l.headway_s)
                    near_min += term > 0
        crowd = 0.0
        peak = 0
        for nid, vis in node_vis.items():
            n = idx.nodes[nid]
            ev = sorted([(a, 1) for a, _ in vis] + [(d, -1) for _, d in vis], key=lambda x: (x[0], x[1]))
            cnt, last = 0, None
            thr = n.crowd_threshold
            for t, dl in ev:
                if thr is not None and last is not None and cnt > thr:
                    crowd += (cnt - thr) * (t - last)
                cnt += dl
                peak = max(peak, cnt)
                last = t
        f2 = margin + rules.crowding_weight * crowd
        return {
            "f_safety": f2,
            "headway_margin_deficit": margin,
            "crowding_vehicle_s": crowd,
            "near_minimum_separations": float(near_min),
            "min_headway_margin_s": 0.0 if min_margin == float("inf") else min_margin,
            "crowding_peak_vehicles": float(peak),
        }


class SecurityRiskModel:
    """f3 = sum passenger-hours spent at/through risky places, weighted by time-of-day factor."""

    def __init__(self, instance: Instance) -> None:
        self.inst = instance
        self.idx = instance.index

    def evaluate(self, schedule: Schedule) -> dict[str, float]:
        idx, inst = self.idx, self.inst
        total = 0.0
        by_node: dict[str, float] = defaultdict(float)
        for vid, ents in schedule.by_vehicle().items():
            occ = idx.vehicles[vid].occupancy
            if occ <= 0:
                continue
            legs = idx.legs[vid]
            for k, e in enumerate(ents):
                n = idx.nodes[e.node_id]
                r = idx.resources[e.resource_id]
                risk = max(n.security_risk, r.security_risk)
                x = occ * risk * (e.departure_s - e.arrival_s) * inst.tod_factor(e.arrival_s) / 3600.0
                total += x
                by_node[e.node_id] += x
                if k < len(ents) - 1:
                    l = idx.links[legs[k].link_id]
                    total += occ * l.security_risk * (ents[k + 1].arrival_s - e.departure_s) * inst.tod_factor(e.departure_s) / 3600.0
        top = sorted(by_node.items(), key=lambda kv: -kv[1])[:5]
        return {"f_security": total, "security_top_nodes": {k: round(v, 4) for k, v in top}}  # type: ignore[dict-item]
