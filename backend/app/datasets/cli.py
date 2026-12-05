"""python -m app.datasets.cli generate --mode railway --size small --seed 42 -o data/samples/railway_small.json"""

from __future__ import annotations

import argparse
from pathlib import Path

from app.datasets.exporters import dump_csv_bundle, dump_json
from app.datasets.generator import GeneratorParams, generate


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate")
    g.add_argument("--mode", choices=["railway", "urban"], required=True)
    g.add_argument("--size", choices=["tiny", "small", "medium", "large"], default="small")
    g.add_argument("--n-vehicles", type=int, default=None)
    g.add_argument("--perturbation", choices=["none", "low", "medium", "high"], default="low")
    g.add_argument("--seed", type=int, default=42)
    g.add_argument("--name", default=None)
    g.add_argument("-o", "--out", required=True)
    g.add_argument("--csv", default=None, help="also write a CSV bundle (zip) to this path")
    a = ap.parse_args()
    ds = generate(GeneratorParams(mode=a.mode, size=a.size, n_vehicles=a.n_vehicles, perturbation=a.perturbation,
                                  seed=a.seed, name=a.name))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(dump_json(ds), encoding="utf-8")
    if a.csv:
        Path(a.csv).write_bytes(dump_csv_bundle(ds))
    print(f"wrote {a.out}: {len(ds.vehicles)} vehicles, {len(ds.network.nodes)} nodes")


if __name__ == "__main__":
    main()
