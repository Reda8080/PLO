from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.enums import Mode
from app.db.models import SolutionRow, ViolationRow
from app.schemas.results import ConvergencePointOut, ParetoOut, ScheduleOut, SolutionOut, ViolationOut
from app.services.dataset_service import build_instance
from app.services.result_service import get_run, get_solution, load_entries, load_schedule, solution_out

router = APIRouter(prefix="/runs", tags=["results"])


@router.get("/{run_id}/solutions", response_model=list[SolutionOut])
def list_solutions(run_id: str, pareto_only: bool = False, db: Session = Depends(get_db)):
    get_run(db, run_id)
    q = select(SolutionRow).where(SolutionRow.run_id == run_id).order_by(SolutionRow.rank)
    if pareto_only:
        q = q.where(SolutionRow.is_pareto)
    return [solution_out(s) for s in db.scalars(q)]


@router.get("/{run_id}/schedule", response_model=ScheduleOut)
@router.get("/{run_id}/solutions/{solution_id}/schedule", response_model=ScheduleOut)
def solution_schedule(run_id: str, solution_id: int | None = None, db: Session = Depends(get_db)):
    run = get_run(db, run_id)
    sol = get_solution(db, run_id, solution_id)
    inst = build_instance(db, run.dataset_id)
    idx = inst.index
    rows = load_entries(db, sol.id)
    entries = []
    for r in rows:
        stop = idx.vehicles[r.vehicle].route[r.stop_seq]
        entries.append({"vehicle": r.vehicle, "vehicle_type": r.vehicle_type, "stop_seq": r.stop_seq, "node": r.node,
                        "resource": r.resource, "link": r.link, "arrival_s": r.arrival_s, "departure_s": r.departure_s,
                        "delay_s": r.delay_s, "planned_arrival_s": stop.planned_arrival_s,
                        "planned_departure_s": stop.planned_departure_s})
    out = {"run_id": run_id, "solution": solution_out(sol), "mode": inst.mode, "entries": entries}
    sched = load_schedule(db, sol.id, inst)
    if inst.mode == Mode.RAILWAY:
        from app.scheduling.railway import time_distance_series
        out["time_distance"] = time_distance_series(sched, inst)
    else:
        from app.scheduling.urban import headway_series
        out["headways"] = headway_series(sched, inst)
    return out


@router.get("/{run_id}/pareto", response_model=ParetoOut)
def pareto(run_id: str, db: Session = Depends(get_db)):
    run = get_run(db, run_id)
    sols = list(db.scalars(select(SolutionRow).where(SolutionRow.run_id == run_id).order_by(SolutionRow.rank)))
    names = run.objective_names or ["time"]
    pts = [{"solution_id": s.id, "rank": s.rank, "knee": s.rank == 0,
            "f": {"time": s.f_time, "safety": s.f_safety, "security": s.f_security}} for s in sols]
    return {"run_id": run_id, "objectives": names, "points": pts, "hypervolume": run.hypervolume,
            "reference_objectives": run.reference_objectives}


@router.get("/{run_id}/convergence", response_model=list[ConvergencePointOut])
def convergence(run_id: str, db: Session = Depends(get_db)):
    return get_run(db, run_id).convergence or []


@router.get("/{run_id}/solutions/{solution_id}/violations", response_model=list[ViolationOut])
def violations(run_id: str, solution_id: int, db: Session = Depends(get_db)):
    """Stored violations (always empty for persisted solutions) plus a fresh re-validation."""
    run = get_run(db, run_id)
    sol = get_solution(db, run_id, solution_id)
    stored = list(db.scalars(select(ViolationRow).where(ViolationRow.solution_id == sol.id)))
    if stored:
        return stored
    from app.safety.validator import ScheduleValidator
    inst = build_instance(db, run.dataset_id)
    return [{"code": v.code, "vehicles": list(v.vehicles), "resource": v.resource_id, "time_s": v.time_s,
             "magnitude_s": v.magnitude_s, "message": v.message}
            for v in ScheduleValidator(inst).validate(load_schedule(db, sol.id, inst))]
