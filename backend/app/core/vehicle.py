from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class VehicleType:
    id: str
    name: str
    speed_mps: float
    priority_weight: float = 1.0
    capacity: int = 100

    def __post_init__(self) -> None:
        if self.speed_mps <= 0:
            raise ValueError(f"vehicle type {self.id}: speed must be > 0")


@dataclass(frozen=True)
class RouteStop:
    node_id: str
    planned_arrival_s: float | None = None
    planned_departure_s: float | None = None
    min_dwell_s: float = 0.0
    commercial: bool = True


@dataclass(frozen=True)
class Vehicle:
    id: str
    type_id: str
    route: tuple[RouteStop, ...]
    release_s: float = 0.0
    occupancy: int = 0

    def __post_init__(self) -> None:
        if len(self.route) < 2:
            raise ValueError(f"vehicle {self.id}: route needs at least 2 stops")
