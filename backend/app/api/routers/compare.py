from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.exceptions import ValidationError
from app.schemas.results import CompareOut
from app.services.result_service import get_run, get_solution

router = APIRouter(tags=["compare"])


@router.get("/compare", response_model=CompareOut)
def compare(run_ids: str = Query(..., description="comma-separated run ids (first = baseline)"), db: Session = Depends(get_db)):
    ids = [r for r in run_ids.split(",") if r]
    if not 1 <= len(ids) <= 8:
        raise ValidationError("compare 1 to 8 runs")
    runs, per_vehicle = [], {}
    for rid in ids:
        run = get_run(db, rid)
        sol = get_solution(db, rid, None)
        m = sol.metrics
        runs.append({"run_id": rid, "algorithm": run.algorithm, "label": run.label, "dataset_id": run.dataset_id,
                     "dataset_name": run.dataset.name, "seed": run.seed, "runtime_s": run.runtime_s, "evals": run.evals,
                     "status": run.status, "f_time": sol.f_time, "f_safety": sol.f_safety, "f_security": sol.f_security,
                     **{k: v for k, v in m.items() if k not in ("final_delay_by_vehicle", "security_top_nodes")}})
        for v, d in m.get("final_delay_by_vehicle", {}).items():
            per_vehicle.setdefault(v, {})[rid] = d
    if len({r["dataset_id"] for r in runs}) > 1:
        raise ValidationError("runs must use the same dataset")
    base = ids[0]
    vehicles = [{"vehicle": v, "delays": d, "delta_vs_baseline": {r: d.get(r, 0) - d.get(base, 0) for r in ids}}
                for v, d in sorted(per_vehicle.items())]
    return {"runs": runs, "vehicles": vehicles}
