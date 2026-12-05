"""Exact MILP (PuLP/CBC) for tiny instances — validates the model and measures the DHHO gap.

Single objective: f1 (weighted delay + waiting weight * waiting), no voluntary buffers.
Big-M disjunctions for HC-4/5/6/10; running time fixed (= decoder semantics).
"""

from __future__ import annotations

import itertools

from app.core.instance import Instance
from app.core.schedule import Schedule, ScheduleEntry


def solve_milp(instance: Instance, time_limit_s: float = 60.0, waiting_weight: float = 0.2) -> tuple[Schedule, float] | None:
    try:
        import pulp
    except ImportError:  # pragma: no cover
        return None
    idx = instance.index
    vids = idx.vehicle_order
    if len(vids) > 10:
        raise ValueError("MILP is limited to tiny instances (<= 10 vehicles)")
    M = instance.horizon_s * 4
    prob = pulp.LpProblem("hawkflow", pulp.LpMinimize)

    def var(name: str, low: float | None = None, cat: str = "Continuous"):
        name = name.replace(".", "_").replace("-", "_")
        if hasattr(prob, "add_variable"):  # PuLP >= 4
            return prob.add_variable(name, lowBound=low, cat=cat)
        return pulp.LpVariable(name, lowBound=low, cat=cat)  # pragma: no cover
    a, d, delay, wait, y = {}, {}, {}, {}, {}
    obj = []
    for v in vids:
        veh = idx.vehicles[v]
        w = idx.vtypes[veh.type_id].priority_weight
        m = len(veh.route) - 1
        for i, s in enumerate(veh.route):
            a[v, i] = var(f"a_{v}_{i}", 0)
            d[v, i] = var(f"d_{v}_{i}", 0)
            prob += d[v, i] >= a[v, i] + s.min_dwell_s
            if i == 0:
                lb = max(veh.release_s, s.planned_departure_s or 0.0)
                prob += d[v, 0] >= lb
                prob += a[v, 0] == d[v, 0] - s.min_dwell_s
                if s.planned_departure_s is not None:
                    delay[v, 0] = var(f"dl_{v}_0", 0)
                    prob += delay[v, 0] >= d[v, 0] - s.planned_departure_s
                    obj.append(w * delay[v, 0])
            else:
                if i < m and s.commercial and s.planned_departure_s is not None:
                    prob += d[v, i] >= s.planned_departure_s
                if i == m:
                    prob += d[v, i] == a[v, i] + s.min_dwell_s
                if s.planned_arrival_s is not None:
                    delay[v, i] = var(f"dl_{v}_{i}", 0)
                    prob += delay[v, i] >= a[v, i] - s.planned_arrival_s
                    obj.append(w * delay[v, i])
                if i < m:
                    need = s.min_dwell_s
                    wait[v, i] = var(f"w_{v}_{i}", 0)
                    if s.commercial and s.planned_departure_s is not None:
                        # wait = d - max(a + dwell, planned departure)  (binary z picks the max)
                        hold = var(f"h_{v}_{i}", 0)
                        z = var(f"z_{v}_{i}", cat="Binary")
                        prob += hold <= a[v, i] + need + M * z
                        prob += hold <= s.planned_departure_s + M * (1 - z)
                        prob += wait[v, i] >= d[v, i] - hold
                    else:
                        prob += wait[v, i] >= d[v, i] - a[v, i] - need
                    obj.append(waiting_weight * wait[v, i])
            res = idx.node_resources[s.node_id]
            for r in res:
                y[v, i, r] = var(f"y_{v}_{i}_{r}", cat="Binary")
            prob += pulp.lpSum(y[v, i, r] for r in res) == 1
        for leg in idx.legs[v]:
            prob += a[v, leg.stop_index + 1] == d[v, leg.stop_index] + leg.running_time_s
    prob += pulp.lpSum(obj)
    # pairwise disjunctions
    for v1, v2 in itertools.combinations(vids, 2):
        for i1, s1 in enumerate(idx.vehicles[v1].route):
            for i2, s2 in enumerate(idx.vehicles[v2].route):
                if s1.node_id != s2.node_id:
                    continue
                for r in idx.node_resources[s1.node_id]:
                    sep = idx.resources[r].separation_s
                    x = var(f"x_{v1}_{i1}_{v2}_{i2}_{r}", cat="Binary")
                    both = 2 - y[v1, i1, r] - y[v2, i2, r]
                    prob += a[v2, i2] >= d[v1, i1] + sep - M * (1 - x) - M * both
                    prob += a[v1, i1] >= d[v2, i2] + sep - M * x - M * both
        for l1 in idx.legs[v1]:
            for l2 in idx.legs[v2]:
                if l1.link_id != l2.link_id:
                    continue
                link = idx.links[l1.link_id]
                e1, x1 = d[v1, l1.stop_index], a[v1, l1.stop_index + 1]
                e2, x2 = d[v2, l2.stop_index], a[v2, l2.stop_index + 1]
                o = var(f"o_{v1}_{l1.stop_index}_{v2}_{l2.stop_index}", cat="Binary")
                if l1.direction == l2.direction:
                    h = link.headway_s
                    prob += e2 >= e1 + h - M * (1 - o)
                    prob += x2 >= x1 + h - M * (1 - o)
                    prob += e1 >= e2 + h - M * o
                    prob += x1 >= x2 + h - M * o
                elif link.single_track:
                    c = link.clearance_s
                    prob += e2 >= x1 + c - M * (1 - o)
                    prob += e1 >= x2 + c - M * o
    status = prob.solve(pulp.PULP_CBC_CMD(msg=False, timeLimit=time_limit_s))
    if pulp.LpStatus[status] not in ("Optimal",) and pulp.value(prob.objective) is None:
        return None
    entries = []
    for v in vids:
        veh = idx.vehicles[v]
        m = len(veh.route) - 1
        for i, s in enumerate(veh.route):
            r = next(r for r in idx.node_resources[s.node_id] if (pulp.value(y[v, i, r]) or 0) > 0.5)
            av, dv = float(pulp.value(a[v, i])), float(pulp.value(d[v, i]))
            if i == 0:
                dl = max(0.0, dv - s.planned_departure_s) if s.planned_departure_s is not None else 0.0
            else:
                dl = max(0.0, av - s.planned_arrival_s) if s.planned_arrival_s is not None else 0.0
            entries.append(ScheduleEntry(v, i, s.node_id, r, av, dv, idx.legs[v][i].link_id if i < m else None, dl))
    return Schedule(instance.id, entries, list(vids)), float(pulp.value(prob.objective))
