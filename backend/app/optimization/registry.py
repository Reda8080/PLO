"""Algorithm registry: one place to declare optimizers, their parameter models and kinds."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class AlgorithmInfo:
    name: str
    label: str
    kind: str  # single | multi | baseline
    description: str
    cls: Any
    params_model: Any


_REGISTRY: dict[str, AlgorithmInfo] = {}


def register(info: AlgorithmInfo) -> None:
    _REGISTRY[info.name] = info


def _load() -> None:
    if _REGISTRY:
        return
    from app.benchmark.baselines.fcfs import FCFSParams, FCFSScheduler
    from app.benchmark.baselines.ga import GAParams, SimpleGA
    from app.optimization.dhho import DHHOParams, DiscreteHarrisHawksOptimizer
    from app.optimization.hho import HarrisHawksOptimizer, HHOParams
    from app.optimization.mohho import MOHHOParams, MultiObjectiveHHO

    register(AlgorithmInfo("dhho", "Discrete HHO", "single",
                           "HHO on random keys + delay-guided discrete moves (weighted / epsilon objectives)",
                           DiscreteHarrisHawksOptimizer, DHHOParams))
    register(AlgorithmInfo("mohho", "Multi-Objective HHO", "multi",
                           "Discrete HHO with an external Pareto archive (time / safety / security)",
                           MultiObjectiveHHO, MOHHOParams))
    register(AlgorithmInfo("hho", "Standard HHO", "baseline",
                           "Canonical continuous HHO on random keys, no discrete moves", HarrisHawksOptimizer, HHOParams))
    register(AlgorithmInfo("ga", "Genetic Algorithm", "baseline",
                           "Permutation GA: OX crossover, swap/insert mutation, tournament, elitism", SimpleGA, GAParams))
    register(AlgorithmInfo("fcfs", "First-Come First-Served", "baseline",
                           "Vehicles scheduled in order of readiness with first-fit platforms", FCFSScheduler, FCFSParams))


def get(name: str) -> AlgorithmInfo:
    _load()
    if name not in _REGISTRY:
        raise KeyError(name)
    return _REGISTRY[name]


def list_algorithms() -> list[AlgorithmInfo]:
    _load()
    return list(_REGISTRY.values())


def params_schema(name: str) -> dict:
    return get(name).params_model.model_json_schema()


def build(name: str, params: dict | None):
    info = get(name)
    return info.cls(), info.params_model(**(params or {}))
