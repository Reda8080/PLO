# HawkFlow — Architecture

Describes the backend as implemented in `backend/app` (version 0.1.0) and how the React SPA
(`frontend/`) talks to it. Design rationale is in `docs/adr/`.

---

## 1. Layers

```mermaid
flowchart TB
    subgraph WEB["Web layer"]
        main["main.py<br/>app factory, middleware, lifespan"]
        api["api/<br/>routers · ws.py · errors.py · deps.py"]
        schemas["schemas/<br/>Pydantic API models"]
    end
    subgraph SVC["Services"]
        services["services/<br/>RunManager · ProgressBus · dataset_service<br/>result_service · export_service · audit"]
    end
    subgraph PERSIST["Persistence"]
        db["db/<br/>SQLAlchemy models · session"]
        sqlite[("SQLite<br/>hawkflow.db")]
    end
    subgraph ENGINE["Engine (pure Python, no web/DB imports)"]
        benchmark["benchmark/<br/>FCFS · GA · runner · stats · report · cli"]
        simulation["simulation/<br/>SimPy engine · perturbation"]
        optimization["optimization/<br/>HHO · DHHO · MOHHO · encoding · operators · pareto · registry"]
        scheduling["scheduling/<br/>decoder · resources · objectives · metrics · problem · milp · railway · urban"]
        safety["safety/<br/>constraints · validator · repair · risk · indicators"]
        datasets["datasets/<br/>schemas_io · generator · importers · exporters · cli"]
        core["core/<br/>network · vehicle · instance · schedule · graph · rng · timeutil · enums"]
    end
    main --> api --> services
    api --> schemas
    services --> db --> sqlite
    services --> ENGINE
    benchmark --> optimization
    benchmark --> scheduling
    simulation --> safety
    optimization --> core
    scheduling <--> safety
    scheduling --> optimization
    datasets --> scheduling
    scheduling --> core
    safety --> core
    datasets --> core
    simulation --> core
```

Intended layering (Dev-Plan §4.3): `core → scheduling/safety → optimization →
simulation/benchmark → services → api`, with `db` used only by services and the API.

### 1.1 Import rule (enforced)

`backend/tests/unit/test_architecture.py` parses every module with `ast` and asserts:

* **`test_engine_does_not_import_web_layers`** — no module under `core, datasets, scheduling,
  safety, optimization, simulation, benchmark` imports `app.api`, `app.db`, `app.services`,
  `app.schemas`, `fastapi` or `sqlalchemy`.
* **`test_no_global_numpy_rng`** — no module calls `np.random.seed/rand/randint/random/choice`;
  all randomness goes through `core/rng.py::make_rng(seed)` (PCG64).

### 1.2 Actual package dependencies (deviation)

Measured from the imports (`app.<pkg>` → `app.<pkg>`):

| Package | Imports | Deviation from §4.3 |
|---|---|---|
| core | — | |
| datasets | core, exceptions, scheduling | uses the decoder to build a consistent plan (ADR-011) |
| safety | core, scheduling | `repair.py` re-decodes with `SerialScheduleDecoder` (plan: core only) |
| scheduling | core, safety, optimization | `problem.py` imports `optimization.encoding` (and lazily `operators`) |
| optimization | core, benchmark | `registry.py` lazily imports the FCFS/GA baselines |
| simulation | core, safety, exceptions | uses `SecurityRiskModel` |
| benchmark | core, datasets, optimization, scheduling | |
| services | all engine packages, db, config, exceptions | |
| api | services, schemas, db, config, and engine modules directly (`datasets`, `core.graph`, `safety`, `scheduling.railway/urban`, `optimization.registry`) | plan: api must not use engine internals |

The cycles `scheduling ↔ safety` and `scheduling → optimization → benchmark → scheduling` are
broken at import time by function-level (lazy) imports. Only the engine ↛ web/DB rule is tested.

---

## 2. Main components

| Component | File | Responsibility |
|---|---|---|
| `Instance`, `InstanceIndex` | `core/instance.py` | Immutable scenario; cached index (resources per node, legs with running times, link by node pair; auto-creates a default resource for nodes without one) |
| `SerialScheduleDecoder` | `scheduling/decoder.py` | (permutation, buffers, preferences) → hard-feasible `Schedule` |
| `ResourceTimetable` | `scheduling/resources.py` | Interval reservations: `NodeTimetable` (exclusive + separation), `LinkTimetable` (headway, clearance, capacity) |
| `SchedulingProblem` | `scheduling/problem.py` | `ProblemAdapter` for optimizers: encoding, decode, evaluate (LRU cache of 20 000 signatures), FCFS reference, neighbours |
| `ObjectiveEvaluator`, `scalarize` | `scheduling/objectives.py` | $f_1$, $f_2$, $f_3$ vector and scalarization |
| `ScheduleValidator` | `safety/validator.py` | Independent HC-1..HC-10 checks |
| `apply_policy` | `safety/repair.py` | Repair or reject |
| `HarrisHawksOptimizer` → `DiscreteHarrisHawksOptimizer` → `MultiObjectiveHHO` | `optimization/hho.py`, `dhho.py`, `mohho.py` | One class hierarchy with hooks (`_dive_candidate`, `_better`, `_rabbit`, `_end_of_iteration`, `_finalize`) |
| `ParetoArchive` | `optimization/pareto.py` | dominance, crowding, leader tournament, hypervolume, knee |
| `registry` | `optimization/registry.py` | name → (class, Pydantic params model, kind) for `hho, dhho, mohho, ga, fcfs` |
| `ScheduleSimulator` | `simulation/engine.py` | SimPy replications of a schedule |
| `run_benchmark` | `benchmark/runner.py` | datasets × repetitions × algorithms with equal budget |
| `RunManager` | `services/run_manager.py` | Background execution of runs, simulations, benchmarks; persistence |
| `ProgressBus` | `services/progress_bus.py` | Thread-safe pub/sub to asyncio subscribers |

The optimizer contract (`optimization/base.py`):

```python
class ProblemAdapter(Protocol):
    dim: int; lb: float; ub: float
    n_objectives: int; objective_names: list[str]; evals: int
    def evaluate(self, x: np.ndarray) -> np.ndarray: ...
    def scalar(self, f: np.ndarray) -> float: ...

# every optimizer
def run(self, problem, params=None, seed=42, callback=None, cancel=None) -> OptimizationResult
```

`decode` and `neighbours` are provided by `SchedulingProblem` but are not part of the protocol, so
standard HHO also runs on `ContinuousProblem` (benchmark functions).

---

## 3. Run sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as React UI
    participant R as runs router
    participant RM as RunManager
    participant DB as SQLite
    participant W as worker thread
    participant OPT as optimizer
    participant BUS as ProgressBus
    participant WS as WS /ws/runs/{id} or SSE /runs/{id}/events

    U->>R: POST /api/v1/runs {dataset_id, algorithm, params, objectives, seed}
    R->>RM: create_run(payload)
    RM->>RM: validate params (registry params model) + objective config
    RM->>DB: INSERT runs (status=queued)
    RM->>W: ThreadPoolExecutor.submit(_execute_run) + CancelToken
    R-->>U: 202 RunOut
    U->>WS: connect
    WS->>DB: read status (404 → close 4404; terminal → send status and close)
    WS->>BUS: subscribe(run_id); send last cached event
    W->>DB: status=running
    W->>BUS: {"type":"status","message":"running"}
    W->>OPT: run(problem, params, seed, callback, cancel)
    loop each iteration
        OPT-->>W: callback(ProgressEvent)
        W->>BUS: publish progress (throttled, default 250 ms)
        BUS-->>WS: loop.call_soon_threadsafe(queue.put_nowait)
        WS-->>U: {"type":"progress", ...}
    end
    opt cancel
        U->>R: POST /runs/{id}/cancel
        R->>RM: token.cancel()
        OPT-->>W: returns best-so-far (status cancelled)
    end
    W->>W: decode + apply_policy (repair/reject) + compute_metrics per solution
    W->>DB: INSERT solutions, schedule_entries (bulk); UPDATE runs (convergence JSON, summary, status)
    W->>BUS: {"type":"completed"|"cancelled"} (forced)
    BUS-->>WS: terminal event, connection closed
    U->>R: GET /runs/{id}/schedule · /pareto · /convergence
```

Failures inside the worker set `status=failed`, `runs.error="<ExceptionType>: <message>"`, and
publish `{"type":"failed", "message", "trace"}`.

---

## 4. Optimization workflow

```mermaid
flowchart TD
    A["DatasetRow (JSON content)"] --> B["dataset_service.build_instance<br/>DatasetFile → Instance (cached per dataset)"]
    B --> C["SchedulingProblem(instance, ObjectiveConfig)"]
    C --> C1["RandomKeyEncoding: D = 2|V| + Σ(m_v+1)"]
    C --> C2["FCFS keys → decode → reference objectives f_ref"]
    C2 --> E["Initial population U(0,1)^D<br/>hawk 0 = FCFS keys (seed_with_fcfs)"]
    E --> F["evaluate: signature → cache hit?<br/>else decode → Schedule → f"]
    F --> G{"algorithm"}
    G -->|hho / dhho| H["scalar F (FCFS-normalized)<br/>rabbit = best"]
    G -->|mohho| I["archive.add (dominance, crowding truncation)<br/>rabbit = crowding tournament"]
    H --> K["HHO move (exploration / besiege / dives with Lévy)"]
    I --> K
    K --> K2["DHHO/MOHHO: + delay-guided discrete neighbours in dives<br/>+ elite local search every k iterations"]
    K2 --> L{"iterations / max_evals / time_limit / cancel"}
    L -->|continue| F
    L -->|stop| M["result: best keys (DHHO) or archive + knee (MOHHO)"]
    M --> N["decode → ScheduleValidator → repair / reject"]
    N --> O["compute_metrics → persist → publish terminal event"]
```

---

## 5. Threading model

| Element | Implementation |
|---|---|
| Executor | `RunManager.pool = ThreadPoolExecutor(max_workers=MAX_CONCURRENT_RUNS (2), thread_name_prefix="hawkflow-run")`, created in `create_app`, shut down in the lifespan exit (`cancel_futures=True`, tokens cancelled) |
| Admission | `_submit` raises `CapacityError` (429) when the number of not-finished futures (queued **and** running, runs + simulations + benchmarks) is ≥ `MAX_QUEUED_RUNS` (10) |
| Cancellation | `CancelToken` wraps `threading.Event`. Optimizers check it through `Termination.budget_left()` before every hawk update and every iteration; GA before every offspring. Queued runs whose future can still be cancelled are marked `cancelled` immediately. Benchmarks check the token between algorithm runs. Simulations cannot be cancelled. |
| Progress | `ProgressBus` keeps `dict[id, set[asyncio.Queue]]` and the last event per id. `publish` (any thread) stores the last event, drops `progress` events closer than `PROGRESS_THROTTLE_MS` (non-progress and `force=True` events always pass) and hands events to subscribers with `loop.call_soon_threadsafe(q.put_nowait, ev)`. The loop is bound in the lifespan. Queues hold at most 1 000 events. |
| DB access | Each worker opens its own short-lived SQLAlchemy sessions; SQLite runs with `check_same_thread=False`, WAL journal and foreign keys on. |
| Restart | On startup `mark_stale_runs()` sets every `queued`/`running` run, simulation and benchmark to `failed` with error `"server restarted"`. |
| GIL | Engine loops are pure Python/NumPy; two concurrent runs share the GIL. A process executor (Dev-Plan `EXECUTOR=process`) is **not implemented**. |

---

## 6. Persistence

SQLAlchemy 2 declarative models in `app/db/models.py`, created with `Base.metadata.create_all`
at startup (no migrations, ADR-003). Engine: `db/session.py::init_engine(DATABASE_URL)`.

| Table | Key columns | JSON columns |
|---|---|---|
| `networks` | id, name, mode, description, created_at | `content` = `{nodes, links, resources}` in the dataset-file format |
| `datasets` | id, network_id → networks, name, mode, source (`generated`/`imported`/`manual`/`sample`), synthetic, horizon_s, n_vehicles, created_at | `rules`, `content` = `{vehicle_types, vehicles, time_of_day_factors}`, `generator_params` |
| `runs` | id (UUID), dataset_id → datasets, algorithm, seed, infeasible_policy, status, progress, label, created/started/finished_at, runtime_s, evals, iterations, error, engine_version, hypervolume | `params`, `objectives`, `objective_names`, `reference_objectives` (FCFS values of all three objectives), `convergence` (list of history points), `summary` (KPIs of the rank-0 solution) |
| `solutions` | id, run_id → runs (cascade), rank (0 = best/knee), is_pareto, f_time, f_safety, f_security, feasible, repaired | `keys` (random-key vector, 6 decimals), `metrics` |
| `schedule_entries` | id, solution_id → solutions (cascade), vehicle, vehicle_type, stop_seq, node, resource, link, arrival_s, departure_s, delay_s | — (bulk `INSERT`) |
| `violations` | id, solution_id, code, resource, time_s, magnitude_s, message | `vehicles` — never written in practice (infeasible solutions are not stored) |
| `simulations` | id (UUID), solution_id → solutions (cascade), seed, replications, status, error, created_at | `params`, `metrics`, `per_vehicle`, `trace` |
| `benchmarks` | id (UUID), name, repetitions, max_evals, base_seed, status, progress, error, created_at, finished_at | `dataset_ids`, `algorithms`, `results` (raw rows), `summary`, `stats` |

**Deviation (ADR-011).** Dev-Plan §6.2 specifies normalized tables (`nodes`, `links`,
`resources`, `vehicle_types`, `vehicles`, `route_stops`, `convergence_points`,
`benchmark_results`). They are replaced by the JSON columns above; `DatasetRow` is converted
back into a `DatasetFile` and then an `Instance` by `dataset_service.build_instance` (cached in a
process-local dict keyed by dataset id and creation time).

Sample datasets in `data/samples/*.json` are inserted at startup when the `datasets` table is
empty and `SEED_SAMPLES=true`.

---

## 7. Configuration

`app/config.py::Settings` (pydantic-settings) reads environment variables (case-insensitive) and
`<repo>/.env`. `.env.example` lists the common keys.

| Key | Default (code) | `.env.example` | Used by |
|---|---|---|---|
| `HAWKFLOW_ENV` | `dev` | `dev` | informational (`run_local.sh prod` sets `prod`) |
| `DATABASE_URL` | `sqlite:///<repo>/hawkflow.db` | `sqlite:///./hawkflow.db` | `db/session.py` |
| `LOG_LEVEL` | `INFO` | `INFO` | `logging_config.py` |
| `LOG_JSON` | `false` | `false` | JSON log formatter |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | `http://localhost:5173` | CORS middleware |
| `MAX_CONCURRENT_RUNS` | 2 | 2 | thread pool size |
| `MAX_QUEUED_RUNS` | 10 | 10 | admission limit (429) |
| `MAX_UPLOAD_MB` | 5 | 5 | import size limit (413) |
| `MAX_VEHICLES` | 500 | — | dataset size limit (422) |
| `DEFAULT_TIME_LIMIT_S` | 120 | 120 | **not used** (optimizer default is 60 s from the params model) |
| `PROGRESS_THROTTLE_MS` | 250 | 250 | `ProgressBus` |
| `EXPORT_DIR` | `<repo>/exports` | `./exports` | **not used** (exports are streamed, not written) |
| `SEED_SAMPLES` | `true` | `true` | lifespan |
| `SAMPLES_DIR` | `<repo>/data/samples` | — | lifespan |
| `SERVE_FRONTEND` | `false` | `false` | mounts `frontend/dist` (`run_local.sh prod`) |
| `FRONTEND_DIST` | `<repo>/frontend/dist` | — | SPA fallback route |

Note: the relative `sqlite:///./hawkflow.db` in `.env.example` resolves against the process working
directory; `run_local.sh` starts uvicorn from `backend/`, so a copied `.env` places the database in
`backend/hawkflow.db`, while the code default is the repository root.

---

## 8. Errors

`app/exceptions.py` (Dev-Plan §13.1): `HawkflowError` (500, `internal_error`) →
`ValidationError` (422) → `DatasetFormatError` (400), `RouteConnectivityError` (422, defined but
unused); `NotFoundError` (404); `ConflictError` (409); `CapacityError` (429, `queue_full`);
`PayloadTooLargeError` (413); `InfeasibleScheduleError` (422); `OptimizationError` (500);
`SimulationError` (500). Engine packages raise these (or plain `ValueError`, converted by the
importer) and never import FastAPI.

`app/api/errors.py` maps them to a uniform envelope:

```json
{"error": {"code": "not_found", "message": "run nope not found", "details": [], "request_id": "ab2214d6-…"}}
```

* `RequestValidationError` (FastAPI) → 422 `validation_error`, message `"request validation failed"`, `details` = Pydantic errors without `ctx`/`url`.
* `pydantic.ValidationError` raised in services (e.g. algorithm params) → 422 `validation_error`, `"parameter validation failed"`.
* Any other exception → 500 `internal_error`, generic message; the traceback is logged server-side only.
* The `X-Request-ID` header is echoed (or generated) on every response.

---

## 9. Logging

* `configure_logging(LOG_LEVEL, LOG_JSON)` installs one stdout handler on the root logger, either
  plain (`%(asctime)s %(levelname)-7s %(name)s: %(message)s`) or JSON (`level, logger, msg, time`
  plus `request_id`, `run_id`, `algorithm`, `seed` when present, and `exc`).
* HTTP middleware (`main.py`) assigns `request_id` (incoming `X-Request-ID` or UUID4) and logs
  `METHOD path status duration` at INFO for `/api/*` paths.
* Modules use `logging.getLogger(__name__)`. Run failures are logged with `log.exception`; rejected
  solutions at WARNING; stale-job recovery and sample seeding at WARNING/INFO.
* **Deviation.** The run-scoped logger adapter of Dev-Plan §13.3 (run_id/algorithm/seed on every
  run log line, start/end/best summaries) is not implemented, and no `log` progress event is
  emitted (a `status` event is emitted instead).

---

## 10. Deployment

Local only (ADR-010): `run_local.sh dev` runs uvicorn on `127.0.0.1:8000` with reload plus the Vite
dev server on `:5173`; `run_local.sh prod` builds the SPA and serves it from FastAPI
(`SERVE_FRONTEND=true`, `/assets` static mount and an SPA fallback route excluded from OpenAPI).
Make targets: `test-backend`, `bench-quick`, `bench-mvp`, `audit`, `repro`, `openapi`.
