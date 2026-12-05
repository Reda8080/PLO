# ADR-009 — Thread executor, in-process ProgressBus, WS → SSE → polling
**Status:** Accepted
**Context:** Runs take seconds to minutes and must not block the API; minimal infrastructure.
**Decision:** `RunManager` with a `ThreadPoolExecutor` (MAX_CONCURRENT_RUNS), `CancelToken` (threading.Event), and a `ProgressBus` publishing thread-safely to asyncio queues (throttled, last event cached). Clients use WebSocket, then SSE, then polling.
**Consequences:** Single process only; GIL shared between runs. The process-executor switch (`EXECUTOR=process`) of the plan is not implemented. A Redis bus can replace the ProgressBus behind the same interface later.
