"""Realistic scenarios: dataset file -> instance -> optimize -> validate -> simulate -> export."""
import json

import pytest

from app.datasets.exporters import dump_json
from app.datasets.importers import load_json, to_instance
from app.optimization import registry
from app.safety.validator import ScheduleValidator
from app.scheduling.metrics import compute_metrics
from app.scheduling.objectives import ObjectiveConfig, ObjectiveTerm
from app.scheduling.problem import SchedulingProblem
from app.simulation.engine import ScheduleSimulator
from tests.conftest import SAMPLES


@pytest.mark.parametrize("sample", ["railway_regional_line.json", "urban_corridor.json"])
def test_realistic_scenario_pipeline(sample):
    ds = load_json(json.loads((SAMPLES / sample).read_text()))
    inst, _ = to_instance(ds, sample)
    prob = SchedulingProblem(inst)
    fcfs = prob.decode(prob.fcfs_keys)
    opt, p = registry.build("dhho", {"population": 12, "iterations": 40, "max_evals": 800})
    r = opt.run(prob, p, seed=11)
    best = prob.decode(r.best_x)
    assert ScheduleValidator(inst).validate(best) == []
    m_best, m_fcfs = compute_metrics(best, inst), compute_metrics(fcfs, inst)
    assert m_best["total_weighted_delay_s"] <= m_fcfs["total_weighted_delay_s"] + 1e-6
    assert m_best["safety_compliance_pct"] == 100.0
    sim = ScheduleSimulator(inst, best).run(10, 1)
    assert sim.metrics["mean_weighted_delay_s"] >= 0
    # round trip through the dataset format keeps the instance identical
    inst2, _ = to_instance(load_json(dump_json(ds)), sample)
    assert SchedulingProblem(inst2).decode(r.best_x).entries == best.entries


def test_safety_never_traded_for_time(railway_small):
    """Even with zero safety weight the optimum contains no hard-constraint violation."""
    cfg = ObjectiveConfig(ObjectiveTerm(weight=1.0), ObjectiveTerm(enabled=False), ObjectiveTerm(enabled=False))
    prob = SchedulingProblem(railway_small, cfg)
    for alg in ("hho", "dhho", "ga"):
        opt, p = registry.build(alg, {"population": 10, "iterations": 30})
        r = opt.run(prob, p, seed=5)
        assert ScheduleValidator(railway_small).validate(prob.decode(r.best_x)) == []
