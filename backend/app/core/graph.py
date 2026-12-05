from __future__ import annotations

import networkx as nx

from app.core.network import Network
from app.core.vehicle import RouteStop


def to_networkx(network: Network) -> nx.Graph:
    g = nx.Graph()
    for n in network.nodes:
        g.add_node(n.id, kind=str(n.kind), x=n.x, y=n.y, security_risk=n.security_risk)
    for l in network.links:
        g.add_edge(l.u, l.v, id=l.id, length=l.length_m, single_track=l.single_track)
    return g


def validate_route(graph: nx.Graph, route: tuple[RouteStop, ...] | list[RouteStop]) -> list[str]:
    errors: list[str] = []
    for i, s in enumerate(route):
        if s.node_id not in graph:
            errors.append(f"stop {i}: unknown node {s.node_id}")
    for i in range(len(route) - 1):
        a, b = route[i].node_id, route[i + 1].node_id
        if a in graph and b in graph and not graph.has_edge(a, b):
            errors.append(f"stops {i}->{i + 1}: no link between {a} and {b}")
    prev = None
    for i, s in enumerate(route):
        for t in (s.planned_arrival_s, s.planned_departure_s):
            if t is not None:
                if prev is not None and t < prev - 1e-6:
                    errors.append(f"stop {i}: planned times decrease")
                prev = t
        if s.planned_arrival_s is not None and s.planned_departure_s is not None:
            if s.planned_departure_s + 1e-6 < s.planned_arrival_s + s.min_dwell_s:
                errors.append(f"stop {i}: planned departure earlier than arrival + min dwell")
    return errors


def shortest_path_length(network: Network, a: str, b: str) -> float:
    return nx.shortest_path_length(to_networkx(network), a, b, weight="length")
