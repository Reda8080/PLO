"""Pareto utilities: dominance, crowding distance, archive, hypervolume, knee point."""

from __future__ import annotations

import numpy as np


def dominates(a: np.ndarray, b: np.ndarray) -> bool:
    return bool(np.all(a <= b) and np.any(a < b))


def non_dominated_mask(F: np.ndarray) -> np.ndarray:
    n = len(F)
    mask = np.ones(n, dtype=bool)
    for i in range(n):
        if not mask[i]:
            continue
        for j in range(n):
            if i != j and mask[j] and dominates(F[j], F[i]):
                mask[i] = False
                break
    return mask


def crowding_distance(F: np.ndarray) -> np.ndarray:
    n, m = F.shape if F.ndim == 2 else (len(F), 1)
    if n <= 2:
        return np.full(n, np.inf)
    cd = np.zeros(n)
    for k in range(m):
        order = np.argsort(F[:, k], kind="stable")
        fmin, fmax = F[order[0], k], F[order[-1], k]
        cd[order[0]] = cd[order[-1]] = np.inf
        if fmax - fmin < 1e-12:
            continue
        for a in range(1, n - 1):
            cd[order[a]] += (F[order[a + 1], k] - F[order[a - 1], k]) / (fmax - fmin)
    return cd


class ParetoArchive:
    def __init__(self, max_size: int = 50) -> None:
        self.max_size = max_size
        self.X: list[np.ndarray] = []
        self.F: list[np.ndarray] = []

    def __len__(self) -> int:
        return len(self.F)

    def add(self, x: np.ndarray, f: np.ndarray) -> bool:
        for g in self.F:
            if dominates(g, f) or np.allclose(g, f, rtol=0, atol=1e-9):
                return False
        keep = [i for i, g in enumerate(self.F) if not dominates(f, g)]
        self.X = [self.X[i] for i in keep] + [np.array(x, copy=True)]
        self.F = [self.F[i] for i in keep] + [np.array(f, copy=True)]
        if len(self.F) > self.max_size:
            cd = crowding_distance(np.array(self.F))
            drop = int(np.argmin(cd))
            del self.X[drop], self.F[drop]
        return True

    def select_leader(self, rng: np.random.Generator) -> np.ndarray:
        n = len(self.F)
        if n == 1:
            return self.X[0]
        cd = crowding_distance(np.array(self.F))
        i, j = rng.integers(n), rng.integers(n)
        return self.X[i if cd[i] >= cd[j] else j]

    def front(self) -> np.ndarray:
        return np.array(self.F)


def _hv2d(P: np.ndarray, ref: np.ndarray) -> float:
    P = P[np.all(P < ref, axis=1)]
    if len(P) == 0:
        return 0.0
    P = P[np.argsort(P[:, 0])]
    hv, best_y = 0.0, ref[1]
    for x, y in P:
        if y < best_y:
            hv += (ref[0] - x) * (best_y - y)
            best_y = y
    return hv


def hypervolume(F: np.ndarray, ref: np.ndarray) -> float:
    F = np.asarray(F, dtype=float)
    ref = np.asarray(ref, dtype=float)
    if F.size == 0:
        return 0.0
    m = F.shape[1]
    if m == 1:
        return float(max(0.0, ref[0] - F[:, 0].min()))
    if m == 2:
        return _hv2d(F, ref)
    if m == 3:
        P = F[np.all(F < ref, axis=1)]
        if len(P) == 0:
            return 0.0
        zs = np.sort(np.unique(np.append(P[:, 2], ref[2])))
        hv = 0.0
        for z0, z1 in zip(zs, zs[1:]):
            hv += _hv2d(P[P[:, 2] <= z0][:, :2], ref[:2]) * (z1 - z0)
        return hv
    raise ValueError("hypervolume supports up to 3 objectives")


def knee_point(F: np.ndarray) -> int:
    F = np.asarray(F, dtype=float)
    lo, hi = F.min(axis=0), F.max(axis=0)
    rng = np.where(hi - lo > 1e-12, hi - lo, 1.0)
    return int(np.argmin(np.linalg.norm((F - lo) / rng, axis=1)))
