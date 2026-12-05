"""Standard Harris Hawks Optimization (Heidari et al., 2019).

The class is written with small hooks so that DHHO (discrete moves) and MOHHO (Pareto archive)
reuse the exact same HHO dynamics.
"""

from __future__ import annotations

import numpy as np
from pydantic import Field

from app.core.rng import make_rng
from app.optimization.base import (
    BaseParams,
    CancelToken,
    HistoryPoint,
    OptimizationResult,
    ProblemAdapter,
    ProgressCallback,
    ProgressEvent,
    Termination,
)
from app.optimization.operators import levy_flight


class HHOParams(BaseParams):
    levy_beta: float = Field(1.5, ge=1.0, le=2.0, description="Lévy flight exponent beta")


class HarrisHawksOptimizer:
    name = "hho"
    params_model = HHOParams

    # ------------------------------------------------------------------ hooks
    def _setup(self, problem: ProblemAdapter, params, rng) -> None:
        self.best_x: np.ndarray | None = None
        self.best_f: np.ndarray | None = None
        self.best_s = np.inf

    def _score(self, f: np.ndarray) -> float:
        return self.problem.scalar(f)

    def _better(self, f_new: np.ndarray, f_old: np.ndarray) -> bool:
        return self._score(f_new) < self._score(f_old)

    def _observe(self, x: np.ndarray, f: np.ndarray) -> None:
        s = self._score(f)
        if s < self.best_s:
            self.best_s, self.best_x, self.best_f = s, x.copy(), f.copy()

    def _rabbit(self, i: int) -> np.ndarray:
        assert self.best_x is not None
        return self.best_x

    def _dive_candidate(self, y: np.ndarray, x_i: np.ndarray, params) -> tuple[np.ndarray, np.ndarray]:
        z = self._clip(y + self.rng.random(self.problem.dim) * levy_flight(self.rng, self.problem.dim, params.levy_beta))
        return z, self._eval(z)

    def _end_of_iteration(self, t: int, params) -> None:
        pass

    def _history_extra(self) -> tuple[int | None, float | None]:
        return None, None

    def _finalize(self, result: OptimizationResult) -> None:
        pass

    # ------------------------------------------------------------------ core
    def _clip(self, x: np.ndarray) -> np.ndarray:
        return np.clip(x, self.problem.lb, self.problem.ub)

    def _eval(self, x: np.ndarray) -> np.ndarray:
        f = self.problem.evaluate(x)
        self._observe(x, f)
        return f

    def _initial_population(self, params) -> np.ndarray:
        p, n = self.problem, params.population
        X = p.lb + self.rng.random((n, p.dim)) * (p.ub - p.lb)
        if params.seed_with_fcfs and getattr(p, "fcfs_keys", None) is not None:
            X[0] = p.fcfs_keys  # type: ignore[attr-defined]
        return X

    def run(self, problem: ProblemAdapter, params=None, seed: int = 42,
            callback: ProgressCallback | None = None, cancel: CancelToken | None = None) -> OptimizationResult:
        params = params or self.params_model()
        self.problem = problem
        self.rng = make_rng(seed)
        term = Termination(params, problem, cancel)
        self._setup(problem, params, self.rng)
        lb, ub, dim = problem.lb, problem.ub, problem.dim
        X = self._initial_population(params)
        F = [self._eval(x) for x in X]
        history: list[HistoryPoint] = []
        T = params.iterations
        it = 0
        for t in range(T):
            if not term.budget_left():
                break
            E1 = 2.0 * (1.0 - t / T)
            Xm = X.mean(axis=0)
            for i in range(len(X)):
                if not term.budget_left():
                    break
                rabbit = self._rabbit(i)
                E = E1 * (2.0 * self.rng.random() - 1.0)
                if abs(E) >= 1.0:  # exploration, Eq. (1)
                    if self.rng.random() >= 0.5:
                        xr = X[int(self.rng.integers(len(X)))]
                        xn = xr - self.rng.random() * np.abs(xr - 2.0 * self.rng.random() * X[i])
                    else:
                        xn = (rabbit - Xm) - self.rng.random() * (lb + self.rng.random() * (ub - lb))
                    X[i] = self._clip(xn)
                    F[i] = self._eval(X[i])
                    continue
                r = self.rng.random()
                J = 2.0 * (1.0 - self.rng.random())
                if r >= 0.5 and abs(E) >= 0.5:  # soft besiege, Eq. (4)
                    X[i] = self._clip((rabbit - X[i]) - E * np.abs(J * rabbit - X[i]))
                    F[i] = self._eval(X[i])
                elif r >= 0.5:  # hard besiege, Eq. (6)
                    X[i] = self._clip(rabbit - E * np.abs(rabbit - X[i]))
                    F[i] = self._eval(X[i])
                else:  # progressive rapid dives, Eqs. (7)-(13)
                    base = X[i] if abs(E) >= 0.5 else Xm
                    y = self._clip(rabbit - E * np.abs(J * rabbit - base))
                    fy = self._eval(y)
                    if self._better(fy, F[i]):
                        X[i], F[i] = y, fy
                    else:
                        z, fz = self._dive_candidate(y, X[i], params)
                        if self._better(fz, F[i]):
                            X[i], F[i] = z, fz
            self._end_of_iteration(t, params)
            it = t + 1
            scores = [self._score(f) for f in F]
            arch, hv = self._history_extra()
            best_named = self._best_named()
            history.append(HistoryPoint(it, term.evals, best_named, float(np.mean(scores)), float(self.best_s),
                                        arch, hv, term.elapsed))
            if callback:
                callback(ProgressEvent(it, T, term.evals, best_named, arch, hv, term.elapsed))
        result = OptimizationResult(
            algorithm=self.name,
            best_x=self.best_x.copy() if self.best_x is not None else X[0],
            best_f=self.best_f.copy() if self.best_f is not None else F[0],
            best_scalar=float(self.best_s),
            objective_names=list(problem.objective_names),
            history=history,
            archive=[(self.best_x.copy(), self.best_f.copy())] if self.best_x is not None else [],
            evals=term.evals,
            iterations=it,
            runtime_s=term.elapsed,
            status="cancelled" if term.cancelled else "completed",
        )
        self._finalize(result)
        return result

    def _best_named(self) -> dict[str, float]:
        if self.best_f is None:
            return {}
        return {n: float(v) for n, v in zip(self.problem.objective_names, self.best_f)}
