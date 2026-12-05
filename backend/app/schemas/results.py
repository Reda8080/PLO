from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import ApiModel


class SolutionOut(ApiModel):
    id: int
    rank: int
    is_pareto: bool
    objectives: dict[str, float]
    feasible: bool
    repaired: bool
    metrics: dict[str, Any]


class ScheduleEntryOut(ApiModel):
    vehicle: str
    vehicle_type: str
    stop_seq: int
    node: str
    resource: str
    link: str | None
    arrival_s: float
    departure_s: float
    delay_s: float
    planned_arrival_s: float | None = None
    planned_departure_s: float | None = None


class ScheduleOut(BaseModel):
    run_id: str
    solution: SolutionOut
    mode: str
    entries: list[ScheduleEntryOut]
    time_distance: dict[str, Any] | None = None
    headways: dict[str, Any] | None = None


class ParetoPoint(BaseModel):
    solution_id: int
    rank: int
    f: dict[str, float]
    knee: bool


class ParetoOut(BaseModel):
    run_id: str
    objectives: list[str]
    points: list[ParetoPoint]
    hypervolume: float | None
    reference_objectives: dict[str, float] | None


class ConvergencePointOut(BaseModel):
    iteration: int
    evals: int
    best: dict[str, float]
    best_scalar: float
    mean_scalar: float
    archive_size: int | None
    hypervolume: float | None
    elapsed_s: float


class ViolationOut(ApiModel):
    code: str
    vehicles: list[str]
    resource: str | None
    time_s: float
    magnitude_s: float
    message: str


class SafetyAssessIn(BaseModel):
    dataset_id: int
    solution_id: int | None = None
    schedule: list[ScheduleEntryOut] | None = None


class SafetyAssessOut(BaseModel):
    feasible: bool
    violations: list[ViolationOut]
    constraints_checked: int
    indicators: dict[str, Any]
    metric_basis: str = "model-based"
    disclaimer: str = "Model-based indicator — not a certified safety assessment."


class SimulationIn(BaseModel):
    solution_id: int
    replications: int = Field(30, ge=1, le=500)
    seed: int = Field(42, ge=0)
    dist: Literal["exponential", "lognormal", "none"] = "exponential"
    running_mean_s: float = Field(10, ge=0, le=3600)
    dwell_mean_s: float = Field(10, ge=0, le=3600)
    p_incident: float = Field(0.02, ge=0, le=1)
    incident_mean_s: float = Field(300, ge=0, le=7200)


class SimulationOut(ApiModel):
    id: str
    solution_id: int
    params: dict[str, Any]
    seed: int
    replications: int
    status: str
    metrics: dict[str, Any] | None
    per_vehicle: dict[str, float] | None
    trace: list[dict[str, Any]] | None = None
    error: str | None
    created_at: datetime
    metric_basis: str = "simulated"


class BenchmarkIn(BaseModel):
    name: str = Field("Benchmark", max_length=200)
    dataset_ids: list[int] = Field(min_length=1, max_length=10)
    algorithms: list[Literal["fcfs", "hho", "ga", "dhho"]] = Field(["fcfs", "hho", "ga", "dhho"], min_length=1)
    repetitions: int = Field(5, ge=1, le=50)
    max_evals: int = Field(2000, ge=10, le=100_000)
    base_seed: int = Field(1000, ge=0)


class BenchmarkOut(ApiModel):
    id: str
    name: str
    dataset_ids: list[int]
    algorithms: list[str]
    repetitions: int
    max_evals: int
    base_seed: int
    status: str
    progress: float
    summary: list[dict[str, Any]] | None
    stats: list[dict[str, Any]] | None
    results: list[dict[str, Any]] | None = None
    error: str | None
    created_at: datetime
    finished_at: datetime | None


class CompareOut(BaseModel):
    runs: list[dict[str, Any]]
    vehicles: list[dict[str, Any]]
