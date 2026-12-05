import pytest

from app.benchmark.report import render_report
from app.benchmark.runner import BenchmarkConfig, run_benchmark
from app.benchmark.stats import summarize, wilcoxon_table
from app.scheduling.problem import SchedulingProblem
from app.scheduling.railway import RailwayAdapter, time_distance_series
from app.scheduling.urban import UrbanAdapter, headway_series
from app.simulation.engine import ScheduleSimulator
from app.simulation.perturbation import PerturbationModel


def test_zero_noise_simulation_equals_plan(any_small):
    p = SchedulingProblem(any_small)
    s = p.decode(p.fcfs_keys)
    r = ScheduleSimulator(any_small, s).run(1, 1, PerturbationModel(dist="none"))
    assert r.metrics["mean_weighted_delay_s"] == pytest.approx(p.evaluator.time.evaluate(s).weighted_delay_s)
    assert r.metrics["mean_safety_interventions"] == 0


def test_simulation_noise_and_determinism(railway_small):
    p = SchedulingProblem(railway_small)
    s = p.decode(p.fcfs_keys)
    sim = ScheduleSimulator(railway_small, s)
    a, b = sim.run(5, 3), sim.run(5, 3)
    assert a.metrics == b.metrics
    assert a.metrics["mean_weighted_delay_s"] >= p.evaluator.time.evaluate(s).weighted_delay_s - 1e-6
    assert a.metric_basis == "simulated" and a.trace


def test_mode_adapters(railway_small, urban_small):
    pr, pu = SchedulingProblem(railway_small), SchedulingProblem(urban_small)
    sr, su = pr.decode(pr.fcfs_keys), pu.decode(pu.fcfs_keys)
    k = RailwayAdapter(railway_small).kpis(sr)
    assert "single_track_occupied_s" in k and k["n_violations"] == 0
    td = time_distance_series(sr, railway_small)
    assert len(td["series"]) == len(railway_small.vehicles)
    ku = UrbanAdapter(urban_small).kpis(su)
    assert "headway_cv" in ku and ku["n_violations"] == 0
    assert headway_series(su, urban_small)
    assert RailwayAdapter(railway_small).describe_rules()["single_track_links"]
    assert UrbanAdapter(urban_small).describe_rules()["conflict_zones"]
    with pytest.raises(ValueError):
        RailwayAdapter(urban_small)


def test_benchmark_runner_and_report(railway_small, tmp_path):
    cfg = BenchmarkConfig(algorithms=["fcfs", "ga", "dhho"], repetitions=3, max_evals=300)
    rows = run_benchmark([railway_small], cfg)
    assert len(rows) == 9
    assert all(r["n_violations"] == 0 and r["safety_compliance_pct"] == 100.0 for r in rows)
    assert all(r["evals"] <= 330 for r in rows)
    summ = summarize(rows)
    assert set(summ.algorithm) == {"fcfs", "ga", "dhho"}
    st = wilcoxon_table(rows)
    assert set(st.versus) == {"fcfs", "ga"}
    path = render_report(rows, tmp_path, "test")
    assert path.exists() and (tmp_path / "summary.csv").exists() and list((tmp_path / "figures").glob("*.png"))
    again = run_benchmark([railway_small], cfg)
    assert [r["f_time"] for r in again] == [r["f_time"] for r in rows]  # reproducible
