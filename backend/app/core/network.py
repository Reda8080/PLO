from __future__ import annotations

from dataclasses import dataclass, field

from app.core.enums import Mode, NodeKind, ResourceKind


@dataclass(frozen=True)
class Node:
    id: str
    name: str
    kind: NodeKind
    x: float = 0.0
    y: float = 0.0
    security_risk: float = 0.0
    crowd_threshold: int | None = None


@dataclass(frozen=True)
class Link:
    """Directed-usable connection between two nodes (usable in both directions)."""

    id: str
    u: str
    v: str
    length_m: float
    single_track: bool = False
    capacity: int = 4
    headway_s: float = 120.0
    clearance_s: float = 60.0
    safety_risk: float = 0.2
    security_risk: float = 0.0

    def __post_init__(self) -> None:
        if self.length_m <= 0:
            raise ValueError(f"link {self.id}: length must be > 0")
        if self.capacity < 1:
            raise ValueError(f"link {self.id}: capacity must be >= 1")
        if self.u == self.v:
            raise ValueError(f"link {self.id}: self-loop")


@dataclass(frozen=True)
class Resource:
    """Node-bound occupation resource (platform, bay, conflict zone, through track)."""

    id: str
    kind: ResourceKind
    node_id: str
    capacity: int = 1
    separation_s: float = 60.0
    safety_risk: float = 0.2
    security_risk: float = 0.0


@dataclass(frozen=True)
class Network:
    mode: Mode
    nodes: tuple[Node, ...]
    links: tuple[Link, ...]
    resources: tuple[Resource, ...] = field(default_factory=tuple)

    def __post_init__(self) -> None:
        ids = {n.id for n in self.nodes}
        if len(ids) != len(self.nodes):
            raise ValueError("duplicate node id")
        for l in self.links:
            if l.u not in ids or l.v not in ids:
                raise ValueError(f"link {l.id} references unknown node")
        for r in self.resources:
            if r.node_id not in ids:
                raise ValueError(f"resource {r.id} references unknown node {r.node_id}")

    def node(self, node_id: str) -> Node:
        for n in self.nodes:
            if n.id == node_id:
                return n
        raise KeyError(node_id)
