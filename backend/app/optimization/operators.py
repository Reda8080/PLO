"""Lévy flight and discrete neighbourhood moves on random keys."""

from __future__ import annotations

import math

import numpy as np


def levy_flight(rng: np.random.Generator, dim: int, beta: float = 1.5) -> np.ndarray:
    """Mantegna's algorithm, as in Heidari et al. (2019), Eq. (9)."""
    sigma = (math.gamma(1 + beta) * math.sin(math.pi * beta / 2)
             / (math.gamma((1 + beta) / 2) * beta * 2 ** ((beta - 1) / 2))) ** (1 / beta)
    u = rng.normal(0.0, 1.0, dim) * sigma
    v = rng.normal(0.0, 1.0, dim)
    return 0.01 * u / np.abs(v) ** (1 / beta)


MOVES = ("swap", "insert", "block_reverse", "platform_flip", "buffer")


def _perm(x: np.ndarray, n: int) -> list[int]:
    return np.argsort(x[:n], kind="stable").tolist()


def swap_move(x, enc, rng, focus: int | None = None):
    n = enc.n
    i = focus if focus is not None else int(rng.integers(n))
    j = int(rng.integers(n))
    y = x.copy()
    y[i], y[j] = y[j], y[i]
    return y


def insert_move(x, enc, rng, focus: int | None = None):
    n = enc.n
    perm = _perm(x, n)
    v = focus if focus is not None else int(rng.integers(n))
    pos = perm.index(v)
    perm.pop(pos)
    # delay-guided: move earlier when focused, otherwise anywhere
    new = int(rng.integers(0, pos + 1)) if focus is not None and pos > 0 else int(rng.integers(0, n))
    perm.insert(new, v)
    return enc.set_permutation(x, perm)


def block_reverse_move(x, enc, rng, focus: int | None = None):
    n = enc.n
    if n < 3:
        return swap_move(x, enc, rng, focus)
    perm = _perm(x, n)
    w = int(rng.integers(2, max(3, n // 4) + 1))
    i = int(rng.integers(0, n - w + 1))
    perm[i:i + w] = perm[i:i + w][::-1]
    return enc.set_permutation(x, perm)


def platform_flip_move(x, enc, rng, focus: int | None = None):
    v = focus if focus is not None else int(rng.integers(enc.n))
    slots = enc.slots[v]
    multi = [i for i, c in enumerate(slots) if c > 1]
    y = x.copy()
    if not multi:
        return buffer_move(x, enc, rng, focus)
    i = multi[int(rng.integers(len(multi)))]
    y[enc.offsets[v] + i] = rng.random()
    return y


def buffer_move(x, enc, rng, focus: int | None = None):
    v = focus if focus is not None else int(rng.integers(enc.n))
    y = x.copy()
    y[enc.n + v] = rng.random() if rng.random() < 0.5 else rng.random() * 0.5  # 50%: remove buffer
    return y


_MOVE_FN = {
    "swap": swap_move,
    "insert": insert_move,
    "block_reverse": block_reverse_move,
    "platform_flip": platform_flip_move,
    "buffer": buffer_move,
}


def delay_guided_neighbours(x, schedule, enc, vehicle_order, rng, k: int, moves) -> list[np.ndarray]:
    """k neighbours; 70 % of moves focus on one of the 5 most-delayed vehicles."""
    moves = [m for m in moves if m in _MOVE_FN] or list(MOVES)
    delay: dict[str, float] = {}
    for e in schedule.entries:
        delay[e.vehicle_id] = delay.get(e.vehicle_id, 0.0) + e.delay_s
    pos = {vid: i for i, vid in enumerate(vehicle_order)}
    top = [pos[v] for v, d in sorted(delay.items(), key=lambda kv: -kv[1])[:5] if d > 0]
    out = []
    for _ in range(k):
        m = moves[int(rng.integers(len(moves)))]
        focus = top[int(rng.integers(len(top)))] if top and rng.random() < 0.7 else None
        out.append(np.clip(_MOVE_FN[m](x, enc, rng, focus), 0.0, 1.0))
    return out
