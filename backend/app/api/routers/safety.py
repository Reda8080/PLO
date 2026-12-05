from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.schedule import Schedule, ScheduleEntry
from app.db.models import SolutionRow
from app.exceptions import NotFoundError, ValidationError
from app.safety.constraints import DESCRIPTIONS
from app.safety.indicators import compute_safety_indicators
from app.safety.validator import ScheduleValidator
from app.schemas.results import SafetyAssessIn, SafetyAssessOut
from app.services.dataset_service import build_instance
from app.services.result_service import load_schedule

router = APIRouter(prefix="/safety", tags=["safety"])


@router.get("/constraints")
def constraint_catalogue() -> dict[str, str]:
    return DESCRIPTIONS


@router.post("/assess", response_model=SafetyAssessOut)
def assess(payload: SafetyAssessIn, db: Session = Depends(get_db)):
    inst = build_instance(db, payload.dataset_id)
    if payload.solution_id is not None:
        if db.get(SolutionRow, payload.solution_id) is None:
            raise NotFoundError("solution not found")
        sched = load_schedule(db, payload.solution_id, inst)
    elif payload.schedule:
        sched = Schedule(inst.id, [ScheduleEntry(e.vehicle, e.stop_seq, e.node, e.resource, e.arrival_s, e.departure_s,
                                                 e.link, e.delay_s) for e in payload.schedule])
    else:
        raise ValidationError("provide solution_id or schedule")
    unknown = {e.vehicle_id for e in sched.entries} - set(inst.index.vehicles)
    if unknown:
        raise ValidationError(f"unknown vehicles: {sorted(unknown)[:5]}")
    rep = ScheduleValidator(inst).report(sched)
    return {"feasible": rep.feasible, "constraints_checked": rep.checked,
            "violations": [{"code": v.code, "vehicles": list(v.vehicles), "resource": v.resource_id, "time_s": v.time_s,
                            "magnitude_s": v.magnitude_s, "message": v.message} for v in rep.violations],
            "indicators": compute_safety_indicators(sched, inst)}
