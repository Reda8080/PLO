"""Benchmark runner: datasets x algorithms x repetitions with an equal evaluation budget (Phase 15)."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass, field

from app import __version__
from app.core.instance import Instance
from app.optimization import registry
from app.optimization.pareto import hypervolume
from app.scheduling.metrics import compute_metrics
from app.scheduling.objectives import ObjectiveConfig
from app.scheduling.problem import SchedulingProblem


@dataclass
class BenchmarkConfig:
    algorithms: list[str]
    repetitions: int = 30
    max_evals: int = 6000
    base_seed: int = 1000
    objectives: ObjectiveConfig = field(default_factory=ObjectiveConfig)
    algorithm_params: dict[str, dict] = field(default_factory=dict)


def dataset_hash(instance: Instance) -> str:
    payload = json.dumps([instance.name, [v.id for v in instance.vehicles],
                          [(v.release_s, len(v.route)) for v in instance.vehicles]], sort_keys=True)
    return hashlib.sha1(payload.encode()).hexdigest()[:12]


def run_one(instance: Instance, algorithm: str, seed: int, cfg: BenchmarkConfig) -> dict:
    problem = SchedulingProblem(instance, cfg.objectives)
    params = dict(cfg.algorithm_params.get(algorithm, {}))
    if algorithm != "fcfs":
        params.setdefault("max_evals", cfg.max_evals)
        params.setdefault("iterations", 5000)
        params.setdefault("time_limit_s", 600)
    opt, p = registry.build(algorithm, params)
    res = opt.run(problem, p, seed=seed)
    sched = problem.decode(res.best_x)
    allf = problem.evaluator.all_objectives(sched)
    m = compute_metrics(sched, instance)
    hv = None
    if len(problem.objective_names) > 1:
        import numpy as np
        norm = np.where(np.abs(problem.reference) > 1e-9, np.abs(problem.reference), 1.0)
        F = np.array([f for _, f in res.archive]) / norm
        hv = float(hypervolume(F, np.full(F.shape[1], 1.1)))
    util = m["resource_utilization"]
    return {
        "dataset": instance.name, "dataset_hash": dataset_hash(instance), "algorithm": algorithm, "seed": seed,
        "f_time": allf["time"], "f_safety": allf["safety"], "f_security": allf["security"],
        "scalar": res.best_scalar, "total_weighted_delay_s": m["total_weighted_delay_s"],
        "avg_delay_s": m["avg_delay_s"], "max_delay_s": m["max_delay_s"], "n_delayed": m["n_delayed"],
        "punctuality_pct": m["punctuality_pct"], "runtime_s": res.runtime_s, "evals": res.evals,
        "utilization_mean": round(sum(v for k, v in util.items() if k.endswith("_mean")) /
                                  max(1, sum(k.endswith("_mean") for k in util)), 4),
        "utilization": util,
        "safety_compliance_pct": m["safety_compliance_pct"], "n_violations": m["n_violations"],
        "hypervolume": hv, "front_size": len(res.archive), "engine_version": __version__,
        "convergence": [h.best_scalar for h in res.history],
    }


def run_benchmark(instances: list[Instance], cfg: BenchmarkConfig,
                  progress: Callable[[int, int, dict], None] | None = None, cancel=None) -> list[dict]:
    rows: list[dict] = []
    total = len(instances) * len(cfg.algorithms) * cfg.repetitions
    done = 0
    for inst in instances:
        for rep in range(cfg.repetitions):
            seed = cfg.base_seed + rep
            for alg in cfg.algorithms:
                if cancel is not None and cancel.cancelled:
                    return rows
                if alg == "fcfs" and rep > 0:
                    row = dict(next(r for r in rows if r["algorithm"] == "fcfs" and r["dataset"] == inst.name))
                    row["seed"] = seed
                else:
                    row = run_one(inst, alg, seed, cfg)
                rows.append(row)
                done += 1
                if progress:
                    progress(done, total, row)
    return rows
