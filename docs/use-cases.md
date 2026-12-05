# HawkFlow — Actors and Use Cases

Phase 1 deliverable (Dev-Plan task 1.2). Flows describe the behaviour of the implemented backend
(API paths relative to `/api/v1`); UI steps refer to the React pages of Dev-Plan §9.1.

## 1. Actors

| Actor | Kind | Description |
|---|---|---|
| **Planner/Researcher** | primary, human | The single local user. Prepares scenarios, runs and compares optimizers, inspects schedules and safety indicators, exports results. No authentication (local, single user). |
| **Background worker** | secondary, system | `RunManager` thread pool executing runs, simulations and benchmarks and publishing progress on the `ProgressBus`. |
| **CLI user** | primary, human | Same person using `python -m app.datasets.cli`, `app.benchmark.cli`, `app.services.audit`, `scripts/repro_check.py`. |

## 2. Use-case overview

| UC | Name | Main endpoints | Dev-Plan UC (Phase 1) |
|---|---|---|---|
| UC-01 | Import a dataset | `POST /datasets/import`, `POST /datasets` | create/import dataset |
| UC-02 | Generate a dataset | `POST /datasets/generate` | generate dataset |
| UC-03 | View network and validate dataset | `GET /networks/{id}/graph`, `GET /datasets/{id}/validate` | view network |
| UC-04 | Run DHHO (single objective) | `POST /runs`, WS/SSE, `GET /runs/{id}` | configure objectives, run, monitor |
| UC-05 | Cancel a run | `POST /runs/{id}/cancel` | cancel |
| UC-06 | Inspect a schedule | `GET /runs/{id}/schedule` | inspect schedule |
| UC-07 | Run MOHHO and pick a Pareto solution | `POST /runs`, `GET /runs/{id}/pareto` | inspect Pareto |
| UC-08 | Compare runs | `GET /compare` | compare baseline |
| UC-09 | Simulate a schedule | `POST /simulations` | simulate |
| UC-10 | Run a benchmark | `POST /benchmarks` | benchmark |
| UC-11 | Export results | `GET /export/runs/{id}`, `GET /export/benchmarks/{id}` | export |
| UC-12 | Assess safety of a schedule | `POST /safety/assess` | (Phase 9) |

```mermaid
flowchart LR
    P((Planner))
    P --- UC01[UC-01 Import dataset]
    P --- UC02[UC-02 Generate dataset]
    P --- UC03[UC-03 View network / validate]
    P --- UC04[UC-04 Run DHHO]
    P --- UC05[UC-05 Cancel run]
    P --- UC06[UC-06 Inspect schedule]
    P --- UC07[UC-07 MOHHO + Pareto pick]
    P --- UC08[UC-08 Compare runs]
    P --- UC09[UC-09 Simulate]
    P --- UC10[UC-10 Benchmark]
    P --- UC11[UC-11 Export]
    P --- UC12[UC-12 Assess safety]
    UC04 -. includes .-> UC06
    UC07 -. includes .-> UC06
    UC09 -. requires a solution of .-> UC04
    UC08 -. requires .-> UC04
    W((Worker)) --- UC04
    W --- UC09
    W --- UC10
```

---

## 3. Use cases

### UC-01 Import a dataset

* **Goal:** load an existing scenario (JSON file or ZIP of CSVs) as a dataset.
* **Preconditions:** file follows the format of Dev-Plan §6.4 (`datasets/schemas_io.py::DatasetFile`).
* **Main flow:**
  1. Planner uploads a `.json` or `.zip` file (`POST /datasets/import`, multipart field `file`).
  2. System reads at most `MAX_UPLOAD_MB` (default 5) and parses JSON, or the CSV bundle
     (`meta.json`, `nodes.csv`, `links.csv`, optional `resources.csv`, `vehicle_types.csv`,
     `vehicles.csv`, `route_stops.csv`). Times may be seconds or `HH:MM[:SS]`.
  3. System builds an `Instance` (route connectivity, unknown nodes/types, time order).
  4. System stores a new network and dataset and returns `201` with `warnings[]`
     (e.g. "no platform/bay defined, a default resource was created").
* **Alternative flows:**
  * 2a. File larger than the limit → `413 payload_too_large`.
  * 2b. Not `.json`/`.zip`, invalid JSON, bad ZIP, missing CSV files or missing `meta.json` → `400 dataset_format_error`.
  * 3a. Route uses an unknown node or two consecutive nodes without a link → `400 dataset_format_error`.
  * 3b. Non-blocking issues (planned times decrease, departure before arrival + dwell) → accepted with warnings.
  * 3c. More vehicles than `MAX_VEHICLES` (500) → `422 validation_error`.
  * 1'. Manual creation on an existing network: `POST /datasets` with `network_id` and vehicles
    (mode taken from the network; `404` if the network does not exist).

### UC-02 Generate a dataset

* **Main flow:**
  1. Planner chooses mode (railway/urban), size (`tiny|small|medium|large`), optional number of
     vehicles (2–500), perturbation (`none|low|medium|high`, default `medium`), seed, name.
  2. `POST /datasets/generate` builds a synthetic network and fleet from the seed, computes a
     conflict-free planned timetable by FCFS decoding, then delays the release of a share of
     vehicles (10 %/25 %/40 % with U(60,300)/U(120,600)/U(300,1200) s).
  3. System stores network + dataset (`source="generated"`, `synthetic=true`) and returns `201`.
* **Alternative flows:** invalid parameters → `422`; the same parameters always give the same
  dataset (generator determinism). CLI equivalent: `python -m app.datasets.cli generate ...`.

### UC-03 View network and validate dataset

* **Main flow:** `GET /networks/{id}/graph` returns Cytoscape-ready nodes/edges with risks and
  resources; `GET /datasets/{id}/validate` returns `{valid, errors[], warnings[]}`.
* **Alternative flows:** unknown id → `404`. `PUT/DELETE /networks/{id}` on a network used by a
  dataset → `409 conflict`.

### UC-04 Run DHHO (single objective)

* **Preconditions:** a dataset exists.
* **Main flow:**
  1. Planner selects algorithm `dhho`; the UI renders parameters from `GET /algorithms/dhho/schema`.
  2. Planner configures objectives (time enabled; optional safety/security with weights,
     strategy `weighted` or `epsilon`), seed and infeasible policy (`repair|reject`).
  3. `POST /runs` validates parameters against `DHHOParams`, inserts the run (`queued`) and
     returns `202` with the run.
  4. Planner subscribes to `WS /ws/runs/{id}` (or SSE `/runs/{id}/events`, or polls `GET /runs/{id}`).
  5. Worker marks the run `running`, builds the `SchedulingProblem` (FCFS reference), runs DHHO and
     publishes throttled `progress` events (iteration, evals, best, elapsed, ETA, progress).
  6. Worker validates the best schedule (repair/reject), stores solution, schedule entries,
     metrics and convergence, sets `completed` and publishes a terminal event.
  7. Planner opens the run detail (UC-06).
* **Alternative flows:**
  * 3a. Unknown dataset → `404`; parameter out of bounds or unknown parameter → `422`.
  * 3b. Active jobs ≥ `MAX_QUEUED_RUNS` (10) → `429 queue_full`.
  * 5a. Budget ends by `max_evals` or `time_limit_s` before `iterations` → `completed` with fewer iterations.
  * 5b. Engine error → `failed`, `runs.error` set, `failed` event sent.
  * 6a. Policy `reject` and no feasible solution → `failed` (`InfeasibleScheduleError`). (In practice the decoder output is always feasible.)
  * Same request with the same seed reproduces identical objectives (AC-14).

### UC-05 Cancel a run

* **Main flow:** `POST /runs/{id}/cancel` → `202`. A queued run is cancelled immediately; a
  running run's `CancelToken` is set and the optimizer stops at the next hawk/iteration
  boundary; the best-so-far solution is stored with status `cancelled`.
* **Alternative flows:** unknown id → `404`; run already finished → `409`. `DELETE /runs/{id}`
  on a queued/running run → `409`.

### UC-06 Inspect a schedule

* **Main flow:** `GET /runs/{id}/schedule` (best/knee solution) or
  `/runs/{id}/solutions/{sid}/schedule` returns entries (vehicle, stop, node, resource, link,
  arrival, departure, delay, planned times), the solution metrics, and either `time_distance`
  (railway train graph) or `headways` (urban). `GET /runs/{id}/convergence` gives the history;
  `GET /runs/{id}/solutions/{sid}/violations` re-validates (empty for stored solutions).

### UC-07 Run MOHHO and pick a Pareto solution

* **Main flow:**
  1. Planner selects `mohho`, enables at least two of time/safety/security (strategy forced to `pareto`).
  2. Run proceeds as UC-04; progress events add `archive_size` and `hypervolume`.
  3. Worker stores every archive member as a solution (`is_pareto=true`); rank 0 is the knee
     (closest to the ideal point in FCFS-normalized space).
  4. Planner reads `GET /runs/{id}/pareto` (points, hypervolume, FCFS reference objectives),
     picks a point and loads its schedule with `/runs/{id}/solutions/{sid}/schedule`.
* **Alternative flows:** fewer than two objectives enabled → `422 validation_error`.

### UC-08 Compare runs

* **Main flow:** `GET /compare?run_ids=a,b,c` (first = baseline, e.g. an FCFS run) returns per-run
  objectives and KPIs of the best solution and per-vehicle final delays with deltas vs the baseline.
* **Alternative flows:** fewer than 1 or more than 8 ids, or runs on different datasets → `422`;
  unknown run or run without solutions → `404`.

### UC-09 Simulate a schedule

* **Main flow:**
  1. Planner chooses a stored solution, replications (1–500), seed and perturbation
     (`exponential|lognormal|none`, running/dwell means, incident probability and mean).
  2. `POST /simulations` → `202` (queued). Worker runs SimPy replications: vehicles keep the planned
     order on every resource, never leave early, and wait for separation (counted as safety
     interventions).
  3. Planner polls `GET /simulations/{id}` for metrics (mean/std weighted delay, mean/p95/max
     final delay, punctuality, interventions, security exposure) and per-vehicle mean delays.
* **Alternative flows:** unknown solution → `404`; simulation error → status `failed`. No
  cancellation and no progress stream for simulations.

### UC-10 Run a benchmark

* **Main flow:**
  1. Planner selects datasets (1–10), algorithms (subset of `fcfs, hho, ga, dhho`), repetitions
     (1–50), evaluation budget and base seed.
  2. `POST /benchmarks` → `202`. Worker runs every dataset × repetition × algorithm with seed
     `base_seed + rep` and the same `max_evals` (FCFS is run once per dataset and copied).
  3. Progress is published on the bus (WS `/ws/runs/{benchmark_id}` works for benchmarks) and
     stored in `benchmarks.progress`.
  4. On completion the raw rows, mean/std/median/min summary and Wilcoxon signed-rank table (DHHO vs
     each other algorithm on $f_1$, paired by seed) are stored.
* **Alternative flows:** `POST /benchmarks/{id}/cancel` stops after the current algorithm run
  (status `cancelled`, partial results kept); finished benchmark → `409`. CLI:
  `python -m app.benchmark.cli --config experiments/configs/quick.yaml` writes a Markdown report with figures.

### UC-11 Export results

* **Main flow:** `GET /export/runs/{id}?format=csv` → ZIP (`run.json`, `schedule.csv`,
  `pareto.csv`, `convergence.csv`, `metrics.csv`); `format=json` → one JSON bundle;
  `solution_id` selects a Pareto member. `GET /export/benchmarks/{id}?format=csv|json`.
  `GET /datasets/{id}/file` downloads the dataset in the import format.
* **Alternative flows:** unknown run/solution → `404`; bad `format` → `422`.

### UC-12 Assess safety of a schedule

* **Main flow:** `POST /safety/assess` with `{dataset_id, solution_id}` or
  `{dataset_id, schedule:[entries]}` returns `feasible`, typed violations (HC-1..HC-10),
  constraints checked, and indicators (safety risk, security risk, min headway margin, crowding
  peak, compliance %), labelled model-based. `GET /safety/constraints` lists the HC catalogue.
* **Alternative flows:** neither solution nor schedule, or unknown vehicles → `422`; unknown
  dataset/solution → `404`. A tampered schedule is reported infeasible (it is not repaired here).
