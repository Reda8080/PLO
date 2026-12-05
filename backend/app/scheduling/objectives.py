"""Objective evaluation: f1 time, f2 safety risk, f3 security risk (all minimised)."""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from app.core.instance import Instance
from app.core.schedule import Schedule
from app.safety.risk import SafetyRiskModel, SecurityRiskModel

OBJECTIVE_NAMES = ("time", "safety", "security")


@dataclass(frozen=True)
class TimeWeights:
    delay: float = 1.0
    waiting: float = 0.2
    travel: float = 0.0


@dataclass(frozen=True)
class ObjectiveTerm:
    enabled: bool = True
    weight: float = 1.0
    epsilon: float | None = None


@dataclass(frozen=True)
class ObjectiveConfig:
    time: ObjectiveTerm = field(default_factory=ObjectiveTerm)
    safety: ObjectiveTerm = field(default_factory=lambda: ObjectiveTerm(enabled=False))
    security: ObjectiveTerm = field(default_factory=lambda: ObjectiveTerm(enabled=False))
    strategy: str = "weighted"  # pareto | weighted | epsilon
    time_weights: TimeWeights = field(default_factory=TimeWeights)

    @property
    def enabled(self) -> list[str]:
        out = [n for n in OBJECTIVE_NAMES if getattr(self, n).enabled]
        return out or ["time"]


@dataclass
class TimeBreakdown:
    weighted_delay_s: float
    waiting_s: float
    travel_s: float
    value: float


class TimeObjective:
    def __init__(self, instance: Instance, weights: TimeWeights | None = None) -> None:
        self.inst = instance
        self.idx = instance.index
        self.w = weights or TimeWeights()

    def evaluate(self, schedule: Schedule) -> TimeBreakdown:
        idx = self.idx
        wd = wait = travel = 0.0
        for vid, ents in schedule.by_vehicle().items():
            v = idx.vehicles[vid]
            w = idx.vtypes[v.type_id].priority_weight
            for k, e in enumerate(ents):
                wd += w * e.delay_s
                if 0 < k < len(ents) - 1:
                    s = v.route[k]
                    need = s.min_dwell_s
                    if s.commercial and s.planned_departure_s is not None:
                        need = max(need, s.planned_departure_s - e.arrival_s)
                    wait += max(0.0, e.departure_s - e.arrival_s - need)
            travel += ents[-1].arrival_s - ents[0].departure_s
        value = self.w.delay * wd + self.w.waiting * wait + self.w.travel * travel
        return TimeBreakdown(wd, wait, travel, value)


class ObjectiveEvaluator:
    def __init__(self, instance: Instance, config: ObjectiveConfig | None = None) -> None:
        self.inst = instance
        self.config = config or ObjectiveConfig()
        self.time = TimeObjective(instance, self.config.time_weights)
        self.safety = SafetyRiskModel(instance)
        self.security = SecurityRiskModel(instance)

    def all_objectives(self, schedule: Schedule) -> dict[str, float]:
        return {
            "time": self.time.evaluate(schedule).value,
            "safety": self.safety.evaluate(schedule)["f_safety"],
            "security": self.security.evaluate(schedule)["f_security"],
        }

    def vector(self, schedule: Schedule) -> np.ndarray:
        allf = self.all_objectives(schedule)
        return np.array([allf[n] for n in self.config.enabled], dtype=float)


def scalarize(f: np.ndarray, config: ObjectiveConfig, reference: np.ndarray) -> float:
    """Weighted or epsilon scalarisation in reference-normalised space (reference = FCFS objectives)."""
    names = config.enabled
    ref = np.where(np.abs(reference) > 1e-9, np.abs(reference), 1.0)
    fn = f / ref
    if len(names) == 1:
        return float(f[0])
    if config.strategy == "epsilon":
        base = fn[0]
        pen = 0.0
        for k, n in enumerate(names[1:], start=1):
            eps = getattr(config, n).epsilon
            if eps is not None:
                pen += max(0.0, f[k] - eps) / ref[k]
        return float(base + 10.0 * pen)
    w = np.array([getattr(config, n).weight for n in names])
    return float(np.dot(w, fn))
