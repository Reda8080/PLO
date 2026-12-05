from dataclasses import replace

import numpy as np
import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from app.core.enums import Mode, NodeKind, ResourceKind
from app.core.instance import Instance
from app.core.network import Link, Network, Node, Resource
from app.core.schedule import Schedule, ScheduleEntry
from app.core.vehicle import RouteStop, Vehicle, VehicleType
from app.safety.indicators import compute_safety_indicators
from app.safety.repair import RepairOperator, apply_policy
from app.safety.risk import SafetyRiskModel, SecurityRiskModel
from app.safety.validator import ScheduleValidator
from app.scheduling.decoder import SerialScheduleDecoder, fcfs_permutation
from app.scheduling.metrics import compute_metrics
from app.scheduling.objectives import TimeObjective
from app.scheduling.problem import SchedulingProblem
from app.scheduling.resources import LinkTimetable, NodeTimetable


# ----------------------------------------------------------- hand-built instance
@pytest.fixture(scope="module")
def mini():
    nodes = (Node("A", "A", NodeKind.STATION, security_risk=0.5), Node("B", "B", NodeKind.INTERSECTION),
             Node("C", "C", NodeKind.STATION))
    links = (Link("AB", "A", "B", 1000, single_track=True, capacity=1, headway_s=60, clearance_s=30),
             Link("BC", "B", "C", 1000, single_track=False, capacity=1, headway_s=0))
    res = (Resource("A.P1", ResourceKind.PLATFORM, "A", separation_s=60),
           Resource("B.CZ", ResourceKind.CONFLICT_ZONE, "B", separation_s=5),
           Resource("C.P1", ResourceKind.PLATFORM, "C", separation_s=60),
           Resource("C.P2", ResourceKind.PLATFORM, "C", separation_s=60))
    t = VehicleType("T", "t", 10.0, 2.0)
    fwd = (RouteStop("A", None, 0), RouteStop("B", None, None, 0, False), RouteStop("C", 200, None))
    v1 = Vehicle("v1", "T", fwd, 0, 100)
    v2 = Vehicle("v2", "T", (RouteStop("A", None, 300), fwd[1], RouteStop("C", 500, None)), 300, 50)
    v3 = Vehicle("v3", "T", (RouteStop("C", None, 700), fwd[1], RouteStop("A", 900, None)), 0, 10)
    net = Network(Mode.URBAN, nodes, links, res)
    return Instance("mini", "mini", Mode.URBAN, net, (t,), (v1, v2, v3))


def E(v, k, node, res, a, d, link, delay=0.0):
    return ScheduleEntry(v, k, node, res, a, d, link, delay)


def base_entries():
    return [
        E("v1", 0, "A", "A.P1", 0, 0, "AB"), E("v1", 1, "B", "B.CZ", 100, 100, "BC"), E("v1", 2, "C", "C.P1", 200, 200, None),
        E("v2", 0, "A", "A.P1", 300, 300, "AB"), E("v2", 1, "B", "B.CZ", 400, 400, "BC"), E("v2", 2, "C", "C.P2", 500, 500, None),
        E("v3", 0, "C", "C.P1", 700, 700, "BC"), E("v3", 1, "B", "B.CZ", 800, 800, "AB"), E("v3", 2, "A", "A.P1", 900, 900, None),
    ]


def sched_with(changes: dict):
    ents = base_entries()
    out = []
    for e in ents:
        key = (e.vehicle_id, e.stop_index)
        out.append(replace(e, **changes[key]) if key in changes else e)
    return Schedule("mini", out)


def test_base_schedule_is_valid(mini):
    assert ScheduleValidator(mini).validate(Schedule("mini", base_entries())) == []


def test_decoder_reproduces_feasible(mini):
    s = SerialScheduleDecoder(mini).decode(fcfs_permutation(mini))
    assert ScheduleValidator(mini).validate(s) == []


INJECTIONS = {
    "HC-1": {("v2", 0): {"arrival_s": 250, "departure_s": 250}, ("v2", 1): {"arrival_s": 350, "departure_s": 350},
             ("v2", 2): {"arrival_s": 450, "departure_s": 450}},
    "HC-2": {("v1", 1): {"arrival_s": 50, "departure_s": 100}},
    "HC-3": {("v1", 2): {"arrival_s": 200, "departure_s": 200}, ("v1", 1): {"departure_s": 90}},
    "HC-4": {("v2", 0): {"arrival_s": 30, "departure_s": 30}, ("v2", 1): {"arrival_s": 130, "departure_s": 400}},
    "HC-5": {("v3", 1): {"arrival_s": 350, "departure_s": 350}, ("v3", 2): {"arrival_s": 450, "departure_s": 450},
             ("v3", 0): {"arrival_s": 250, "departure_s": 250}},
    "HC-6": {("v2", 2): {"resource_id": "C.P1", "arrival_s": 500, "departure_s": 760}},
    "HC-7": {("v1", 2): {"resource_id": "A.P1"}},
    "HC-8": {("v2", 1): {"arrival_s": 400, "departure_s": 150}, },
    "HC-9": {("v3", 0): {"arrival_s": 3, "departure_s": 3}, ("v3", 1): {"arrival_s": 103, "departure_s": 103},
             ("v3", 2): {"arrival_s": 203, "departure_s": 203}},
    "HC-10": {("v1", 1): {"arrival_s": 500, "departure_s": 500}, ("v1", 2): {"arrival_s": 600, "departure_s": 600},
              ("v2", 0): {"arrival_s": 100, "departure_s": 100}, ("v2", 1): {"arrival_s": 200, "departure_s": 200},
              ("v2", 2): {"arrival_s": 300, "departure_s": 300}},
}


@pytest.mark.parametrize("code", sorted(INJECTIONS))
def test_validator_detects_each_hc(mini, code):
    changes = INJECTIONS[code]
    if code == "HC-8":  # v2 enters BC at 150 while v1 occupies it [100, 200] (headway 0, capacity 1)
        changes = {("v2", 0): {"arrival_s": 50, "departure_s": 50}, ("v2", 1): {"arrival_s": 150, "departure_s": 150},
                   ("v2", 2): {"arrival_s": 250, "departure_s": 250}}
    viol = ScheduleValidator(mini).validate(sched_with(changes))
    assert code in {v.code for v in viol}, [v.message for v in viol]


def test_repair_fixes_injected_conflicts(mini):
    bad = sched_with(INJECTIONS["HC-6"])
    assert ScheduleValidator(mini).validate(bad)
    fixed, viol, repaired = apply_policy(bad, mini, "repair")
    assert fixed is not None and viol == [] and repaired
    assert ScheduleValidator(mini).validate(RepairOperator(mini).repair(bad)) == []


def test_reject_policy(mini):
    fixed, viol, _ = apply_policy(sched_with(INJECTIONS["HC-4"]), mini, "reject")
    assert fixed is None and viol


def test_valid_schedule_passes_policy_untouched(mini):
    s = Schedule("mini", base_entries())
    out, viol, repaired = apply_policy(s, mini)
    assert out is s and not viol and not repaired


# ----------------------------------------------------------- safety-by-construction (property)
@settings(max_examples=120, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])
@given(seed=st.integers(0, 10_000))
def test_decoder_always_feasible(any_small, seed):
    p = SchedulingProblem(any_small)
    x = np.random.default_rng(seed).random(p.dim)
    s = p.decode(x)
    assert ScheduleValidator(any_small).validate(s) == []
    assert len(s.entries) == sum(len(v.route) for v in any_small.vehicles)


@settings(max_examples=40, deadline=None)
@given(seed=st.integers(0, 10_000))
def test_decoder_feasible_on_medium_with_branch(seed):
    from tests.conftest import gen
    inst = _MED.get("r") or _MED.setdefault("r", gen("railway", "medium", "high", 4))
    p = SchedulingProblem(inst)
    assert ScheduleValidator(inst).validate(p.decode(np.random.default_rng(seed).random(p.dim))) == []


_MED: dict = {}


def test_decoder_deterministic(railway_small):
    p = SchedulingProblem(railway_small)
    x = np.random.default_rng(1).random(p.dim)
    d = SerialScheduleDecoder(railway_small)
    dk = p.encoding.decode(x)
    a = d.decode(dk.permutation, dk.buffers_s, dk.platform_prefs)
    b = d.decode(dk.permutation, dk.buffers_s, dk.platform_prefs)
    assert a.entries == b.entries


# ----------------------------------------------------------- resource timetables
def test_node_timetable_separation():
    n = NodeTimetable(60)
    n.reserve(100, 200, "a")
    assert not n.is_free(250, 300)
    assert n.is_free(260, 300)
    assert n.is_free(0, 40)
    assert n.earliest_window(150, 10) == 260


def test_link_timetable_rules():
    single = LinkTimetable(headway_s=60, clearance_s=30, single_track=True, capacity=5)
    single.reserve(0, 100, 1, "a")
    assert single.earliest_entry(10, 100, 1) == 60   # same-direction headway on entry & exit
    assert single.earliest_entry(10, 100, -1) == 130  # opposing: after exit + clearance
    double = LinkTimetable(60, 30, False, 1)
    double.reserve(0, 100, 1, "a")
    assert double.earliest_entry(10, 100, -1) == 10   # other direction independent
    cap = LinkTimetable(0, 0, False, 2)
    cap.reserve(0, 100, 1, "a")
    cap.reserve(10, 110, 1, "b")
    assert cap.earliest_entry(20, 100, 1) >= 100      # capacity 2 reached


# ----------------------------------------------------------- objectives & risk
def test_time_objective_hand_computed(mini):
    ents = base_entries()
    ents[5] = replace(ents[5], arrival_s=560, departure_s=560, delay_s=60)  # v2 arrives 60 s late
    s = Schedule("mini", ents)
    tb = TimeObjective(mini).evaluate(s)
    assert tb.weighted_delay_s == pytest.approx(120.0)  # weight 2 * 60
    assert tb.waiting_s == 0.0


def test_safety_risk_decreases_with_buffer(mini):
    tight = Schedule("mini", base_entries())
    loose_entries = [replace(e, arrival_s=e.arrival_s + (1000 if e.vehicle_id == "v2" else 0),
                             departure_s=e.departure_s + (1000 if e.vehicle_id == "v2" else 0)) for e in base_entries()]
    m = SafetyRiskModel(mini)
    assert m.evaluate(Schedule("mini", loose_entries))["f_safety"] <= m.evaluate(tight)["f_safety"]


def test_security_risk_zero_without_risk_scores(railway_small):
    from dataclasses import replace as rp

    from app.core.network import Network
    net = railway_small.network
    zero = Network(net.mode, tuple(rp(n, security_risk=0.0) for n in net.nodes),
                   tuple(rp(l, security_risk=0.0) for l in net.links),
                   tuple(rp(r, security_risk=0.0) for r in net.resources))
    inst = rp(railway_small, network=zero)
    inst.__dict__.pop("index", None)
    s = SchedulingProblem(inst).decode(SchedulingProblem(inst).fcfs_keys)
    assert SecurityRiskModel(inst).evaluate(s)["f_security"] == 0.0


def test_metrics_and_indicators(any_small):
    p = SchedulingProblem(any_small)
    s = p.decode(p.fcfs_keys)
    m = compute_metrics(s, any_small)
    assert m["safety_compliance_pct"] == 100.0 and m["n_violations"] == 0
    assert 0 <= m["punctuality_pct"] <= 100
    assert all(0 <= v <= 1 for v in m["resource_utilization"].values())
    ind = compute_safety_indicators(s, any_small)
    assert ind["feasible"] and ind["metric_basis"] == "model-based"
