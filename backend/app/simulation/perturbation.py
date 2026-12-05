from __future__ import annotations

from typing import Literal

import numpy as np
from pydantic import BaseModel, Field


class PerturbationModel(BaseModel):
    """Stochastic extra time added to running and dwell times (simulated, not real data)."""

    dist: Literal["exponential", "lognormal", "none"] = "exponential"
    running_mean_s: float = Field(10.0, ge=0)
    dwell_mean_s: float = Field(10.0, ge=0)
    p_incident: float = Field(0.02, ge=0, le=1, description="Probability that a leg suffers an incident")
    incident_mean_s: float = Field(300.0, ge=0)

    def extra(self, rng: np.random.Generator, mean: float) -> float:
        if self.dist == "none" or mean <= 0:
            return 0.0
        if self.dist == "exponential":
            return float(rng.exponential(mean))
        sigma = 0.8
        mu = np.log(mean) - sigma**2 / 2
        return float(rng.lognormal(mu, sigma))

    def incident(self, rng: np.random.Generator) -> float:
        if self.dist == "none" or self.p_incident <= 0:
            return 0.0
        return float(rng.exponential(self.incident_mean_s)) if rng.random() < self.p_incident else 0.0
