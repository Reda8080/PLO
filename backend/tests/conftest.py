from __future__ import annotations

from pathlib import Path

import pytest

from app.datasets.generator import GeneratorParams, generate
from app.datasets.importers import load_json, to_instance

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = ROOT / "data" / "samples"

FAST = {"population": 12, "iterations": 40, "max_evals": 600, "time_limit_s": 60}


def gen(mode: str, size: str = "small", perturbation: str = "medium", seed: int = 3, n: int | None = None):
    return to_instance(generate(GeneratorParams(mode=mode, size=size, perturbation=perturbation, seed=seed, n_vehicles=n)))[0]


@pytest.fixture(scope="session")
def railway_small():
    return to_instance(load_json(SAMPLES / "railway_small.json"), "railway_small")[0]


@pytest.fixture(scope="session")
def urban_small():
    return to_instance(load_json(SAMPLES / "urban_small.json"), "urban_small")[0]


@pytest.fixture(scope="session")
def railway_tiny():
    return to_instance(load_json(SAMPLES / "railway_tiny_milp.json"), "railway_tiny")[0]


@pytest.fixture(scope="session", params=["railway", "urban"])
def any_small(request, railway_small, urban_small):
    return railway_small if request.param == "railway" else urban_small
