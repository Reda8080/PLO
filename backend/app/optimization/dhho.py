"""Discrete Harris Hawks Optimization for transportation scheduling (ADR-005).

HHO dynamics act on random keys (decoded into feasible schedules); the progressive rapid
dive is augmented with delay-guided discrete moves (swap / insert / block-reverse /
platform-flip / buffer), and an elite local search runs every `local_search_every` iterations.
"""

from __future__ import annotations

import numpy as np
from pydantic import Field

from app.optimization.hho import HarrisHawksOptimizer, HHOParams
from app.optimization.operators import MOVES


class DHHOParams(HHOParams):
    discrete_moves: list[str] = Field(default_factory=lambda: list(MOVES),
                                      description="Discrete neighbourhood moves used in rapid dives")
    neighbours_per_dive: int = Field(3, ge=1, le=20, description="Discrete neighbours evaluated per dive")
    local_search_every: int = Field(10, ge=0, le=100, description="Elite local search period (0 = off)")
    local_search_tries: int = Field(10, ge=1, le=200, description="Neighbours tried per local search")


class DiscreteHarrisHawksOptimizer(HarrisHawksOptimizer):
    name = "dhho"
    params_model = DHHOParams

    def _dive_candidate(self, y, x_i, params):
        z_levy, f_levy = super()._dive_candidate(y, x_i, params)
        best_z, best_f = z_levy, f_levy
        for z in self.problem.neighbours(y, self.rng, params.neighbours_per_dive, params.discrete_moves):  # type: ignore[attr-defined]
            fz = self._eval(z)
            if self._better(fz, best_f):
                best_z, best_f = z, fz
        return best_z, best_f

    def _end_of_iteration(self, t: int, params) -> None:
        if params.local_search_every and (t + 1) % params.local_search_every == 0:
            self._local_search(params)

    def _local_search(self, params) -> None:
        assert self.best_x is not None
        x = self.best_x
        for z in self.problem.neighbours(x, self.rng, params.local_search_tries, params.discrete_moves):  # type: ignore[attr-defined]
            self._eval(np.asarray(z))
