from __future__ import annotations

import io
import json
import zipfile

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import BenchmarkRow, SolutionRow
from app.exceptions import NotFoundError
from app.services.result_service import get_run, get_solution, load_entries, solution_out


def run_bundle(db: Session, run_id: str, fmt: str, solution_id: int | None = None) -> tuple[bytes, str, str]:
    run = get_run(db, run_id)
    sol = get_solution(db, run_id, solution_id)
    sols = list(db.scalars(select(SolutionRow).where(SolutionRow.run_id == run_id).order_by(SolutionRow.rank)))
    entries = [{"vehicle": e.vehicle, "vehicle_type": e.vehicle_type, "stop_seq": e.stop_seq, "node": e.node,
                "resource": e.resource, "link": e.link, "arrival_s": e.arrival_s, "departure_s": e.departure_s,
                "delay_s": e.delay_s} for e in load_entries(db, sol.id)]
    meta = {"run_id": run.id, "dataset_id": run.dataset_id, "dataset": run.dataset.name, "algorithm": run.algorithm,
            "params": run.params, "objectives": run.objectives, "seed": run.seed, "status": run.status,
            "engine_version": run.engine_version, "runtime_s": run.runtime_s, "evals": run.evals,
            "reference_objectives_fcfs": run.reference_objectives, "hypervolume": run.hypervolume,
            "metric_basis": "model-based (simulated data, not certified)"}
    pareto = [{"solution_id": s.id, "rank": s.rank, "f_time": s.f_time, "f_safety": s.f_safety,
               "f_security": s.f_security} for s in sols]
    sol_d = solution_out(sol)
    if fmt == "json":
        body = json.dumps({"run": meta, "solution": sol_d, "schedule": entries, "pareto": pareto,
                           "convergence": run.convergence or []}, indent=2, default=str)
        return body.encode(), "application/json", f"run_{run.id[:8]}.json"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("run.json", json.dumps(meta, indent=2, default=str))
        zf.writestr("schedule.csv", pd.DataFrame(entries).to_csv(index=False))
        zf.writestr("pareto.csv", pd.DataFrame(pareto).to_csv(index=False))
        conv = [{"iteration": c["iteration"], "evals": c["evals"], "best_scalar": c["best_scalar"],
                 "mean_scalar": c["mean_scalar"], "hypervolume": c.get("hypervolume"),
                 **{f"best_{k}": v for k, v in c["best"].items()}} for c in (run.convergence or [])]
        zf.writestr("convergence.csv", pd.DataFrame(conv).to_csv(index=False))
        flat = {k: v for k, v in sol_d["metrics"].items() if not isinstance(v, dict)}
        flat.update({f"f_{k}": v for k, v in sol_d["objectives"].items()})
        zf.writestr("metrics.csv", pd.DataFrame([flat]).to_csv(index=False))
    return buf.getvalue(), "application/zip", f"run_{run.id[:8]}.zip"


def benchmark_bundle(db: Session, bid: str, fmt: str) -> tuple[bytes, str, str]:
    b = db.get(BenchmarkRow, bid)
    if b is None:
        raise NotFoundError(f"benchmark {bid} not found")
    if fmt == "json":
        body = json.dumps({"name": b.name, "algorithms": b.algorithms, "repetitions": b.repetitions,
                           "max_evals": b.max_evals, "summary": b.summary, "stats": b.stats, "results": b.results},
                          indent=2, default=str)
        return body.encode(), "application/json", f"benchmark_{bid[:8]}.json"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("raw.csv", pd.DataFrame([{k: v for k, v in r.items() if k != "utilization"} for r in (b.results or [])]).to_csv(index=False))
        zf.writestr("summary.csv", pd.DataFrame(b.summary or []).to_csv(index=False))
        zf.writestr("stats.csv", pd.DataFrame(b.stats or []).to_csv(index=False))
    return buf.getvalue(), "application/zip", f"benchmark_{bid[:8]}.zip"
