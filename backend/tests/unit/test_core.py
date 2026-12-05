import pytest

from app.core.enums import Mode, NodeKind
from app.core.graph import to_networkx, validate_route
from app.core.instance import Instance
from app.core.network import Link, Network, Node
from app.core.rng import make_rng
from app.core.timeutil import fmt_time, parse_time
from app.core.vehicle import RouteStop, Vehicle, VehicleType


def _net(single=False):
    nodes = (Node("A", "A", NodeKind.STATION), Node("B", "B", NodeKind.STATION), Node("C", "C", NodeKind.STATION))
    links = (Link("AB", "A", "B", 4000, single), Link("BC", "B", "C", 6000))
    return Network(Mode.RAILWAY, nodes, links)


def test_parse_time_roundtrip():
    assert parse_time("01:02:03") == 3723
    assert parse_time("10:30") == 37800
    assert parse_time(12) == 12.0
    assert parse_time(None) is None
    assert fmt_time(3723) == "01:02:03"


def test_invalid_link_and_node():
    with pytest.raises(ValueError):
        Link("x", "A", "B", -1)
    with pytest.raises(ValueError):
        Network(Mode.RAILWAY, (Node("A", "A", NodeKind.STATION),), (Link("AB", "A", "B", 10),))


def test_instance_index_and_running_time():
    t = VehicleType("T", "t", 40.0)
    v = Vehicle("v1", "T", (RouteStop("A", None, 0), RouteStop("B"), RouteStop("C")))
    inst = Instance("i", "i", Mode.RAILWAY, _net(), (t,), (v,))
    legs = inst.index.legs["v1"]
    assert [l.link_id for l in legs] == ["AB", "BC"]
    assert legs[0].running_time_s == 100 and legs[1].running_time_s == 150
    assert legs[0].direction == 1
    assert all(inst.index.node_resources[n] for n in "ABC")  # auto-created resources


def test_disconnected_route_rejected():
    t = VehicleType("T", "t", 40.0)
    v = Vehicle("v1", "T", (RouteStop("A"), RouteStop("C")))
    with pytest.raises(ValueError, match="no link"):
        Instance("i", "i", Mode.RAILWAY, _net(), (t,), (v,))


def test_validate_route_reports_time_errors():
    g = to_networkx(_net())
    errs = validate_route(g, [RouteStop("A", None, 100), RouteStop("B", 50, 60)])
    assert any("decrease" in e for e in errs)


def test_rng_reproducible():
    assert make_rng(5).random() == make_rng(5).random()
