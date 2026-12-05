from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.enums import Mode
from app.datasets.schemas_io import RulesIO, VehicleIO, VehicleTypeIO
from app.schemas.common import ApiModel


class DatasetIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    network_id: int
    description: str = ""
    horizon_s: float = Field(14400, gt=0)
    rules: RulesIO = RulesIO()
    time_of_day_factors: list[tuple[float, float, float]] = []
    vehicle_types: list[VehicleTypeIO] = Field(min_length=1)
    vehicles: list[VehicleIO] = Field(min_length=1)


class GenerateDatasetIn(BaseModel):
    mode: Mode
    size: Literal["tiny", "small", "medium", "large"] = "small"
    n_vehicles: int | None = Field(None, ge=2, le=500)
    perturbation: Literal["none", "low", "medium", "high"] = "medium"
    seed: int = Field(42, ge=0)
    name: str | None = None


class DatasetSummary(ApiModel):
    id: int
    network_id: int
    name: str
    mode: Mode
    source: str
    description: str
    synthetic: bool
    horizon_s: float
    n_vehicles: int
    n_runs: int = 0
    created_at: datetime


class DatasetOut(DatasetSummary):
    rules: dict[str, Any]
    generator_params: dict[str, Any] | None = None
    vehicle_types: list[VehicleTypeIO] | None = None
    vehicles: list[VehicleIO] | None = None
    time_of_day_factors: list[tuple[float, float, float]] | None = None
    warnings: list[str] = []


class ValidationOut(BaseModel):
    valid: bool
    errors: list[str]
    warnings: list[str]
