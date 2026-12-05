"""Interval reservations per resource, with earliest-fit searches used by the decoder.

Two families of resources:
* node resources (platform / bay / conflict zone / through track): exclusive occupation
  intervals [start, end] separated by `separation_s`;
* link resources: traversals (enter, exit, direction). Same-direction traversals keep FIFO order
  with headway on entry and exit (HC-4/HC-10); opposing traversals on single track are exclusive
  with clearance (HC-5); simultaneous same-direction occupancy <= capacity (HC-8).
"""

from __future__ import annotations

from dataclasses import dataclass

EPS = 1e-6
_MAX_ITER = 100_000


@dataclass(frozen=True)
class Occupation:
    start: float
    end: float
    vehicle: str


@dataclass(frozen=True)
class Traversal:
    enter: float
    exit: float
    direction: int
    vehicle: str


class NodeTimetable:
    def __init__(self, separation_s: float) -> None:
        self.sep = separation_s
        self.items: list[Occupation] = []

    def is_free(self, start: float, end: float) -> bool:
        s = self.sep
        for o in self.items:
            if not (end + s <= o.start + EPS or start >= o.end + s - EPS):
                return False
        return True

    def blocking(self, start: float, end: float) -> Occupation | None:
        s = self.sep
        for o in self.items:
            if not (end + s <= o.start + EPS or start >= o.end + s - EPS):
                return o
        return None

    def earliest_window(self, t: float, duration: float) -> float:
        """Earliest start >= t such that [start, start+duration] is free."""
        for _ in range(_MAX_ITER):
            o = self.blocking(t, t + duration)
            if o is None:
                return t
            t = o.end + self.sep
        raise RuntimeError("earliest_window did not converge")

    def reserve(self, start: float, end: float, vehicle: str) -> None:
        self.items.append(Occupation(start, end, vehicle))


class LinkTimetable:
    def __init__(self, headway_s: float, clearance_s: float, single_track: bool, capacity: int) -> None:
        self.h = headway_s
        self.c = clearance_s
        self.single = single_track
        self.cap = capacity
        self.items: list[Traversal] = []

    def _conflict_shift(self, enter: float, tau: float, direction: int) -> float | None:
        """Return a later entry time resolving one conflict, or None if (enter, tau) is feasible."""
        exit_ = enter + tau
        h, c = self.h, self.c
        best: float | None = None
        overlapping_same = []
        for r in self.items:
            if r.direction == direction:
                before = enter + h <= r.enter + EPS and exit_ + h <= r.exit + EPS
                after = enter >= r.enter + h - EPS and exit_ >= r.exit + h - EPS
                if not (before or after):
                    cand = max(r.enter + h, r.exit + h - tau)
                    best = cand if best is None else min(best, cand)
                elif r.enter < exit_ - EPS and enter < r.exit - EPS:
                    overlapping_same.append(r)
            elif self.single:
                if not (exit_ + c <= r.enter + EPS or enter >= r.exit + c - EPS):
                    cand = r.exit + c
                    best = cand if best is None else min(best, cand)
        if best is not None:
            return max(best, enter + EPS)
        if len(overlapping_same) + 1 > self.cap:
            # sweep: check max simultaneous occupancy within [enter, exit]
            events = sorted([(max(r.enter, enter), 1) for r in overlapping_same] +
                            [(min(r.exit, exit_), -1) for r in overlapping_same], key=lambda e: (e[0], e[1]))
            cnt = 1
            for _, d in events:
                cnt += d
                if cnt > self.cap:
                    return min(r.exit for r in overlapping_same) + EPS
        return None

    def earliest_entry(self, t: float, tau: float, direction: int) -> float:
        for _ in range(_MAX_ITER):
            nt = self._conflict_shift(t, tau, direction)
            if nt is None:
                return t
            t = nt
        raise RuntimeError("earliest_entry did not converge")

    def reserve(self, enter: float, exit_: float, direction: int, vehicle: str) -> None:
        self.items.append(Traversal(enter, exit_, direction, vehicle))


class ResourceTimetable:
    """All reservations of one decode."""

    def __init__(self, index) -> None:  # index: InstanceIndex
        self.nodes = {rid: NodeTimetable(r.separation_s) for rid, r in index.resources.items()}
        self.links = {
            lid: LinkTimetable(l.headway_s, l.clearance_s, l.single_track, l.capacity)
            for lid, l in index.links.items()
        }
