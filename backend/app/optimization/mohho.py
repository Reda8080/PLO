"""Multi-Objective Discrete HHO with an external Pareto archive (ADR-006)."""

from __future__ import annotations

import numpy as np
from pydantic import Field

from app.optimization.base import OptimizationResult
from app.optimization.dhho import DHHOParams, DiscreteHarrisHawksOptimizer
from app.optimization.pareto import ParetoArchive, dominates, hypervolume, knee_point


class MOHHOParams(DHHOParams):
    archive_size: int = Field(50, ge=5, le=500, description="Maximum Pareto archive size")
    leader_selection: str = Field("crowding_tournament", pattern="^(crowding_tournament|random)$")


class MultiObjectiveHHO(DiscreteHarrisHawksOptimizer):
    name = "mohho"
    params_model = MOHHOParams

    def _setup(self, problem, params, rng) -> None:
        super()._setup(problem, params, rng)
        self.archive = ParetoArchive(params.archive_size)
        self.leader_mode = params.leader_selection
        ref = np.asarray(getattr(problem, "reference", np.ones(problem.n_objectives)), dtype=float)
        self.norm = np.where(np.abs(ref) > 1e-9, np.abs(ref), 1.0)
        self.hv_ref: np.ndarray | None = None

    def _observe(self, x, f) -> None:
        super()._observe(x, f)  # keeps a scalar best (weighted) for reporting
        self.archive.add(x, f)

    def _better(self, f_new, f_old) -> bool:
        if dominates(f_new, f_old):
            return True
        if dominates(f_old, f_new):
            return False
        return bool(self.rng.random() < 0.5)

    def _rabbit(self, i: int) -> np.ndarray:
        if self.leader_mode == "random":
            return self.archive.X[int(self.rng.integers(len(self.archive)))]
        return self.archive.select_leader(self.rng)

    def _local_search(self, params) -> None:
        x = self.archive.X[int(self.rng.integers(len(self.archive)))]
        for z in self.problem.neighbours(x, self.rng, params.local_search_tries, params.discrete_moves):  # type: ignore[attr-defined]
            self._eval(np.asarray(z))

    def _hv(self) -> float:
        F = self.archive.front() / self.norm
        if self.hv_ref is None:
            self.hv_ref = np.maximum(F.max(axis=0), 1.0) * 1.1
        return float(hypervolume(F, self.hv_ref))

    def _history_extra(self):
        return len(self.archive), self._hv()

    def _best_named(self) -> dict[str, float]:
        F = self.archive.front()
        return {n: float(F[:, k].min()) for k, n in enumerate(self.problem.objective_names)}

    def _finalize(self, result: OptimizationResult) -> None:
        F = self.archive.front()
        order = np.lexsort(F.T[::-1])
        result.archive = [(self.archive.X[i].copy(), self.archive.F[i].copy()) for i in order]
        k = knee_point(np.array([f for _, f in result.archive]) / self.norm)
        result.best_x, result.best_f = result.archive[k]
        result.best_scalar = float(self.problem.scalar(result.best_f))
        result.hypervolume = self._hv()
        result.extra["knee_index"] = k
        result.extra["hv_reference"] = self.hv_ref.tolist() if self.hv_ref is not None else None
