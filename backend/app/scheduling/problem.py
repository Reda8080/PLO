"""SchedulingProblem: bridges random-key optimizers and the scheduling engine (ProblemAdapter)."""

from __future__ import annotations

from collections import OrderedDict

import numpy as np

from app.core.instance import Instance
from app.core.schedule import Schedule
from app.optimization.encoding import RandomKeyEncoding
from app.scheduling.decoder import SerialScheduleDecoder, fcfs_permutation
from app.scheduling.objectives import ObjectiveConfig, ObjectiveEvaluator, scalarize


class SchedulingProblem:
    lb = 0.0
    ub = 1.0

    def __init__(self, instance: Instance, config: ObjectiveConfig | None = None, cache_size: int = 20000) -> None:
        self.inst = instance
        self.config = config or ObjectiveConfig()
        self.decoder = SerialScheduleDecoder(instance)
        self.encoding = RandomKeyEncoding(len(instance.vehicles), self.decoder.slots(), instance.rules.max_buffer_s)
        self.evaluator = ObjectiveEvaluator(instance, self.config)
        self.dim = self.encoding.dim
        self.objective_names = self.config.enabled
        self.n_objectives = len(self.objective_names)
        self._cache: OrderedDict[tuple, tuple[np.ndarray, Schedule]] = OrderedDict()
        self._cache_size = cache_size
        self.evals = 0  # number of objective evaluations requested (budget accounting)
        self.fcfs_keys = self.encoding.permutation_to_keys(fcfs_permutation(instance))
        self.reference = self._evaluate_full(self.fcfs_keys)[0]
        self.evals = 0

    # ---- ProblemAdapter --------------------------------------------------
    def decode(self, x: np.ndarray) -> Schedule:
        return self._evaluate_full(x)[1]

    def evaluate(self, x: np.ndarray) -> np.ndarray:
        self.evals += 1
        return self._evaluate_full(x)[0]

    def scalar(self, f: np.ndarray) -> float:
        return scalarize(f, self.config, self.reference)

    def _evaluate_full(self, x: np.ndarray) -> tuple[np.ndarray, Schedule]:
        sig = self.encoding.signature(x)
        hit = self._cache.get(sig)
        if hit is not None:
            self._cache.move_to_end(sig)
            return hit
        d = self.encoding.decode(x)
        sched = self.decoder.decode(d.permutation, d.buffers_s, d.platform_prefs)
        f = self.evaluator.vector(sched)
        self._cache[sig] = (f, sched)
        if len(self._cache) > self._cache_size:
            self._cache.popitem(last=False)
        return f, sched

    # ---- discrete neighbourhood (DHHO) ----------------------------------
    def neighbours(self, x: np.ndarray, rng: np.random.Generator, k: int, moves: list[str]) -> list[np.ndarray]:
        from app.optimization.operators import delay_guided_neighbours

        sched = self.decode(x)
        return delay_guided_neighbours(x, sched, self.encoding, self.inst.index.vehicle_order, rng, k, moves)
