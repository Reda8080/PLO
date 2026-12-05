from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import ApiModel


class ObjectiveTermIn(BaseModel):
    enabled: bool = True
    weight: float = Field(1.0, ge=0, le=100)
    epsilon: float | None = Field(None, ge=0)


class ObjectiveConfigIn(BaseModel):
    time: ObjectiveTermIn = ObjectiveTermIn()
    safety: ObjectiveTermIn = ObjectiveTermIn(enabled=False)
    security: ObjectiveTermIn = ObjectiveTermIn(enabled=False)
    strategy: Literal["pareto", "weighted", "epsilon"] = "weighted"


Algorithm = Literal["fcfs", "hho", "dhho", "mohho", "ga"]


class RunCreate(BaseModel):
    dataset_id: int
    algorithm: Algorithm
    params: dict[str, Any] = {}
    objectives: ObjectiveConfigIn = ObjectiveConfigIn()
    seed: int = Field(42, ge=0, le=2**31 - 1)
    infeasible_policy: Literal["repair", "reject"] = "repair"
    label: str | None = Field(None, max_length=200)


class RunOut(ApiModel):
    id: str
    dataset_id: int
    dataset_name: str | None = None
    mode: str | None = None
    algorithm: str
    params: dict[str, Any]
    objectives: dict[str, Any]
    seed: int
    infeasible_policy: str
    status: str
    progress: float
    label: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    runtime_s: float | None
    evals: int | None
    iterations: int | None
    error: str | None
    engine_version: str
    objective_names: list[str] | None
    reference_objectives: dict[str, float] | None
    hypervolume: float | None
    summary: dict[str, Any] | None
    last_event: dict[str, Any] | None = None


class AlgorithmOut(BaseModel):
    name: str
    label: str
    kind: str
    description: str


class ProgressEventOut(BaseModel):
    type: Literal["progress", "completed", "failed", "cancelled", "log", "status"]
    run_id: str
    iteration: int = 0
    max_iterations: int = 0
    evals: int = 0
    best: dict[str, float] = {}
    archive_size: int | None = None
    hypervolume: float | None = None
    elapsed_s: float = 0.0
    eta_s: float | None = None
    message: str | None = None
