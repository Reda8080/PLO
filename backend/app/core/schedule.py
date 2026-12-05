from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class ScheduleEntry:
    """Visit of a vehicle at a route stop. `link_id` is the link used to leave this stop (None at terminus)."""

    vehicle_id: str
    stop_index: int
    node_id: str
    resource_id: str
    arrival_s: float
    departure_s: float
    link_id: str | None
    delay_s: float  # arrival delay (departure delay at origin)


@dataclass
class Schedule:
    instance_id: str
    entries: list[ScheduleEntry]
    priority_order: list[str] = field(default_factory=list)

    def by_vehicle(self) -> dict[str, list[ScheduleEntry]]:
        out: dict[str, list[ScheduleEntry]] = {}
        for e in self.entries:
            out.setdefault(e.vehicle_id, []).append(e)
        for lst in out.values():
            lst.sort(key=lambda e: e.stop_index)
        return out


@dataclass(frozen=True)
class Violation:
    code: str  # HC-1 .. HC-10
    vehicles: tuple[str, ...]
    resource_id: str | None
    time_s: float
    magnitude_s: float
    message: str
