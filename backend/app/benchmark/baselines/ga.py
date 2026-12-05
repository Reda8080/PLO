"""Simple Genetic Algorithm baseline (ADR-004): permutation + platform/buffer genes,
OX crossover, swap/insert mutation, tournament selection, elitism. Same decoder as DHHO."""

from __future__ import annotations

import numpy as np
from pydantic import Field

from app.core.rng import make_rng
from app.optimization.base import (
    BaseParams,
    HistoryPoint,
    OptimizationResult,
    ProgressEvent,
    Termination,
)


class GAParams(BaseParams):
    population: int = Field(50, ge=4, le=200)
    iterations: int = Field(100, ge=1, le=5000, description="Generations")
    crossover_rate: float = Field(0.9, ge=0, le=1)
    mutation_rate: float = Field(0.2, ge=0, le=1)
    tournament_k: int = Field(3, ge=2, le=10)
    elitism: int = Field(2, ge=0, le=20)


def ox_crossover(p1: list[int], p2: list[int], rng) -> list[int]:
    n = len(p1)
    if n < 2:
        return list(p1)
    a, b = sorted(rng.choice(n, 2, replace=False).tolist())
    child = [-1] * n
    child[a:b + 1] = p1[a:b + 1]
    used = set(child[a:b + 1])
    fill = [g for g in p2 if g not in used]
    k = 0
    for i in range(n):
        if child[i] == -1:
            child[i] = fill[k]
            k += 1
    return child


class SimpleGA:
    name = "ga"
    params_model = GAParams

    def run(self, problem, params=None, seed: int = 42, callback=None, cancel=None) -> OptimizationResult:
        params = params or GAParams()
        rng = make_rng(seed)
        term = Termination(params, problem, cancel)
        enc = problem.encoding
        n, dim = enc.n, problem.dim

        def make(perm, rest):
            x = enc.permutation_to_keys(perm)
            x[n:] = rest
            return x

        pop = []
        for i in range(params.population):
            if i == 0 and params.seed_with_fcfs:
                x = problem.fcfs_keys.copy()
                pop.append((np.argsort(x[:n], kind="stable").tolist(), x[n:].copy()))
            else:
                pop.append((rng.permutation(n).tolist(), rng.random(dim - n)))
        fit = []
        best = (np.inf, None, None)

        def evaluate(ind):
            nonlocal best
            x = make(*ind)
            f = problem.evaluate(x)
            s = problem.scalar(f)
            if s < best[0]:
                best = (s, x, f)
            return s

        fit = [evaluate(ind) for ind in pop]
        history = []
        it = 0
        for g in range(params.iterations):
            if not term.budget_left():
                break
            order = np.argsort(fit)
            new = [pop[i] for i in order[: params.elitism]]
            newfit = [fit[i] for i in order[: params.elitism]]

            def tournament():
                c = rng.choice(len(pop), params.tournament_k, replace=False)
                return pop[min(c, key=lambda i: fit[i])]

            while len(new) < params.population and term.budget_left():
                p1, p2 = tournament(), tournament()
                if rng.random() < params.crossover_rate:
                    perm = ox_crossover(p1[0], p2[0], rng)
                    mask = rng.random(dim - n) < 0.5
                    rest = np.where(mask, p1[1], p2[1])
                else:
                    perm, rest = list(p1[0]), p1[1].copy()
                if rng.random() < params.mutation_rate:
                    i, j = rng.choice(n, 2, replace=False) if n > 1 else (0, 0)
                    if rng.random() < 0.5:
                        perm[i], perm[j] = perm[j], perm[i]
                    else:
                        v = perm.pop(i)
                        perm.insert(j, v)
                    rest = rest.copy()
                    k = rng.integers(dim - n)
                    rest[k] = rng.random()
                new.append((perm, rest))
                newfit.append(evaluate(new[-1]))
            pop, fit = new, newfit
            it = g + 1
            named = {nm: float(v) for nm, v in zip(problem.objective_names, best[2])}
            history.append(HistoryPoint(it, term.evals, named, float(np.mean(fit)), float(best[0]), None, None, term.elapsed))
            if callback:
                callback(ProgressEvent(it, params.iterations, term.evals, named, None, None, term.elapsed))
        return OptimizationResult(self.name, best[1], best[2], float(best[0]), list(problem.objective_names), history,
                                  [(best[1], best[2])], term.evals, it, term.elapsed,
                                  "cancelled" if term.cancelled else "completed")
