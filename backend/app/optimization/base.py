"""Shared optimizer infrastructure: params, termination, progress, cancellation, history."""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Protocol

import numpy as np
from pydantic import BaseModel, ConfigDict, Field


class BaseParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    population: int = Field(30, ge=2, le=200, description="Number of hawks / individuals")
    iterations: int = Field(200, ge=1, le=5000, description="Maximum iterations / generations")
    max_evals: int | None = Field(None, ge=1, le=1_000_000, description="Evaluation budget (null = unlimited)")
    time_limit_s: float = Field(60.0, gt=0, le=3600, description="Wall-clock limit in seconds")
    seed_with_fcfs: bool = Field(True, description="Insert the FCFS solution into the initial population")


class CancelToken:
    def __init__(self) -> None:
        self._ev = threading.Event()

    def cancel(self) -> None:
        self._ev.set()

    @property
    def cancelled(self) -> bool:
        return self._ev.is_set()


@dataclass
class ProgressEvent:
    iteration: int
    max_iterations: int
    evals: int
    best: dict[str, float]
    archive_size: int | None
    hypervolume: float | None
    elapsed_s: float

    @property
    def eta_s(self) -> float | None:
        if self.iteration <= 0:
            return None
        return self.elapsed_s / self.iteration * max(self.max_iterations - self.iteration, 0)


ProgressCallback = Callable[[ProgressEvent], None]


@dataclass
class HistoryPoint:
    iteration: int
    evals: int
    best_f: dict[str, float]
    mean_scalar: float
    best_scalar: float
    archive_size: int | None
    hypervolume: float | None
    elapsed_s: float


@dataclass
class OptimizationResult:
    algorithm: str
    best_x: np.ndarray
    best_f: np.ndarray
    best_scalar: float
    objective_names: list[str]
    history: list[HistoryPoint] = field(default_factory=list)
    archive: list[tuple[np.ndarray, np.ndarray]] = field(default_factory=list)  # Pareto set (MO) or [best]
    evals: int = 0
    iterations: int = 0
    runtime_s: float = 0.0
    status: str = "completed"  # completed | cancelled
    hypervolume: float | None = None
    extra: dict[str, Any] = field(default_factory=dict)


class ProblemAdapter(Protocol):
    dim: int
    lb: float
    ub: float
    n_objectives: int
    objective_names: list[str]
    evals: int

    def evaluate(self, x: np.ndarray) -> np.ndarray: ...
    def scalar(self, f: np.ndarray) -> float: ...


class Termination:
    def __init__(self, params: BaseParams, problem: ProblemAdapter, cancel: CancelToken | None) -> None:
        self.p = params
        self.problem = problem
        self.cancel = cancel
        self.t0 = time.perf_counter()
        self.evals0 = problem.evals

    @property
    def elapsed(self) -> float:
        return time.perf_counter() - self.t0

    @property
    def evals(self) -> int:
        return self.problem.evals - self.evals0

    def budget_left(self) -> bool:
        if self.p.max_evals is not None and self.evals >= self.p.max_evals:
            return False
        return self.elapsed < self.p.time_limit_s and not (self.cancel and self.cancel.cancelled)

    @property
    def cancelled(self) -> bool:
        return bool(self.cancel and self.cancel.cancelled)


class ContinuousProblem:
    """Box-constrained single-objective continuous problem (benchmark functions)."""

    def __init__(self, func: Callable[[np.ndarray], float], dim: int, lb: float, ub: float, name: str = "f") -> None:
        self.func, self.dim, self.lb, self.ub = func, dim, lb, ub
        self.n_objectives = 1
        self.objective_names = [name]
        self.evals = 0

    def evaluate(self, x: np.ndarray) -> np.ndarray:
        self.evals += 1
        return np.array([self.func(x)])

    def scalar(self, f: np.ndarray) -> float:
        return float(f[0])
