"""Railway specialisation: block sections (links with headway / single-track clearance), platforms."""

from __future__ import annotations

from app.core.enums import Mode
from app.core.instance import Instance
from app.core.schedule import Schedule
from app.scheduling.metrics import compute_metrics


class RailwayAdapter:
    mode = Mode.RAILWAY

    def __init__(self, instance: Instance) -> None:
        if instance.mode != Mode.RAILWAY:
            raise ValueError("RailwayAdapter requires a railway instance")
        self.inst = instance

    def describe_rules(self) -> dict:
        idx = self.inst.index
        return {
            "single_track_links": [l.id for l in idx.links.values() if l.single_track],
            "platforms": {n: len(r) for n, r in idx.node_resources.items()},
            "headway_s": {l.id: l.headway_s for l in idx.links.values()},
        }

    def kpis(self, schedule: Schedule) -> dict:
        m = compute_metrics(schedule, self.inst)
        idx = self.inst.index
        single = [l.id for l in idx.links.values() if l.single_track]
        busy = 0.0
        for vid, ents in schedule.by_vehicle().items():
            for k in range(len(ents) - 1):
                if ents[k].link_id in single:
                    busy += ents[k + 1].arrival_s - ents[k].departure_s
        m["single_track_occupied_s"] = round(busy, 1)
        primary = sum(max(0.0, e.delay_s) for e in schedule.entries if e.stop_index == 0)
        terminal = sum(ents[-1].delay_s for ents in schedule.by_vehicle().values())
        m["delay_propagation_s"] = round(max(0.0, terminal - primary), 1)
        return m


def time_distance_series(schedule: Schedule, instance: Instance) -> dict:
    """Train graph data: node positions along the main line (x coordinate) and per-train polylines."""
    idx = instance.index
    pos = {n.id: n.x for n in instance.network.nodes}
    series = []
    for vid, ents in schedule.by_vehicle().items():
        pts = []
        for e in ents:
            pts.append({"t": e.arrival_s, "d": pos[e.node_id]})
            if e.departure_s > e.arrival_s:
                pts.append({"t": e.departure_s, "d": pos[e.node_id]})
        series.append({"vehicle": vid, "type": idx.vehicles[vid].type_id, "points": pts,
                       "delayed": ents[-1].delay_s > instance.rules.punctuality_threshold_s})
    stations = sorted(({"node": n.id, "name": n.name, "d": n.x} for n in instance.network.nodes), key=lambda s: s["d"])
    return {"stations": stations, "series": series}
