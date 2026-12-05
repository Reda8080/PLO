from __future__ import annotations

from app.core.instance import Instance
from app.core.schedule import Schedule
from app.safety.risk import SafetyRiskModel, SecurityRiskModel
from app.safety.validator import ScheduleValidator


def compute_safety_indicators(schedule: Schedule, instance: Instance) -> dict:
    rep = ScheduleValidator(instance).report(schedule)
    s = SafetyRiskModel(instance).evaluate(schedule)
    x = SecurityRiskModel(instance).evaluate(schedule)
    by_code: dict[str, int] = {}
    for v in rep.violations:
        by_code[v.code] = by_code.get(v.code, 0) + 1
    return {
        "feasible": rep.feasible,
        "compliance_pct": round(rep.compliance_pct, 4),
        "constraints_checked": rep.checked,
        "violations_by_code": by_code,
        "safety_risk": round(s["f_safety"], 4),
        "headway_margin_deficit": round(s["headway_margin_deficit"], 4),
        "min_headway_margin_s": round(s["min_headway_margin_s"], 2),
        "near_minimum_separations": int(s["near_minimum_separations"]),
        "crowding_vehicle_s": round(s["crowding_vehicle_s"], 1),
        "crowding_peak_vehicles": int(s["crowding_peak_vehicles"]),
        "security_risk": round(x["f_security"], 4),
        "security_top_nodes": x["security_top_nodes"],
        "metric_basis": "model-based",
    }
