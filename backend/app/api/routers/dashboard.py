from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.routers.runs import run_out
from app.db.models import BenchmarkRow, DatasetRow, NetworkRow, RunRow

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(request: Request, mode: str | None = None, db: Session = Depends(get_db)) -> dict:
    def count(model, *where):
        q = select(func.count()).select_from(model)
        for w in where:
            q = q.where(w)
        return db.scalar(q) or 0

    ds_where = [DatasetRow.mode == mode] if mode else []
    runs_q = select(RunRow).order_by(RunRow.created_at.desc())
    if mode:
        runs_q = runs_q.join(DatasetRow).where(DatasetRow.mode == mode)
    recent = list(db.scalars(runs_q.limit(8)))
    done = [r for r in db.scalars(runs_q.where(RunRow.status == "completed").limit(50)) if r.summary]
    best = None
    if done:
        last = done[0]
        best = {"run_id": last.id, "algorithm": last.algorithm, "dataset_name": last.dataset.name,
                "punctuality_pct": last.summary.get("punctuality_pct"), "avg_delay_s": last.summary.get("avg_delay_s"),
                "total_weighted_delay_s": last.summary.get("total_weighted_delay_s"),
                "safety_compliance_pct": last.summary.get("safety_compliance_pct"),
                "f_safety": last.summary.get("f_safety"), "f_security": last.summary.get("f_security")}
    by_alg: dict[str, int] = {}
    for r in db.scalars(runs_q.limit(500)):
        by_alg[r.algorithm] = by_alg.get(r.algorithm, 0) + 1
    return {
        "counts": {"networks": count(NetworkRow, *([NetworkRow.mode == mode] if mode else [])),
                   "datasets": count(DatasetRow, *ds_where),
                   "runs": len(list(db.scalars(runs_q.limit(10000)))),
                   "running": count(RunRow, RunRow.status.in_(("queued", "running"))),
                   "benchmarks": count(BenchmarkRow),
                   "vehicles": db.scalar(select(func.coalesce(func.sum(DatasetRow.n_vehicles), 0)).where(*ds_where)) or 0},
        "last_kpis": best,
        "recent_runs": [run_out(r, request) for r in recent],
        "runs_by_algorithm": by_alg,
        "metric_basis": "model-based",
    }
