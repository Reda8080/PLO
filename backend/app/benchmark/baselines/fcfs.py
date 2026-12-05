"""First-Come, First-Served baseline: vehicles ordered by readiness, first-fit platforms, no buffers."""

from __future__ import annotations

import time

from pydantic import BaseModel, ConfigDict, Field

from app.optimization.base import HistoryPoint, OptimizationResult
from app.scheduling.decoder import fcfs_permutation


class FCFSParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    order_by: str = Field("planned_departure", pattern="^(planned_departure|release)$")


class FCFSScheduler:
    name = "fcfs"
    params_model = FCFSParams

    def run(self, problem, params=None, seed: int = 0, callback=None, cancel=None) -> OptimizationResult:
        params = params or FCFSParams()
        t0 = time.perf_counter()
        perm = fcfs_permutation(problem.inst, params.order_by)
        x = problem.encoding.permutation_to_keys(perm)
        f = problem.evaluate(x)
        s = problem.scalar(f)
        el = time.perf_counter() - t0
        named = {n: float(v) for n, v in zip(problem.objective_names, f)}
        return OptimizationResult(self.name, x, f, s, list(problem.objective_names),
                                  [HistoryPoint(1, 1, named, s, s, None, None, el)], [(x, f)], 1, 1, el)
