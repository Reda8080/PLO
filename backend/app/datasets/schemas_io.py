"""Dataset file format (JSON v1.0) — see Dev-Plan §6.4."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.enums import Mode, NodeKind, ResourceKind
from app.core.timeutil import parse_time

FORMAT_VERSION = "1.0"


class _M(BaseModel):
    model_config = ConfigDict(extra="ignore")


class NodeIO(_M):
    code: str = Field(min_length=1, max_length=40)
    name: str = ""
    kind: NodeKind
    x: float = 0.0
    y: float = 0.0
    lat: float | None = Field(None, ge=-90, le=90, description="WGS84 latitude (optional, for the map view)")
    lon: float | None = Field(None, ge=-180, le=180, description="WGS84 longitude (optional, for the map view)")
    security_risk: float = Field(0.0, ge=0, le=1)
    crowd_threshold: int | None = Field(None, ge=0)


class LinkIO(_M):
    code: str = Field(min_length=1, max_length=40)
    from_node: str
    to_node: str
    length_m: float = Field(gt=0)
    single_track: bool = False
    capacity: int = Field(4, ge=1, le=50)
    headway_s: float = Field(120.0, ge=0)
    clearance_s: float = Field(60.0, ge=0)
    safety_risk: float = Field(0.2, ge=0, le=1)
    security_risk: float = Field(0.0, ge=0, le=1)


class ResourceIO(_M):
    code: str = Field(min_length=1, max_length=40)
    kind: ResourceKind
    node: str
    capacity: int = Field(1, ge=1)
    separation_s: float = Field(60.0, ge=0)
    safety_risk: float = Field(0.2, ge=0, le=1)
    security_risk: float = Field(0.0, ge=0, le=1)


class NetworkIO(_M):
    nodes: list[NodeIO] = Field(min_length=2)
    links: list[LinkIO] = Field(min_length=1)
    resources: list[ResourceIO] = []


class VehicleTypeIO(_M):
    code: str
    name: str = ""
    speed_mps: float = Field(gt=0)
    priority_weight: float = Field(1.0, ge=0)
    capacity: int = Field(100, ge=0)


class RouteStopIO(_M):
    node: str
    planned_arrival_s: float | None = None
    planned_departure_s: float | None = None
    min_dwell_s: float = Field(0.0, ge=0)
    commercial: bool = True

    @field_validator("planned_arrival_s", "planned_departure_s", mode="before")
    @classmethod
    def _t(cls, v: Any) -> float | None:
        return parse_time(v)


class VehicleIO(_M):
    code: str
    type: str
    release_s: float = Field(0.0, ge=0)
    occupancy: int = Field(0, ge=0)
    route: list[RouteStopIO] = Field(min_length=2)

    @field_validator("release_s", mode="before")
    @classmethod
    def _t(cls, v: Any) -> float:
        return parse_time(v) or 0.0


class RulesIO(_M):
    headway_buffer_ratio: float = Field(0.5, gt=0)
    crowding_weight: float = Field(0.01, ge=0)
    default_platform_separation_s: float = Field(60.0, ge=0)
    intergreen_s: float = Field(5.0, ge=0)
    max_buffer_s: float = Field(300.0, ge=0)
    punctuality_threshold_s: float = Field(180.0, ge=0)


class DatasetFile(_M):
    format_version: str = FORMAT_VERSION
    name: str
    mode: Mode
    description: str = ""
    synthetic: bool = False
    horizon_s: float = Field(14400.0, gt=0)
    rules: RulesIO = RulesIO()
    time_of_day_factors: list[tuple[float, float, float]] = []
    network: NetworkIO
    vehicle_types: list[VehicleTypeIO] = Field(min_length=1)
    vehicles: list[VehicleIO] = Field(min_length=1)
    generator: dict[str, Any] | None = None
