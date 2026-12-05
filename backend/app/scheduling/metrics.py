"""Schedule KPIs shared by railway and urban modes."""

from __future__ import annotations

from collections import defaultdict

from app.core.instance import Instance
from app.core.schedule import Schedule
from app.safety.risk import SafetyRiskModel, SecurityRiskModel
from app.safety.validator import ScheduleValidator


def resource_utilization(schedule: Schedule, instance: Instance) -> dict[str, float]:
    """Occupied share of the active time window, aggregated per resource class."""
    idx = instance.index
    if not schedule.entries:
        return {}
    t0 = min(e.departure_s if e.stop_index == 0 else e.arrival_s for e in schedule.entries)
    t1 = max(e.departure_s for e in schedule.entries)
    span = max(t1 - t0, 1.0)
    busy: dict[str, float] = defaultdict(float)
    for e in schedule.entries:
        busy[e.resource_id] += e.departure_s - e.arrival_s
    by_v = schedule.by_vehicle()
    link_busy: dict[str, float] = defaultdict(float)
    for vid, ents in by_v.items():
        for k in range(len(ents) - 1):
            link_busy[ents[k].link_id or ""] += ents[k + 1].arrival_s - ents[k].departure_s
    groups: dict[str, list[float]] = defaultdict(list)
    for rid, r in idx.resources.items():
        groups[str(r.kind)].append(min(1.0, busy.get(rid, 0.0) / span))
    for lid, l in idx.links.items():
        cap = 1 if l.single_track else (2 if l.capacity > 1 else 1)
        groups["link"].append(min(1.0, link_busy.get(lid, 0.0) / (span * cap)))
    out: dict[str, float] = {}
    for g, vals in groups.items():
        out[f"{g}_mean"] = round(sum(vals) / len(vals), 4)
        out[f"{g}_max"] = round(max(vals), 4)
    return out


def compute_metrics(schedule: Schedule, instance: Instance) -> dict:
    idx = instance.index
    thr = instance.rules.punctuality_threshold_s
    by_v = schedule.by_vehicle()
    delays_final = []
    weighted = 0.0
    total_wait = 0.0
    n_events = n_punctual = 0
    per_vehicle = {}
    for vid, ents in by_v.items():
        v = idx.vehicles[vid]
        w = idx.vtypes[v.type_id].priority_weight
        for k, e in enumerate(ents):
            weighted += w * e.delay_s
            s = v.route[k]
            if k > 0 and s.planned_arrival_s is not None:
                n_events += 1
                n_punctual += e.delay_s <= thr
            if 0 < k < len(ents) - 1:
                need = s.min_dwell_s
                if s.commercial and s.planned_departure_s is not None:
                    need = max(need, s.planned_departure_s - e.arrival_s)
                total_wait += max(0.0, e.departure_s - e.arrival_s - need)
        delays_final.append(ents[-1].delay_s)
        per_vehicle[vid] = ents[-1].delay_s
    rep = ScheduleValidator(instance).report(schedule)
    safety = SafetyRiskModel(instance).evaluate(schedule)
    security = SecurityRiskModel(instance).evaluate(schedule)
    n = max(len(delays_final), 1)
    return {
        "total_weighted_delay_s": round(weighted, 3),
        "avg_delay_s": round(sum(delays_final) / n, 3),
        "max_delay_s": round(max(delays_final, default=0.0), 3),
        "n_delayed": int(sum(d > thr for d in delays_final)),
        "punctuality_pct": round(100.0 * n_punctual / n_events, 2) if n_events else 100.0,
        "total_waiting_s": round(total_wait, 3),
        "resource_utilization": resource_utilization(schedule, instance),
        "safety_compliance_pct": round(rep.compliance_pct, 4),
        "n_violations": len(rep.violations),
        "constraints_checked": rep.checked,
        "min_headway_margin_s": round(safety["min_headway_margin_s"], 3),
        "near_minimum_separations": int(safety["near_minimum_separations"]),
        "crowding_peak_vehicles": int(safety["crowding_peak_vehicles"]),
        "security_top_nodes": security["security_top_nodes"],
        "final_delay_by_vehicle": per_vehicle,
        "metric_basis": "model-based",
    }
