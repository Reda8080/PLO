#!/usr/bin/env python
"""Reproducibility check (AC-14): every algorithm, run twice with the same seed,
must give bit-identical objective vectors and convergence histories."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.datasets.importers import load_json, to_instance  # noqa: E402
from app.optimization import registry  # noqa: E402
from app.scheduling.objectives import ObjectiveConfig, ObjectiveTerm  # noqa: E402
from app.scheduling.problem import SchedulingProblem  # noqa: E402

MO = ObjectiveConfig(ObjectiveTerm(), ObjectiveTerm(), ObjectiveTerm(), "pareto")


def fingerprint(inst, alg: str, seed: int):
    prob = SchedulingProblem(inst, MO if alg == "mohho" else None)
    opt, p = registry.build(alg, {} if alg == "fcfs" else {"population": 12, "iterations": 25})
    r = opt.run(prob, p, seed=seed)
    return [round(float(v), 9) for v in r.best_f], [h.best_scalar for h in r.history], len(r.archive)


def main() -> int:
    ok = True
    for sample in ("railway_small.json", "urban_small.json"):
        inst, _ = to_instance(load_json(json.loads((ROOT / "data/samples" / sample).read_text())), sample)
        for alg in ("fcfs", "hho", "dhho", "mohho", "ga"):
            same = fingerprint(inst, alg, 123) == fingerprint(inst, alg, 123)
            ok &= same
            print(f"{sample:22s} {alg:6s} {'OK' if same else 'MISMATCH'}")
    print("REPRODUCIBLE" if ok else "NOT REPRODUCIBLE")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
