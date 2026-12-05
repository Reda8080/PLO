from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.instance import Instance
from app.core.schedule import Schedule, ScheduleEntry
from app.db.models import RunRow, ScheduleEntryRow, SolutionRow
from app.exceptions import NotFoundError


def get_run(db: Session, run_id: str) -> RunRow:
    run = db.get(RunRow, run_id)
    if run is None:
        raise NotFoundError(f"run {run_id} not found")
    return run


def get_solution(db: Session, run_id: str, solution_id: int | None) -> SolutionRow:
    q = select(SolutionRow).where(SolutionRow.run_id == run_id)
    q = q.where(SolutionRow.id == solution_id) if solution_id is not None else q.order_by(SolutionRow.rank)
    sol = db.scalars(q.limit(1)).first()
    if sol is None:
        raise NotFoundError("solution not found")
    return sol


def load_entries(db: Session, solution_id: int) -> list[ScheduleEntryRow]:
    return list(db.scalars(select(ScheduleEntryRow).where(ScheduleEntryRow.solution_id == solution_id)
                           .order_by(ScheduleEntryRow.vehicle, ScheduleEntryRow.stop_seq)))


def load_schedule(db: Session, solution_id: int, inst: Instance) -> Schedule:
    rows = load_entries(db, solution_id)
    return Schedule(inst.id, [ScheduleEntry(r.vehicle, r.stop_seq, r.node, r.resource, r.arrival_s, r.departure_s,
                                            r.link, r.delay_s) for r in rows])


def solution_out(sol: SolutionRow) -> dict:
    return {"id": sol.id, "rank": sol.rank, "is_pareto": sol.is_pareto,
            "objectives": {"time": sol.f_time, "safety": sol.f_safety, "security": sol.f_security},
            "feasible": sol.feasible, "repaired": sol.repaired, "metrics": sol.metrics}
