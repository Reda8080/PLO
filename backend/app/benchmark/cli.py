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

REPO = Path(__file__).resolve().parents[3]


def _resolve(p: str | Path) -> Path:
    """Paths in configs are relative to the repository root unless they exist relative to the cwd."""
    p = Path(p)
    return p if p.is_absolute() or p.exists() else REPO / p



def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    cfg = yaml.safe_load(_resolve(args.config).read_text(encoding="utf-8"))
    instances = []
    for d in cfg["datasets"]:
        ds = load_json(_resolve(d["file"])) if "file" in d else generate(GeneratorParams(**d["generate"]))
        instances.append(to_instance(ds, ds.name)[0])
    bc = BenchmarkConfig(algorithms=cfg["algorithms"], repetitions=cfg.get("repetitions", 30),
                         max_evals=cfg.get("max_evals", 6000), base_seed=cfg.get("base_seed", 1000),
                         objectives=ObjectiveConfig(), algorithm_params=cfg.get("algorithm_params", {}))
    t0 = time.time()
    rows = run_benchmark(instances, bc, progress=lambda d, t, r: print(f"[{d}/{t}] {r['dataset']} {r['algorithm']} "
                                                                          f"seed={r['seed']} f1={r['f_time']:.1f}"))
    out = Path(args.out) if args.out else REPO / "experiments" / "results" / time.strftime("%Y%m%d-%H%M%S")
    path = render_report(rows, out, cfg.get("title", "Benchmark report"))
    print(f"done in {time.time() - t0:.1f}s -> {path}")


if __name__ == "__main__":
    main()
