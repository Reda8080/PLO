"""Random-key encoding of a schedule decision (ADR-005).

Layout of the key vector z in [0,1]^D, D = 2|V| + sum_v |route_v|:
    z[0:n]            -> vehicle priority permutation (argsort, stable)
    z[n:2n]           -> voluntary safety buffer at origin (0 for z <= 0.5)
    z[2n:]            -> platform / bay preference at every route stop
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class DecodedKeys:
    permutation: list[int]
    buffers_s: np.ndarray
    platform_prefs: list[list[int]]  # per vehicle, per stop


class RandomKeyEncoding:
    def __init__(self, n_vehicles: int, slots_per_vehicle: list[list[int]], max_buffer_s: float,
                 buffer_step_s: float = 10.0) -> None:
        """slots_per_vehicle[v][i] = number of alternative resources at stop i of vehicle v."""
        self.n = n_vehicles
        self.slots = slots_per_vehicle
        self.max_buffer = max_buffer_s
        self.step = buffer_step_s
        self.offsets: list[int] = []
        off = 2 * n_vehicles
        for s in slots_per_vehicle:
            self.offsets.append(off)
            off += len(s)
        self.dim = off

    def buffer_from_key(self, z: np.ndarray) -> np.ndarray:
        lvl = np.clip((z - 0.5) * 2.0, 0.0, 1.0) ** 2
        return np.round(lvl * self.max_buffer / self.step) * self.step

    def decode(self, z: np.ndarray) -> DecodedKeys:
        z = np.clip(np.asarray(z, dtype=float), 0.0, 1.0)
        perm = np.argsort(z[: self.n], kind="stable").tolist()
        buffers = self.buffer_from_key(z[self.n: 2 * self.n])
        prefs = []
        for v, s in enumerate(self.slots):
            o = self.offsets[v]
            prefs.append([min(int(z[o + i] * c), c - 1) if c > 0 else 0 for i, c in enumerate(s)])
        return DecodedKeys(perm, buffers, prefs)

    def signature(self, z: np.ndarray) -> tuple:
        d = self.decode(z)
        return (tuple(d.permutation), tuple(d.buffers_s.tolist()), tuple(tuple(p) for p in d.platform_prefs))

    def permutation_to_keys(self, perm: list[int], base: np.ndarray | None = None) -> np.ndarray:
        """Return keys whose priority part encodes `perm`; other parts copied from base (or zeros)."""
        z = np.zeros(self.dim) if base is None else np.array(base, dtype=float, copy=True)
        n = self.n
        ranks = np.empty(n)
        ranks[np.asarray(perm, dtype=int)] = (np.arange(n) + 0.5) / n
        z[:n] = ranks
        return z

    def set_permutation(self, z: np.ndarray, perm: list[int]) -> np.ndarray:
        """Re-encode a permutation while reusing the existing sorted key values (keeps key spread)."""
        z = np.array(z, dtype=float, copy=True)
        vals = np.sort(z[: self.n])
        z[np.asarray(perm, dtype=int)] = vals
        return z
