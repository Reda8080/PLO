# HawkFlow — API Guide

* Live interactive docs: **`http://localhost:8000/docs`** (Swagger UI) and `/redoc` while the server runs.
* Machine-readable spec: [`docs/openapi.json`](openapi.json) (regenerate with `make openapi`; it matched the running app when this guide was written).
* Base path `/api/v1`; JSON bodies; times in seconds from scenario start; timestamps ISO-8601 UTC.
* **Auth: none.** Single-user, local-only MVP; the server binds to `127.0.0.1`. Do not expose it publicly.
* Every response carries `X-Request-ID`.

## 1. Endpoints

Generated from `app.openapi()` (FastAPI 0.165). Plus the WebSocket `/ws/runs/{id}` (not in OpenAPI).
Note: the OpenAPI spec only declares 2xx/422 responses; other error codes below come from the code.

| Method | Path | Query / body | Success | Errors |
|---|---|---|---|---|
| GET | `/health` | — | 200 `{status, version, db}` | |
| GET | `/networks` | `mode, limit, offset` | 200 `Page[NetworkSummary]` | |
| POST | `/networks` | `NetworkIn` | 201 `NetworkOut` | 400, 422 |
| GET | `/networks/{nid}` | — | 200 | 404 |
| PUT | `/networks/{nid}` | `NetworkIn` (whole replace) | 200 | 404, 409 (used by datasets) |
| DELETE | `/networks/{nid}` | — | 204 | 404, 409 |
| GET | `/networks/{nid}/graph` | — | 200 Cytoscape-ready `{nodes, edges}` | 404 |
| GET | `/datasets` | `mode, network_id, limit, offset` | 200 `Page[DatasetSummary]` | |
| POST | `/datasets` | `DatasetIn` (on existing network) | 201 `DatasetOut` | 400, 404, 422 |
| POST | `/datasets/generate` | `GenerateDatasetIn` | 201 | 422 |
| POST | `/datasets/import` | multipart `file` (.json / .zip CSV bundle) | 201 (+`warnings`) | 400, 413, 422 |
| GET | `/datasets/{did}` | `include=vehicles` (default) | 200 | 404 |
| DELETE | `/datasets/{did}` | — | 204 | 404, 409 (has runs) |
| GET | `/datasets/{did}/file` | — | 200 JSON download | 404 |
| GET | `/datasets/{did}/validate` | — | 200 `{valid, errors, warnings}` | 404 |
| GET | `/algorithms` | — | 200 `[{name, label, kind, description}]` | |
| GET | `/algorithms/{name}/schema` | — | 200 JSON-Schema of params | 404 |
| POST | `/runs` | `RunCreate` | 202 `RunOut` (queued) | 404, 422, 429 |
| GET | `/runs` | `dataset_id, algorithm, status, mode, limit, offset` | 200 `Page[RunOut]` | |
| GET | `/runs/{run_id}` | — | 200 `RunOut` (+`last_event` while active) | 404 |
| DELETE | `/runs/{run_id}` | — | 204 | 404, 409 (active) |
| POST | `/runs/{run_id}/cancel` | — | 202 | 404, 409 (finished) |
| GET | `/runs/{run_id}/events` | — | 200 `text/event-stream` (SSE) | 404 |
| GET | `/runs/{run_id}/solutions` | `pareto_only` | 200 `[SolutionOut]` | 404 |
| GET | `/runs/{run_id}/schedule` | `solution_id` (default rank 0) | 200 `ScheduleOut` | 404 |
| GET | `/runs/{run_id}/solutions/{solution_id}/schedule` | — | 200 `ScheduleOut` | 404 |
| GET | `/runs/{run_id}/pareto` | — | 200 `{objectives, points, hypervolume, reference_objectives}` | 404 |
| GET | `/runs/{run_id}/convergence` | — | 200 `[ConvergencePointOut]` | 404 |
| GET | `/runs/{run_id}/solutions/{solution_id}/violations` | — | 200 `[ViolationOut]` (fresh re-validation) | 404 |
| GET | `/safety/constraints` | — | 200 HC-1..HC-10 descriptions | |
| POST | `/safety/assess` | `{dataset_id, solution_id}` or `{dataset_id, schedule}` | 200 | 404, 422 |
| POST | `/simulations` | `SimulationIn` | 202 `SimulationOut` | 404, 422, 429 |
| GET | `/simulations` | `solution_id` | 200 list (≤ 50, no trace) | |
| GET | `/simulations/{sid}` | — | 200 | 404 |
| GET | `/benchmarks` | — | 200 list (no raw results) | |
| POST | `/benchmarks` | `BenchmarkIn` | 202 `BenchmarkOut` | 404, 422, 429 |
| GET | `/benchmarks/{bid}` | — | 200 | 404 |
| POST | `/benchmarks/{bid}/cancel` | — | 202 | 404, 409 |
| GET | `/compare` | `run_ids=a,b,…` (1–8, first = baseline, same dataset) | 200 `{runs, vehicles}` | 404, 422 |
| GET | `/export/runs/{run_id}` | `format=csv|json` (default csv), `solution_id` | 200 ZIP / JSON download | 404, 422 |
| GET | `/export/benchmarks/{bid}` | `format=csv|json` | 200 ZIP / JSON download | 404, 422 |
| GET | `/dashboard/summary` | `mode` | 200 `{counts, last_kpis, recent_runs, runs_by_algorithm}` | |
| WS | `/ws/runs/{id}` | — | stream of JSON events (runs **and** benchmarks) | close code 4404 |

Differences from Dev-Plan §8.2: added `/datasets/{id}/file`, `/runs/{id}/schedule`, `/safety/constraints`,
`GET /simulations`, `POST /benchmarks/{id}/cancel`; `/health` is under `/api/v1`; simulation and
benchmark lists are plain arrays (not `Page`).

## 2. Error envelope

```json
{"error": {"code": "validation_error", "message": "parameter validation failed",
           "details": [{"type": "greater_than_equal", "loc": ["population"], "msg": "Input should be greater than or equal to 2", "input": 1}],
           "request_id": "8d2f0f0c-…"}}
```

Codes: `validation_error` 422, `dataset_format_error` 400, `not_found` 404, `conflict` 409,
`queue_full` 429, `payload_too_large` 413, `infeasible_schedule` 422, `internal_error` 500.

## 3. Progress streams

Both streams send JSON objects published by `RunManager` through the `ProgressBus`
(`app/services/progress_bus.py`); `progress` events are throttled to one per
`PROGRESS_THROTTLE_MS` (250 ms), all other types are always delivered.

**On connect:** unknown id → WS closed with code 4404 (SSE: HTTP 404). Already finished →
one message `{"type": "<status>", "run_id": …}` and close. Otherwise the last cached event (if any)
is sent first, then live events until a terminal one (`completed`, `cancelled`, `failed`).
SSE frames are `data: <json>\n\n`; a `: keep-alive` comment is sent every 15 s.

| `type` | Fields |
|---|---|
| `status` | `run_id`, `message: "running"` |
| `progress` (runs) | `run_id, iteration, max_iterations, evals, best{objective: value}, archive_size, hypervolume, elapsed_s, eta_s, progress` (0–0.99) |
| `progress` (benchmarks) | `run_id` (= benchmark id), `progress`, `message` ("dataset algorithm seed N") |
| `completed` / `cancelled` | `run_id, best, iteration, evals, progress: 1.0` |
| `failed` | `run_id, message, trace` (last 3 traceback frames) |
| `cancelled` (queued run) | `run_id` only |

Notes: for MOHHO, `best` in `progress` events holds per-objective minima over the archive, while
`best` in the terminal event is the knee solution's objective vector. `eta_s` is extrapolated from
iterations only. Simulations publish no events; poll `GET /simulations/{id}`. Polling fallback:
`GET /runs/{id}` returns `progress` and `last_event`.

Known race: if a run finishes between the WS/SSE status check and the subscription, the terminal
event is replayed from the cache but the loop keeps waiting (the connection is not closed); clients
should also stop on a terminal `last` event or fall back to polling.

## 4. curl examples

Verified against a local server (`uvicorn app.main:app --port 8765`, scratch database). Replace
the port with 8000 for `run_local.sh`.

```bash
B=http://localhost:8000/api/v1

# 1. Generate a dataset  -> 201, note "id"
curl -s -X POST $B/datasets/generate -H 'Content-Type: application/json' \
  -d '{"mode":"railway","size":"small","perturbation":"medium","seed":7}'

# 2. Start a DHHO run on dataset 8  -> 202 {"id": "<run-uuid>", "status": "queued", ...}
curl -s -X POST $B/runs -H 'Content-Type: application/json' \
  -d '{"dataset_id":8,"algorithm":"dhho","params":{"population":20,"iterations":60,"time_limit_s":30},"seed":42}'

# 3a. Stream progress (SSE)
curl -N $B/runs/$RID/events
# data: {"type": "progress", "iteration": 18, "max_iterations": 60, "evals": 750, "best": {"time": 12998.0}, ...}
# data: {"type": "completed", "best": {"time": 12998.0}, "iteration": 60, "evals": 3208, "progress": 1.0}

# 3b. Or poll
curl -s $B/runs/$RID          # status, progress, runtime_s, evals, reference_objectives, summary

# 4. Best schedule (entries + time_distance for railway / headways for urban)
curl -s $B/runs/$RID/schedule

# 5. Export CSV bundle (ZIP: run.json, schedule.csv, pareto.csv, convergence.csv, metrics.csv)
curl -s -OJ "$B/export/runs/$RID?format=csv"     # -> run_<id8>.zip
```

MOHHO run body example:

```json
{"dataset_id": 8, "algorithm": "mohho", "params": {"population": 20, "iterations": 80}, "seed": 3,
 "objectives": {"time": {"enabled": true}, "safety": {"enabled": true}, "security": {"enabled": true}, "strategy": "pareto"}}
```
