"""Urban specialisation: road links with capacity, stop bays, intersection conflict zones."""

from __future__ import annotations

from collections import defaultdict

import numpy as np

from app.core.enums import Mode, NodeKind
from app.core.instance import Instance
from app.core.schedule import Schedule
from app.scheduling.metrics import compute_metrics


def _line_of(vehicle_id: str) -> str:
    return vehicle_id.rstrip("0123456789")


def headway_series(schedule: Schedule, instance: Instance) -> dict[str, dict[str, list[float]]]:
    """Departure headways per line-direction and stop."""
    idx = instance.index
    deps: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    for e in schedule.entries:
        if idx.nodes[e.node_id].kind == NodeKind.STOP:
            deps[_line_of(e.vehicle_id)][e.node_id].append(e.departure_s)
    out: dict[str, dict[str, list[float]]] = {}
    for line, stops in deps.items():
        out[line] = {}
        for s, times in stops.items():
            times.sort()
            out[line][s] = [round(b - a, 1) for a, b in zip(times, times[1:])]
    return out


class UrbanAdapter:
    mode = Mode.URBAN

    def __init__(self, instance: Instance) -> None:
        if instance.mode != Mode.URBAN:
            raise ValueError("UrbanAdapter requires an urban instance")
        self.inst = instance

    def describe_rules(self) -> dict:
        idx = self.inst.index
        return {
            "conflict_zones": [r.id for r in idx.resources.values() if str(r.kind) == "conflict_zone"],
            "bays": {n: len(r) for n, r in idx.node_resources.items() if idx.nodes[n].kind == NodeKind.STOP},
            "link_capacity": {l.id: l.capacity for l in idx.links.values()},
        }

    def kpis(self, schedule: Schedule) -> dict:
        m = compute_metrics(schedule, self.inst)
        hs = headway_series(schedule, self.inst)
        cvs, bunching = [], 0
        for stops in hs.values():
            all_h = [h for lst in stops.values() for h in lst]
            if len(all_h) >= 2 and np.mean(all_h) > 0:
                cvs.append(float(np.std(all_h) / np.mean(all_h)))
                mean = float(np.mean(all_h))
                bunching += sum(h < 0.3 * mean for h in all_h)
        m["headway_cv"] = round(float(np.mean(cvs)), 4) if cvs else 0.0
        m["bunching_events"] = int(bunching)
        return m
