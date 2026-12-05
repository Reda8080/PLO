"""python -m app.benchmark.cli --config experiments/configs/quick.yaml"""

from __future__ import annotations

import argparse
import time
from pathlib import Path

import yaml

from app.benchmark.report import render_report
from app.benchmark.runner import BenchmarkConfig, run_benchmark
from app.datasets.generator import GeneratorParams, generate
from app.datasets.importers import load_json, to_instance
from app.scheduling.objectives import ObjectiveConfig


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    cfg = yaml.safe_load(Path(args.config).read_text())
    instances = []
    for d in cfg["datasets"]:
        ds = load_json(d["file"]) if "file" in d else generate(GeneratorParams(**d["generate"]))
        instances.append(to_instance(ds, ds.name)[0])
    bc = BenchmarkConfig(algorithms=cfg["algorithms"], repetitions=cfg.get("repetitions", 30),
                         max_evals=cfg.get("max_evals", 6000), base_seed=cfg.get("base_seed", 1000),
                         objectives=ObjectiveConfig(), algorithm_params=cfg.get("algorithm_params", {}))
    t0 = time.time()
    rows = run_benchmark(instances, bc, progress=lambda d, t, r: print(f"[{d}/{t}] {r['dataset']} {r['algorithm']} "
                                                                          f"seed={r['seed']} f1={r['f_time']:.1f}"))
    out = Path(args.out or f"experiments/results/{time.strftime('%Y%m%d-%H%M%S')}")
    path = render_report(rows, out, cfg.get("title", "Benchmark report"))
    print(f"done in {time.time() - t0:.1f}s -> {path}")


if __name__ == "__main__":
    main()
