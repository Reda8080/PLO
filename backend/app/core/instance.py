from __future__ import annotations

import math
from dataclasses import dataclass, field
from functools import cached_property

from app.core.enums import Mode, NodeKind, ResourceKind
from app.core.network import Link, Network, Node, Resource
from app.core.vehicle import Vehicle, VehicleType


@dataclass(frozen=True)
class SafetyRules:
    headway_buffer_ratio: float = 0.5  # beta in f2
    crowding_weight: float = 0.01  # gamma in f2
    default_platform_separation_s: float = 60.0
    intergreen_s: float = 5.0
    max_buffer_s: float = 300.0  # max voluntary safety buffer the optimizer may add at origin
    punctuality_threshold_s: float = 180.0


@dataclass(frozen=True)
class Leg:
    """Movement of vehicle v from stop i to stop i+1 over `link` in direction `direction` (+1 = u->v)."""

    stop_index: int
    link_id: str
    direction: int
    running_time_s: float


@dataclass(frozen=True)
class Instance:
    id: str
    name: str
    mode: Mode
    network: Network
    vehicle_types: tuple[VehicleType, ...]
    vehicles: tuple[Vehicle, ...]
    rules: SafetyRules = field(default_factory=SafetyRules)
    horizon_s: float = 14400.0
    # (start_s, end_s, factor) security time-of-day factors
    time_of_day_factors: tuple[tuple[float, float, float], ...] = ()

    def __post_init__(self) -> None:
        type_ids = {t.id for t in self.vehicle_types}
        vids = set()
        for v in self.vehicles:
            if v.type_id not in type_ids:
                raise ValueError(f"vehicle {v.id}: unknown type {v.type_id}")
            if v.id in vids:
                raise ValueError(f"duplicate vehicle id {v.id}")
            vids.add(v.id)
        _ = self.index  # validates routes eagerly

    @cached_property
    def index(self) -> InstanceIndex:
        return InstanceIndex.build(self)

    def tod_factor(self, t: float) -> float:
        for a, b, f in self.time_of_day_factors:
            if a <= t < b:
                return f
        return 1.0


def running_time(vtype: VehicleType, link: Link) -> float:
    return float(math.ceil(link.length_m / vtype.speed_mps))


@dataclass
class InstanceIndex:
    nodes: dict[str, Node]
    links: dict[str, Link]
    link_by_pair: dict[frozenset[str], Link]
    resources: dict[str, Resource]
    node_resources: dict[str, list[str]]  # node -> alternative occupation resources
    vtypes: dict[str, VehicleType]
    vehicles: dict[str, Vehicle]
    legs: dict[str, list[Leg]]
    vehicle_order: list[str]

    @staticmethod
    def build(inst: Instance) -> InstanceIndex:
        net = inst.network
        nodes = {n.id: n for n in net.nodes}
        links = {l.id: l for l in net.links}
        pair: dict[frozenset[str], Link] = {}
        for l in net.links:
            key = frozenset((l.u, l.v))
            if key in pair:
                raise ValueError(f"parallel links between {l.u} and {l.v} are not supported in the MVP")
            pair[key] = l
        resources = {r.id: r for r in net.resources}
        node_res: dict[str, list[str]] = {n: [] for n in nodes}
        for r in net.resources:
            node_res[r.node_id].append(r.id)
        # every node gets at least one occupation resource (auto-created)
        for nid, lst in node_res.items():
            if not lst:
                kind = {
                    NodeKind.INTERSECTION: ResourceKind.CONFLICT_ZONE,
                    NodeKind.STOP: ResourceKind.BAY,
                    NodeKind.STATION: ResourceKind.PLATFORM,
                }.get(nodes[nid].kind, ResourceKind.THROUGH_TRACK)
                sep = inst.rules.intergreen_s if kind == ResourceKind.CONFLICT_ZONE else inst.rules.default_platform_separation_s
                r = Resource(id=f"{nid}.auto", kind=kind, node_id=nid, separation_s=sep)
                resources[r.id] = r
                lst.append(r.id)
        vtypes = {t.id: t for t in inst.vehicle_types}
        vehicles = {v.id: v for v in inst.vehicles}
        legs: dict[str, list[Leg]] = {}
        for v in inst.vehicles:
            vl = []
            for i in range(len(v.route) - 1):
                a, b = v.route[i].node_id, v.route[i + 1].node_id
                if a not in nodes or b not in nodes:
                    raise ValueError(f"vehicle {v.id}: route references unknown node")
                l = pair.get(frozenset((a, b)))
                if l is None:
                    raise ValueError(f"vehicle {v.id}: no link between {a} and {b}")
                vl.append(Leg(i, l.id, 1 if l.u == a else -1, running_time(vtypes[v.type_id], l)))
            legs[v.id] = vl
        return InstanceIndex(nodes, links, pair, resources, node_res, vtypes, vehicles, legs,
                             [v.id for v in inst.vehicles])

    @property
    def n_platform_slots(self) -> int:
        return sum(len(self.vehicles[v].route) for v in self.vehicle_order)
