"""Repair / reject policy for infeasible schedules (AC-06).

Repair = re-decode the schedule through the feasible-by-construction decoder, keeping the
schedule's vehicle order (by first departure) and platform choices as preferences. The
repaired schedule is validated again; if it still fails it is rejected.
"""

from __future__ import annotations

from app.core.instance import Instance
from app.core.schedule import Schedule, Violation
from app.safety.validator import ScheduleValidator
from app.scheduling.decoder import SerialScheduleDecoder


class RepairOperator:
    def __init__(self, instance: Instance) -> None:
        self.inst = instance
        self.decoder = SerialScheduleDecoder(instance)
        self.validator = ScheduleValidator(instance)

    def repair(self, schedule: Schedule) -> Schedule:
        idx = self.inst.index
        by_v = schedule.by_vehicle()
        pos = {v: i for i, v in enumerate(idx.vehicle_order)}
        first = {v: (ents[0].departure_s if ents else float("inf")) for v, ents in by_v.items()}
        perm = sorted(range(len(idx.vehicle_order)), key=lambda i: (first.get(idx.vehicle_order[i], float("inf")), i))
        prefs = []
        for vid in idx.vehicle_order:
            res = {e.stop_index: e.resource_id for e in by_v.get(vid, [])}
            v = idx.vehicles[vid]
            row = []
            for k, s in enumerate(v.route):
                lst = idx.node_resources[s.node_id]
                row.append(lst.index(res[k]) if res.get(k) in lst else 0)
            prefs.append(row)
        _ = pos
        return self.decoder.decode(perm, None, prefs)


def apply_policy(schedule: Schedule, instance: Instance, policy: str = "repair") -> tuple[Schedule | None, list[Violation], bool]:
    """Returns (schedule or None if rejected, violations of the returned schedule, repaired flag)."""
    validator = ScheduleValidator(instance)
    viol = validator.validate(schedule)
    if not viol:
        return schedule, [], False
    if policy == "reject":
        return None, viol, False
    fixed = RepairOperator(instance).repair(schedule)
    viol2 = validator.validate(fixed)
    if viol2:
        return None, viol2, True
    return fixed, [], True
