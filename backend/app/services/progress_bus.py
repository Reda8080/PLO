"""In-process pub/sub for progress events (ADR-009). Thread-safe publish, asyncio subscribers."""

from __future__ import annotations

import asyncio
import threading
import time
from collections import defaultdict


class ProgressBus:
    def __init__(self, throttle_ms: int = 250) -> None:
        self.loop: asyncio.AbstractEventLoop | None = None
        self._subs: dict[str, set[asyncio.Queue]] = defaultdict(set)
        self._last: dict[str, dict] = {}
        self._last_sent: dict[str, float] = {}
        self._lock = threading.Lock()
        self.throttle = throttle_ms / 1000.0

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    def last(self, run_id: str) -> dict | None:
        return self._last.get(run_id)

    def publish(self, run_id: str, event: dict, force: bool = False) -> None:
        now = time.monotonic()
        with self._lock:
            self._last[run_id] = event
            if not force and event.get("type") == "progress" and now - self._last_sent.get(run_id, 0) < self.throttle:
                return
            self._last_sent[run_id] = now
            subs = list(self._subs.get(run_id, ()))
        if self.loop is None:
            return
        for q in subs:
            try:
                self.loop.call_soon_threadsafe(q.put_nowait, event)
            except RuntimeError:  # loop closed
                pass

    def subscribe(self, run_id: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=1000)
        with self._lock:
            self._subs[run_id].add(q)
        return q

    def unsubscribe(self, run_id: str, q: asyncio.Queue) -> None:
        with self._lock:
            self._subs[run_id].discard(q)
            if not self._subs[run_id]:
                self._subs.pop(run_id, None)
