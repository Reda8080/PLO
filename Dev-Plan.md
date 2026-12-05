# Dev-Plan — Safety-Aware Multi-Objective Harris Hawks Optimization Framework for Urban and Railway Transportation Scheduling

| Field | Value |
|---|---|
| Document | `Dev-Plan.md` — central development roadmap & technical specification |
| Companion | `Handoff.md` — progress tracking (must stay synchronized with this file) |
| Version | 1.0.0 |
| Date | 2026-12-05 |
| Status | Approved for implementation — Stage A, Phase 0 not started |
| Project code name | `hawkflow` (Python package `app`, frontend `hawkflow-ui`) |
| Language | English |

---

## 0. Document Conventions

- **Tags:** every requirement, feature, phase and endpoint carries a scope tag:
  - `[MVP]` — required for the Functional MVP release (Stage A).
  - `[POST]` — post-MVP (Stage B). **Must not be started until every MVP acceptance criterion (§3.4) is checked.**
- **Checklists:** `- [ ]` = pending, `- [x]` = done. Progress is mirrored in `Handoff.md`.
- **Identifiers:** requirements are numbered `FR-<area>-<n>` (functional), `TR-<area>-<n>` (technical), `AC-<n>` (acceptance criteria), `ADR-<n>` (architectural decisions).
- **Paths** are relative to the repository root (`/home/user` in the current workspace; referred to as `<root>`).
- **Simulated metrics disclaimer:** every safety/security indicator produced by this system is **model-based or simulated**. It is never a certified real-world safety assessment. UI labels, API responses (`"metric_basis": "model-based"`) and exported reports must say so.
- **Sync rule:** any change to scope, phases, files, classes or endpoints in this document must be reflected in `Handoff.md` in the same commit (see §21).

### 0.1 Origin of requirements

This plan merges two sources:

1. **The PLO module brief** (railway-focused):
   - Mathematical modeling: trains, routes, stations, resources, decision variables, delay-minimization objective, temporal & safety constraints.
   - DHHO engine: schedule encoding, decoder, discrete HHO, feasibility validation.
   - Experimental evaluation: DHHO vs FCFS vs **Genetic Algorithm**; delays, execution time, resource utilization, safety-constraint compliance.
   - FastAPI backend (DB, CRUD, engine connection), React frontend (dashboard, network/mission management, optimization UI, Gantt & reports), integration and deployment.
2. **The framework specification** (urban + railway, multi-objective, safety & security, MVP-first, Phases 0–26).

Conflicts are resolved in §19 (ADRs). Most notably: **a simple GA baseline is part of the MVP** (ADR-004) because the module brief requires the comparison, while PSO and NSGA-II remain post-MVP.

---

## 1. Project Objective

Develop an intelligent transportation scheduling system based on **Harris Hawks Optimization (HHO)** that jointly optimizes **travel time**, **safety** and **security** for both **urban** (bus/tram lines over a road network) and **railway** (trains over block sections and station platforms) transportation networks.

The system ultimately supports static and dynamic scheduling, multi-objective optimization, transportation simulation, performance evaluation and interactive visualization.

### 1.1 Problem statement (general)

Given a transportation network (nodes, links, capacity-limited resources), a set of vehicles with predefined routes and planned timetables, and a set of mandatory safety rules, find a **timetable** (arrival/departure times at every route point, resource assignments, and passing orders on shared resources) that:

- **never** violates mandatory safety constraints (hard constraints);
- minimizes time-related costs (delay, waiting, travel time);
- minimizes model-based safety risk and security risk exposure;
- exposes the trade-off between these objectives as a **Pareto front**.

The foundation is **general resource-constrained scheduling with routing precedence** (vehicles = jobs, route legs = operations, links/platforms/bays = resources with capacity and separation rules). It is explicitly **not restricted to the Job-Shop Scheduling Problem**: operations have release times, due times, variable durations (dwell), sequence-dependent separation (headway/clearance), multi-capacity resources and alternative resources (platform/bay choice).

### 1.2 Success statement

At MVP completion a user can, on a laptop, load or generate a railway or urban scenario, configure time/safety/security objectives, run Discrete or Multi-Objective HHO, watch progress live, inspect the Gantt chart, Pareto front, convergence curve and safety indicators, compare against FCFS / standard HHO / GA, simulate the chosen schedule, and export the results — with every result reproducible from its seed.

---

## 2. Technology Stack

| Layer | Technology | Version (major) | Scope | Purpose |
|---|---|---|---|---|
| Language (backend) | Python | 3.11+ (tested on 3.11–3.13) | MVP | Engine, API |
| API | FastAPI + Uvicorn | FastAPI 0.11x, Uvicorn 0.3x | MVP | REST, WebSocket, SSE |
| Validation | Pydantic v2 + pydantic-settings | 2.x | MVP | Schemas, config |
| ORM | SQLAlchemy | 2.x | MVP | Persistence |
| Database | SQLite | 3 | MVP | Single-file local DB |
| Database | PostgreSQL (+ Alembic) | 16 | POST | Scalability (ADR-003) |
| Math | NumPy, SciPy | 2.x, 1.1x | MVP | Vector ops, Lévy flights (`scipy.special.gamma`), stats (Wilcoxon) |
| Network modelling | NetworkX | 3.x | MVP | Graph, shortest paths, route validation |
| Data | Pandas | 2.x | MVP | CSV import, benchmark tables, export |
| Simulation | SimPy | 4.x | MVP | Discrete-event simulation of schedules |
| Simulation | SUMO (TraCI) | 1.2x | POST | Microscopic urban simulation (Phase 20) |
| Exact model (optional) | PuLP + CBC | 2.x | MVP (optional) | MILP optimum on tiny instances for validation |
| Plots (offline experiments) | Matplotlib | 3.x | MVP | Experiment report figures |
| Frontend | React + TypeScript + Vite | React 18, TS 5, Vite 5/6 | MVP | SPA |
| Frontend data | TanStack Query, React Router | 5.x, 6.x | MVP | Server state, routing |
| Frontend state | Zustand | 4.x/5.x | MVP | UI state (mode, selections) |
| Styling | Tailwind CSS | 3.x | MVP | Responsive UI |
| Charts | Recharts | 2.x | MVP | Convergence, Pareto scatter, bar/box charts |
| Network graph | Cytoscape.js (`react-cytoscapejs`) | 3.x | MVP | Network visualization (read-only in MVP, editor POST) |
| Gantt / time-distance | Custom SVG components | — | MVP | Resource Gantt & train graph |
| API types | `openapi-typescript` | 7.x | MVP | Generate TS types from FastAPI OpenAPI |
| Backend tests | Pytest, pytest-cov, Hypothesis, httpx | — | MVP | Unit, property, API tests |
| Frontend tests | Vitest + Testing Library | 2.x | MVP | Component tests |
| E2E | Playwright | 1.4x | MVP (smoke) | End-to-end smoke |
| Lint/format | ruff, mypy (lenient), ESLint, Prettier | — | MVP | Code quality |

---

## 3. Minimum Viable Product (MVP)

The MVP is a functional, end-to-end, single-user, locally executed application demonstrating that Harris Hawks Optimization solves transportation scheduling problems while simultaneously optimizing time and safety/security-related objectives.

### 3.1 MVP Functional Scope

#### 3.1.1 Backend `[MVP]`

| ID | Requirement |
|---|---|
| FR-BE-01 | Standard (continuous) Harris Hawks Optimization implementation, validated on benchmark functions (Sphere, Rastrigin, Rosenbrock). |
| FR-BE-02 | Discrete HHO (DHHO) for scheduling: random-key encoding + discrete neighbourhood moves + schedule decoder. |
| FR-BE-03 | Multi-Objective HHO (MOHHO): external Pareto archive, leader selection, crowding-based archive truncation. |
| FR-BE-04 | Static railway network modelling (stations, platforms, block sections, single/double track). |
| FR-BE-05 | Static urban network modelling (stops, stop bays, road links, signalised intersections). |
| FR-BE-06 | Synthetic dataset generation (size, density, perturbation level, seed) and JSON/CSV dataset import. |
| FR-BE-07 | Transportation scheduling engine (serial schedule-generation decoder over resource timetables). |
| FR-BE-08 | Travel time, waiting time and delay computation and optimization. |
| FR-BE-09 | Basic safety risk and security risk models (model-based indicators). |
| FR-BE-10 | Mandatory safety constraint enforcement (headway, clearance, capacity, exclusivity, conflict separation). |
| FR-BE-11 | Conflict detection and independent schedule validation. |
| FR-BE-12 | Pareto front generation (+ hypervolume indicator for 2–3 objectives). |
| FR-BE-13 | Convergence history (best/mean per objective per iteration, archive size, hypervolume). |
| FR-BE-14 | Basic discrete-event simulation (SimPy) of a schedule with stochastic perturbations. |
| FR-BE-15 | Baseline comparison: FCFS, standard HHO (continuous HHO + decoder, no discrete moves) and simple GA (ADR-004). |
| FR-BE-16 | Reproducible experiments: every stochastic component seeded from a run seed. |

#### 3.1.2 FastAPI `[MVP]`

| ID | Requirement |
|---|---|
| FR-API-01 | Dataset creation, generation, import (JSON/CSV) and retrieval. |
| FR-API-02 | Optimization parameter configuration (algorithm list + JSON-Schema of parameters). |
| FR-API-03 | Optimization execution (non-blocking) and cancellation. |
| FR-API-04 | Optimization progress monitoring (WebSocket, SSE fallback, polling fallback). |
| FR-API-05 | Scheduling result retrieval (solutions, schedule entries, Pareto front, convergence, violations). |
| FR-API-06 | Simulation execution and result retrieval. |
| FR-API-07 | Benchmark execution and result retrieval. |
| FR-API-08 | Result export (CSV, JSON). |
| FR-API-09 | Input validation and uniform error handling. |

#### 3.1.3 React frontend `[MVP]`

| ID | Requirement |
|---|---|
| FR-UI-01 | Main dashboard (KPIs, recent runs, quick actions). |
| FR-UI-02 | Urban/railway transportation mode selection (global mode switch). |
| FR-UI-03 | Dataset selection, generation and import. |
| FR-UI-04 | Transportation network visualization (read-only graph). |
| FR-UI-05 | Optimization configuration panel (algorithm, parameters, seed). |
| FR-UI-06 | Time and safety/security objective configuration (enable/disable, weights, ε-bounds). |
| FR-UI-07 | Optimization execution controls (start, cancel). |
| FR-UI-08 | Progress indicators (live iteration, best objectives, ETA). |
| FR-UI-09 | Scheduling visualization using Gantt charts (+ railway time-distance diagram). |
| FR-UI-10 | Pareto front visualization (2D scatter, 3D via pairwise projections). |
| FR-UI-11 | Convergence curves. |
| FR-UI-12 | Safety and security indicators (with "model-based" label). |
| FR-UI-13 | Baseline vs optimized schedule comparison. |
| FR-UI-14 | Results export (CSV/JSON download). |

### 3.2 MVP Limitations

The MVP intentionally uses simplified transportation models:

- Small and medium-sized networks (≤ 30 nodes, ≤ 100 vehicles, ≤ 1 500 route legs).
- **Static** scheduling with **predefined vehicle routes** (no route choice).
- Synthetic or manually imported datasets.
- Configurable resource capacities and traversal times (deterministic in optimization; stochastic only in simulation).
- Configurable safety separation and conflict constraints (headway, clearance, minimum platform/bay separation, intersection inter-green).
- Simplified security risk indicators (static risk scores × exposure × time-of-day factor).
- Local execution; single user; no authentication.
- No dependency on live transportation infrastructure or external simulators.
- Safety and security indicators are **model-based**, not certified.

### 3.3 Out of MVP Scope `[POST]`

Real-time traffic data integration · Live GPS and IoT integration · Dynamic scheduling and automatic rescheduling · Infrastructure breakdown and disruption management · Advanced route optimization · Large-scale transportation networks · SUMO and external railway simulator integration · Advanced security threat modelling · Predictive analytics and machine learning · Multi-user authentication and authorization · Distributed optimization · Cloud deployment · Advanced network editing · GIS integration · Production-grade transportation control · PSO and NSGA-II baselines · PostgreSQL migration.

> **Rule:** post-MVP features must not delay MVP completion. Hooks for them (interfaces, enum values) may exist only if they cost nothing now.

### 3.4 MVP Acceptance Criteria

The MVP is complete when **all** of the following are checked (mirrored in `Handoff.md` §4):

- [ ] **AC-01** The Python backend implements a functional HHO optimization engine.
- [ ] **AC-02** HHO successfully solves discrete transportation scheduling problems.
- [ ] **AC-03** Multi-objective optimization produces valid non-dominated solutions.
- [ ] **AC-04** Both urban and railway transportation scenarios are supported.
- [ ] **AC-05** Mandatory safety constraints are enforced.
- [ ] **AC-06** Infeasible schedules are rejected or repaired.
- [ ] **AC-07** FastAPI connects the backend and frontend successfully.
- [ ] **AC-08** Users can configure and execute optimization experiments from React.
- [ ] **AC-09** Users can visualize transportation networks and scheduling results.
- [ ] **AC-10** Pareto fronts and convergence curves are displayed correctly.
- [ ] **AC-11** Optimized schedules can be compared against baseline schedules (FCFS, standard HHO, GA).
- [ ] **AC-12** Results can be exported.
- [ ] **AC-13** Core functionality is covered by automated tests (backend line coverage ≥ 80 % on `app/optimization`, `app/scheduling`, `app/safety`).
- [ ] **AC-14** Experiments are reproducible (same dataset + algorithm + params + seed ⇒ identical objectives).
- [ ] **AC-15** The application runs locally using documented setup instructions (`README.md`, `run_local.sh`).

Measurable verification for each AC is given in §18.1.

---

## 4. System Architecture

### 4.1 Architectural principles

1. **Pure engine core.** `app/core`, `app/optimization`, `app/scheduling`, `app/safety`, `app/simulation`, `app/benchmark` have **no** FastAPI, SQLAlchemy or I/O dependencies. They operate on immutable domain objects (`Instance`, `Schedule`) and NumPy arrays. This makes them testable, scriptable from `experiments/` and reusable post-MVP (distributed runs).
2. **Mode adapters, one engine.** Urban and railway differ only in how a domain network is translated into generic *resources* and *separation rules* (`RailwayAdapter`, `UrbanAdapter`). The decoder, validator, objectives and optimizers are shared.
3. **Safety by construction + independent verification.** The decoder only produces schedules satisfying hard constraints; the validator re-checks them with independent code. A solution that fails validation is repaired or rejected — never stored as feasible.
4. **Non-blocking execution.** Optimization runs in a background worker; the API returns immediately with a `run_id`; progress is pushed through an in-process `ProgressBus` to WebSocket/SSE subscribers.
5. **Configuration, not hardcoding.** Algorithm parameters are declared once (Pydantic model per algorithm) and exposed as JSON-Schema to the UI.
6. **Thin API, thin UI.** Routers translate HTTP ↔ services; services orchestrate engine + repositories. The UI renders server data; no optimization logic in the browser.

### 4.2 System architecture diagram

```mermaid
flowchart LR
    subgraph FE["React + TypeScript (Vite)"]
        UI_Pages["Pages<br/>Dashboard · Datasets · Network · Workspaces<br/>Optimization · Run detail · Comparison · History"]
        UI_Feat["Feature modules<br/>network · optimization · schedule · pareto<br/>convergence · safety · comparison · export"]
        UI_API["API client (fetch + TanStack Query)<br/>useRunProgress (WS → SSE → polling)"]
        UI_Pages --> UI_Feat --> UI_API
    end

    subgraph API["FastAPI layer"]
        Routers["REST routers /api/v1/*"]
        WS["WebSocket /ws/runs/{id}<br/>SSE /api/v1/runs/{id}/events"]
        Services["Services<br/>RunManager · InstanceBuilder · ExportService<br/>BenchmarkService · SimulationService"]
        Bus["ProgressBus (in-process pub/sub)"]
        Exec["Executor<br/>ThreadPool / ProcessPool + CancelToken"]
        Routers --> Services
        WS --> Bus
        Services --> Exec
        Exec --> Bus
    end

    subgraph ENG["Python engine (pure)"]
        Core["core<br/>Network · Vehicle · Instance · Schedule"]
        Data["datasets<br/>generator · importers"]
        Sched["scheduling<br/>RailwayAdapter · UrbanAdapter<br/>ResourceTimetable · SerialDecoder · Objectives"]
        Safety["safety<br/>HardConstraints · Validator · Repair · RiskModels"]
        Opt["optimization<br/>HHO · DHHO · MOHHO · Pareto archive"]
        Sim["simulation<br/>SimPy engine · perturbations"]
        Bench["benchmark<br/>FCFS · HHO-std · GA · runner · stats"]
        Opt --> Sched --> Safety
        Bench --> Opt
        Sim --> Core
        Sched --> Core
        Data --> Core
    end

    subgraph DB["Persistence"]
        SQLite[("SQLite<br/>hawkflow.db")]
        Files[("data/ · exports/")]
    end

    UI_API -- "HTTP JSON" --> Routers
    UI_API -- "WS / SSE" --> WS
    Services --> ENG
    Services --> Repo["Repositories (SQLAlchemy 2)"] --> SQLite
    Services --> Files
```

### 4.3 Backend architecture

| Package | Responsibility | Depends on | Must NOT depend on |
|---|---|---|---|
| `app/core` | Domain model (dataclasses), enums, seeded RNG helper, time utilities | numpy, networkx | everything else in `app` |
| `app/datasets` | Synthetic generators, JSON/CSV import/export, dataset schema validation | core, pandas | api, db |
| `app/scheduling` | Mode adapters, resource timetables, decoder, objective evaluation, MILP (optional) | core, safety (constraint defs) | api, db |
| `app/safety` | Hard-constraint definitions, validator, repair, risk models, indicators | core | optimization, api, db |
| `app/optimization` | HHO, DHHO, MOHHO, encodings, operators, Pareto utilities, registry | core, numpy, scipy | api, db |
| `app/simulation` | SimPy discrete-event simulation, perturbation models, sim metrics | core, simpy | optimization, api, db |
| `app/benchmark` | Baselines (FCFS, HHO-std, GA), experiment runner, statistics, report | optimization, scheduling, safety | api, db |
| `app/services` | Orchestration: build instance from DB, run manager, progress bus, export | engine packages, db | api routers |
| `app/db` | SQLAlchemy models, session, repositories | sqlalchemy | engine packages |
| `app/schemas` | Pydantic request/response models | pydantic | db models (map via services) |
| `app/api` | Routers, dependencies, error handlers, WebSocket/SSE endpoints | services, schemas | engine internals directly |

The key engine contract:

```python
# app/optimization/base.py
class ProblemAdapter(Protocol):
    dim: int                                   # length of the random-key vector
    n_objectives: int
    def decode(self, keys: np.ndarray) -> Schedule: ...          # always hard-feasible
    def evaluate(self, schedule: Schedule) -> np.ndarray: ...    # objective vector (minimize)
    def neighbours(self, keys: np.ndarray, rng: Generator, k: int) -> list[np.ndarray]: ...  # discrete moves

class Optimizer(Protocol):
    name: str
    def run(self, problem: ProblemAdapter, params: BaseParams, seed: int,
            callback: ProgressCallback | None = None,
            cancel: CancelToken | None = None) -> OptimizationResult: ...
```

### 4.4 Frontend architecture

```
src/
  api/          typed client (generated types + thin fetch wrappers), query keys
  hooks/        useRunProgress (WS→SSE→poll), useMode, useExport
  store/        zustand: mode (urban|railway), selected dataset, UI prefs
  components/   ui primitives (Button, Card, Table, Tabs, Badge, Modal, Spinner, EmptyState, ErrorState) + layout (AppShell, Sidebar, TopBar, ModeSwitch)
  features/     domain feature modules, each = components + hooks + small utils
     datasets/ network/ optimization/ schedule/ pareto/ convergence/ safety/ comparison/ simulation/ export/
  pages/        route-level composition only
  routes.tsx    React Router config
```

- **Server state** lives in TanStack Query; **UI state** in Zustand; **no** global Redux.
- **Types** are generated from `/openapi.json` into `src/api/schema.d.ts` (`npm run gen:api`) so Python ↔ TS stay compatible.
- **Charts:** Recharts for line/scatter/bar; custom SVG for Gantt and time-distance; Cytoscape for networks.

### 4.5 API communication flow

```mermaid
sequenceDiagram
    autonumber
    participant U as React UI
    participant A as FastAPI router
    participant RM as RunManager
    participant EX as Executor (worker)
    participant ENG as Engine (DHHO/MOHHO)
    participant BUS as ProgressBus
    participant DB as SQLite

    U->>A: POST /api/v1/runs {dataset_id, algorithm, params, objectives, seed}
    A->>A: validate (Pydantic + algorithm param schema)
    A->>RM: create_run(...)
    RM->>DB: INSERT run (status=queued)
    RM->>EX: submit(job, cancel_token)
    A-->>U: 202 Accepted {run_id, status:"queued"}
    U->>A: WS /ws/runs/{run_id} (fallback: GET /api/v1/runs/{id}/events SSE)
    A->>BUS: subscribe(run_id)
    EX->>DB: UPDATE status=running
    loop every iteration (throttled ≤ 4 msg/s)
        ENG-->>EX: callback(ProgressEvent)
        EX->>BUS: publish(run_id, event)
        BUS-->>U: {"type":"progress", iteration, best, archive_size, hv, eta_s}
    end
    opt user cancels
        U->>A: POST /api/v1/runs/{id}/cancel
        A->>RM: cancel(run_id) → token.set()
        ENG-->>EX: returns partial result at next iteration boundary
    end
    EX->>ENG: validate final solutions (Validator)
    EX->>DB: INSERT solutions, schedule entries, pareto, convergence, violations; status=completed|cancelled|failed
    EX->>BUS: publish {"type":"completed", run_id}
    BUS-->>U: completed
    U->>A: GET /api/v1/runs/{id}/pareto, /solutions/{sid}/schedule, /convergence
    A-->>U: JSON results
```

### 4.6 Optimization workflow

```mermaid
flowchart TD
    A["Dataset (JSON/CSV/generated)"] --> B["InstanceBuilder → Instance<br/>(mode, network, vehicles, rules, risk scores)"]
    B --> C{"Mode adapter"}
    C -->|railway| C1["RailwayAdapter<br/>blocks, platforms, single-track"]
    C -->|urban| C2["UrbanAdapter<br/>links, bays, intersections"]
    C1 --> D["SchedulingProblem<br/>(resources, separation rules, objectives)"]
    C2 --> D
    D --> E["Initialize hawk population<br/>random keys ∈ [0,1]^dim (+ FCFS-seeded hawk)"]
    E --> F["Decode each hawk<br/>SerialScheduleDecoder → Schedule"]
    F --> G["Evaluate objectives<br/>f1 time · f2 safety risk · f3 security risk"]
    G --> H{"Single- or multi-objective?"}
    H -->|single / weighted| I["Update rabbit (best)"]
    H -->|multi| J["Update Pareto archive<br/>dominance + crowding truncation<br/>select leader"]
    I --> K["HHO move: exploration / soft besiege / hard besiege /<br/>progressive rapid dives (Lévy) + discrete moves"]
    J --> K
    K --> L{"Stop? (iterations, evals, time, cancel)"}
    L -->|no| F
    L -->|yes| M["Validator on final solution(s)"]
    M -->|violations| N["Repair (re-decode with shift) or reject"]
    N --> M
    M -->|feasible| O["Result: best schedule / Pareto front<br/>convergence history, metrics"]
    O --> P["Optional: SimPy simulation of selected schedule"]
    O --> Q["Persist · stream · export"]
```

---

## 5. Mathematical Foundation (Unified Scheduling Model)

> Full derivations, notation tables and worked examples go into `docs/model.md` (Phase 4). This section is the binding summary.

### 5.1 Sets and parameters

| Symbol | Meaning |
|---|---|
| $N$ | Nodes: railway stations / urban stops / intersections / junctions |
| $L$ | Links: railway block sections / urban road links, $l=(u,v)$ |
| $R$ | Resources = links $\cup$ platforms (railway) / stop bays (urban) $\cup$ intersection conflict zones |
| $P_n \subseteq R$ | Alternative platforms/bays at node $n$ (≥ 1) |
| $\mathrm{cap}_r$ | Capacity of resource $r$ (1 for a block section / platform; $\ge1$ for a road link) |
| $V$ | Vehicles (trains, buses, trams) |
| $\rho_v = (n_{v,0},\dots,n_{v,m_v})$ | Predefined route of $v$ (sequence of nodes; legs $i\to i{+}1$ use link $l_{v,i}$) |
| $w_v$ | Priority weight of $v$ (e.g. intercity 3, regional 2, freight 1) |
| $r_v$ | Release (earliest departure) time of $v$ (includes initial delay/perturbation) |
| $A^0_{v,i}, D^0_{v,i}$ | Planned arrival/departure at stop $i$ |
| $\tau_{v,i}$ | Minimum running time of $v$ on leg $i$ (by vehicle type and link length/speed) |
| $\delta_{v,i}$ | Minimum dwell time at stop $i$ (0 for pass-through) |
| $h_l$ | Minimum headway on link $l$ (same direction) |
| $c_l$ | Clearance time for opposing movements on single-track link $l$ |
| $s_p$ | Minimum separation on platform/bay $p$ between consecutive occupations |
| $g_z$ | Inter-green / conflict separation for intersection conflict zone $z$ (urban) |
| $\kappa^{S}_r$ | Safety risk coefficient of resource $r$ (model-based, $\in[0,1]$) |
| $\kappa^{X}_r$ | Security risk score of resource $r$ (model-based, $\in[0,1]$) |
| $\phi(t)$ | Time-of-day security factor (e.g. night ×1.5) |
| $\mathrm{occ}_{v}$ | Load/occupancy estimate of vehicle $v$ (passengers) |

### 5.2 Decision variables

| Variable | Domain | Meaning |
|---|---|---|
| $a_{v,i}$ | $\mathbb{R}_{\ge0}$ | Actual arrival time of $v$ at stop $i$ |
| $d_{v,i}$ | $\mathbb{R}_{\ge0}$ | Actual departure time of $v$ from stop $i$ |
| $y_{v,i,p}$ | $\{0,1\}$ | 1 if $v$ uses platform/bay $p\in P_{n_{v,i}}$ at stop $i$ |
| $x_{v,v',r}$ | $\{0,1\}$ | 1 if $v$ precedes $v'$ on shared resource $r$ |

Derived: delay $\Delta_{v,i} = \max(0, a_{v,i}-A^0_{v,i})$; waiting $W_{v,i} = d_{v,i}-a_{v,i}-\delta_{v,i}$; travel time $T_v = a_{v,m_v}-d_{v,0}$.

### 5.3 Objectives (all minimized)

$$f_1 \;(\text{time}) = \alpha_1\sum_{v}\sum_{i} w_v\,\Delta_{v,i} \;+\; \alpha_2\sum_{v}\sum_{i} W_{v,i} \;+\; \alpha_3\sum_v T_v$$

Default $\alpha=(1, 0.2, 0)$: weighted delay dominates (matches the module's *delay-minimization objective*). The time objective alone is the **single-objective DHHO** target.

$$f_2 \;(\text{safety risk}) = \sum_{r\in R}\sum_{(v,v')\,\text{consecutive on } r} \kappa^S_r \cdot \max\!\Big(0,\; 1 - \tfrac{\text{gap}_{v,v',r} - \text{sep}_r}{\beta\,\text{sep}_r}\Big) \;+\; \gamma\sum_{n}\int \max(0, \text{occ}_n(t) - \theta_n)\,dt$$

- First term: **headway-margin deficit** — schedules that are legal but run *just* at minimum separation are riskier than those with buffer ($\beta$ = buffer ratio, default 0.5).
- Second term: **crowding** at nodes beyond comfort threshold $\theta_n$.
- Mandatory separations are hard constraints; $f_2$ only rewards margin **above** the legal minimum.

$$f_3 \;(\text{security risk exposure}) = \sum_{v}\sum_{i} \mathrm{occ}_v \cdot \Big(\kappa^X_{n_{v,i}}\,(d_{v,i}-a_{v,i})\,\phi(a_{v,i}) \;+\; \kappa^X_{l_{v,i}}\,(a_{v,i+1}-d_{v,i})\,\phi(d_{v,i})\Big)$$

Passenger-time spent at/through higher-risk locations and hours (e.g. long waits at poorly-rated stations at night).

**Scalarized variant** (single-objective runs and baselines): $F = \sum_k \lambda_k \tilde f_k$ with $\tilde f_k$ normalized by the FCFS value. **ε-constraint variant:** minimize $f_1$ s.t. $f_2\le\varepsilon_2$, $f_3\le\varepsilon_3$ (penalty form).

### 5.4 Hard constraints (mandatory — never traded for time)

| ID | Constraint | Formulation |
|---|---|---|
| HC-1 | No early departure / release | $d_{v,0}\ge\max(r_v, D^0_{v,0})$; $d_{v,i}\ge D^0_{v,i}$ at commercial stops |
| HC-2 | Running time | $a_{v,i+1} \ge d_{v,i} + \tau_{v,i}$ (MVP: equality allowed to be $\ge$ = speed reduction) |
| HC-3 | Dwell | $d_{v,i} \ge a_{v,i} + \delta_{v,i}$ |
| HC-4 | Same-direction headway (link) | $x_{v,v',l}=1 \Rightarrow d_{v',i'}\ge d_{v,i}+h_l \;\wedge\; a_{v',i'+1}\ge a_{v,i+1}+h_l$ (no overtaking inside a link) |
| HC-5 | Opposing movements on single track (railway) | $x_{v,v',l}=1 \Rightarrow d_{v',i'} \ge a_{v,i+1} + c_l$ |
| HC-6 | Platform/bay exclusivity | $y_{v,i,p}=y_{v',i',p}=1, x_{v,v',p}=1 \Rightarrow a_{v',i'} \ge d_{v,i}+s_p$ |
| HC-7 | Assignment | $\sum_{p\in P_n} y_{v,i,p}=1$ |
| HC-8 | Resource capacity (urban links, multi-capacity) | $\big|\{v: v \text{ occupies } r \text{ at } t\}\big| \le \mathrm{cap}_r \;\forall t$ |
| HC-9 | Intersection conflict separation (urban) | conflicting movements through zone $z$ separated by $\ge g_z$ |
| HC-10 | Ordering consistency | $x_{v,v',r}+x_{v',v,r}=1$ for every pair sharing $r$ |

Big-M linearizations of HC-4…HC-9 are used only by the optional MILP (`app/scheduling/milp.py`).

### 5.5 Mode specializations

| Aspect | Railway | Urban |
|---|---|---|
| Nodes | Stations, junctions | Stops, intersections, depots |
| Links | Block sections (single/double track) | Road links (bus lane / mixed traffic) |
| Node resources | Platforms (cap 1 each, alternatives) | Stop bays (cap 1 each, alternatives) |
| Link capacity | 1 per direction (double track) / 1 total (single track) | `cap_r ≥ 1` (lane-based) |
| Separation | Headway $h_l$, clearance $c_l$, platform separation $s_p$ | Headway (bus bunching min), bay separation, intersection inter-green $g_z$ |
| Typical vehicles | Intercity, regional, freight | Bus lines, trams |
| Delay meaning | Arrival delay vs timetable | Arrival delay vs timetable + headway regularity |
| Visual | Gantt by platform/block + **time-distance diagram** | Gantt by bay/link + headway regularity chart |

### 5.6 Solution encoding & decoding (shared by all metaheuristics)

- **Random-key vector** $z\in[0,1]^{D}$, $D = |V| + \sum_v (m_v+1)$:
  - $z_{1..|V|}$ → `argsort` → **vehicle priority permutation** $\pi$.
  - remaining keys → **platform/bay preference** at each stop: index $\lfloor z\cdot|P_n|\rfloor$.
- **SerialScheduleDecoder:** process vehicles in order $\pi$; for each vehicle walk its route and, for each leg/stop, compute the earliest time $t\ge$ the temporal lower bound (HC-1..3) such that all required intervals fit in the `ResourceTimetable` reservations with the required separations (HC-4..9). Preferred platform/bay first; if infeasible, first-fit alternative; if none before the horizon, wait (shift) at the previous node. Because a vehicle reserves its whole route before the next vehicle is processed, **no deadlock** can occur and every decoded schedule satisfies the hard constraints by construction.
- The decoder is deterministic: same keys ⇒ same schedule (reproducibility).

---

## 6. Data Models and Schemas

### 6.1 Engine domain model (`app/core`, frozen dataclasses)

```python
class Mode(StrEnum): RAILWAY = "railway"; URBAN = "urban"
class NodeKind(StrEnum): STATION="station"; JUNCTION="junction"; STOP="stop"; INTERSECTION="intersection"; DEPOT="depot"
class ResourceKind(StrEnum): LINK="link"; PLATFORM="platform"; BAY="bay"; CONFLICT_ZONE="conflict_zone"

@dataclass(frozen=True) class Node:     id: str; name: str; kind: NodeKind; x: float; y: float; security_risk: float = 0.0; crowd_threshold: int | None = None
@dataclass(frozen=True) class Link:     id: str; u: str; v: str; length_m: float; single_track: bool; capacity: int; headway_s: float; clearance_s: float; safety_risk: float; security_risk: float
@dataclass(frozen=True) class Resource: id: str; kind: ResourceKind; node_id: str | None; link_id: str | None; capacity: int; separation_s: float; safety_risk: float; security_risk: float
@dataclass(frozen=True) class VehicleType: id: str; name: str; speed_mps: float; priority_weight: float; capacity: int
@dataclass(frozen=True) class RouteStop: node_id: str; planned_arrival_s: float | None; planned_departure_s: float | None; min_dwell_s: float; commercial: bool
@dataclass(frozen=True) class Vehicle:  id: str; type_id: str; route: tuple[RouteStop, ...]; release_s: float; occupancy: int
@dataclass(frozen=True) class SafetyRules: headway_buffer_ratio: float = 0.5; platform_separation_s: float = 60; intergreen_s: float = 5; crowding_weight: float = 0.01
@dataclass(frozen=True) class Network:  mode: Mode; nodes: tuple[Node,...]; links: tuple[Link,...]; resources: tuple[Resource,...]
@dataclass(frozen=True) class Instance: id: str; name: str; mode: Mode; network: Network; vehicle_types: tuple[VehicleType,...]; vehicles: tuple[Vehicle,...]; rules: SafetyRules; horizon_s: float; time_of_day_factors: tuple[tuple[float,float,float],...]

@dataclass(frozen=True) class ScheduleEntry: vehicle_id: str; stop_index: int; node_id: str; resource_id: str; arrival_s: float; departure_s: float; link_resource_id: str | None; delay_s: float
@dataclass class Schedule: instance_id: str; entries: list[ScheduleEntry]; priority_order: list[str]
@dataclass(frozen=True) class Violation: code: str  # HC-1..HC-10
                                         vehicles: tuple[str,...]; resource_id: str | None; time_s: float; magnitude_s: float; message: str
```

### 6.2 Database tables (`app/db/models.py`, SQLAlchemy 2, SQLite)

| Table | Key columns | Notes |
|---|---|---|
| `networks` | id PK, name, mode, description, created_at | |
| `nodes` | id PK, network_id FK, code, name, kind, x, y, security_risk, crowd_threshold | unique(network_id, code) |
| `links` | id PK, network_id FK, code, from_node_id FK, to_node_id FK, length_m, single_track, capacity, headway_s, clearance_s, safety_risk, security_risk | |
| `resources` | id PK, network_id FK, code, kind, node_id FK?, link_id FK?, capacity, separation_s, safety_risk, security_risk | platforms/bays/conflict zones |
| `vehicle_types` | id PK, dataset_id FK, code, name, speed_mps, priority_weight, capacity | |
| `datasets` | id PK, network_id FK, name, mode, source (generated/imported/manual), generator_params JSON, seed, horizon_s, rules JSON, created_at | a scenario on a network |
| `vehicles` | id PK, dataset_id FK, code, type_id FK, release_s, occupancy | |
| `route_stops` | id PK, vehicle_id FK, seq, node_id FK, planned_arrival_s, planned_departure_s, min_dwell_s, commercial | unique(vehicle_id, seq) |
| `runs` | id PK (UUID str), dataset_id FK, algorithm, params JSON, objectives JSON, seed, status (queued/running/completed/cancelled/failed), progress, started_at, finished_at, runtime_s, error, engine_version | |
| `solutions` | id PK, run_id FK, rank (0 = best/knee), is_pareto, f_time, f_safety, f_security, feasible, metrics JSON | |
| `schedule_entries` | id PK, solution_id FK, vehicle_code, stop_seq, node_code, resource_code, link_resource_code, arrival_s, departure_s, delay_s | bulk-inserted |
| `convergence_points` | id PK, run_id FK, iteration, evals, best_f JSON, mean_f JSON, archive_size, hypervolume, elapsed_s | |
| `violations` | id PK, solution_id FK, code, vehicles JSON, resource_code, time_s, magnitude_s, message | should be empty for stored feasible solutions |
| `simulations` | id PK, solution_id FK, params JSON, seed, status, metrics JSON, trace JSON, created_at | |
| `benchmarks` | id PK, name, dataset_ids JSON, algorithms JSON, repetitions, budget JSON, status, summary JSON, created_at | |
| `benchmark_results` | id PK, benchmark_id FK, dataset_id, algorithm, repetition, seed, f_time, f_safety, f_security, runtime_s, utilization, n_violations, hypervolume | raw rows |

Schema creation in MVP: `Base.metadata.create_all()` at startup (ADR-003). Alembic migrations are `[POST]`.

### 6.3 Pydantic API schemas (`app/schemas/`)

```python
class NodeIn(BaseModel): code: str = Field(min_length=1, max_length=32); name: str; kind: NodeKind; x: float; y: float; security_risk: float = Field(0, ge=0, le=1); crowd_threshold: int | None = Field(None, ge=0)
class LinkIn(BaseModel): code: str; from_node: str; to_node: str; length_m: float = Field(gt=0); single_track: bool = False; capacity: int = Field(1, ge=1, le=10); headway_s: float = Field(ge=0); clearance_s: float = Field(0, ge=0); safety_risk: float = Field(0, ge=0, le=1); security_risk: float = Field(0, ge=0, le=1)
class ResourceIn(BaseModel): code: str; kind: ResourceKind; node: str | None = None; link: str | None = None; capacity: int = Field(1, ge=1); separation_s: float = Field(0, ge=0); safety_risk: float = 0; security_risk: float = 0
class NetworkIn(BaseModel): name: str; mode: Mode; nodes: list[NodeIn]; links: list[LinkIn]; resources: list[ResourceIn] = []
class RouteStopIn(BaseModel): node: str; planned_arrival_s: float | None; planned_departure_s: float | None; min_dwell_s: float = Field(0, ge=0); commercial: bool = True
class VehicleIn(BaseModel): code: str; type: str; release_s: float = Field(0, ge=0); occupancy: int = Field(0, ge=0); route: list[RouteStopIn] = Field(min_length=2)
class DatasetIn(BaseModel): name: str; network_id: int; horizon_s: float = Field(gt=0); rules: SafetyRulesIn; vehicle_types: list[VehicleTypeIn]; vehicles: list[VehicleIn]
class GenerateDatasetIn(BaseModel): mode: Mode; size: Literal["small","medium"]; n_vehicles: int | None; perturbation: Literal["none","low","medium","high"] = "low"; seed: int = 42; name: str | None
class ObjectiveConfig(BaseModel): time: ObjectiveTerm; safety: ObjectiveTerm; security: ObjectiveTerm; strategy: Literal["pareto","weighted","epsilon"] = "pareto"
class ObjectiveTerm(BaseModel): enabled: bool = True; weight: float = Field(1, ge=0); epsilon: float | None = None
class RunCreate(BaseModel): dataset_id: int; algorithm: Literal["fcfs","hho","dhho","mohho","ga"]; params: dict[str, Any] = {}; objectives: ObjectiveConfig; seed: int = Field(42, ge=0); infeasible_policy: Literal["repair","reject"] = "repair"
class RunOut(BaseModel): id: str; dataset_id: int; algorithm: str; status: RunStatus; progress: float; seed: int; params: dict; objectives: ObjectiveConfig; started_at: datetime | None; finished_at: datetime | None; runtime_s: float | None; error: str | None
class ProgressEvent(BaseModel): type: Literal["progress","completed","failed","cancelled","log"]; run_id: str; iteration: int; max_iterations: int; evals: int; best: dict[str,float]; archive_size: int | None; hypervolume: float | None; elapsed_s: float; eta_s: float | None
class SolutionOut(BaseModel): id: int; rank: int; is_pareto: bool; objectives: dict[str,float]; feasible: bool; metrics: SolutionMetrics
class SolutionMetrics(BaseModel): total_weighted_delay_s: float; avg_delay_s: float; max_delay_s: float; n_delayed: int; punctuality_pct: float; total_waiting_s: float; resource_utilization: dict[str,float]; safety_compliance_pct: float; n_violations: int; metric_basis: Literal["model-based"] = "model-based"
class ScheduleEntryOut(BaseModel): vehicle: str; stop_seq: int; node: str; resource: str; link_resource: str | None; arrival_s: float; departure_s: float; delay_s: float
class ErrorOut(BaseModel): error: ErrorBody   # ErrorBody: code, message, details, request_id
```

### 6.4 Dataset import format

**JSON** (`data/samples/railway_small.json` excerpt):

```json
{
  "format_version": "1.0",
  "name": "Railway small – single-track section",
  "mode": "railway",
  "horizon_s": 14400,
  "rules": { "headway_buffer_ratio": 0.5, "platform_separation_s": 60 },
  "network": {
    "nodes": [ {"code": "A", "name": "Alpha", "kind": "station", "x": 0, "y": 0, "security_risk": 0.1} ],
    "links": [ {"code": "A-B", "from_node": "A", "to_node": "B", "length_m": 8000, "single_track": true,
                "headway_s": 180, "clearance_s": 60, "safety_risk": 0.2, "security_risk": 0.1} ],
    "resources": [ {"code": "A.P1", "kind": "platform", "node": "A", "separation_s": 60} ]
  },
  "vehicle_types": [ {"code": "IC", "name": "Intercity", "speed_mps": 44.4, "priority_weight": 3, "capacity": 600} ],
  "vehicles": [ {"code": "IC101", "type": "IC", "release_s": 0, "occupancy": 420,
                 "route": [ {"node": "A", "planned_departure_s": 600, "min_dwell_s": 0},
                            {"node": "B", "planned_arrival_s": 840, "planned_departure_s": 900, "min_dwell_s": 60} ] } ]
}
```

**CSV** (zip or multi-file upload): `nodes.csv`, `links.csv`, `resources.csv`, `vehicle_types.csv`, `vehicles.csv`, `route_stops.csv` (columns = JSON field names; `route_stops.csv` has `vehicle,seq,node,planned_arrival_s,planned_departure_s,min_dwell_s,commercial`). Times may be given as seconds or `HH:MM[:SS]` strings; the importer normalizes to seconds.

---

## 7. Optimization Requirements

| ID | Requirement | Scope | Implemented in | Phase |
|---|---|---|---|---|
| OR-01 | Standard HHO (continuous; Heidari et al., 2019): exploration ($q\ge0.5$ random hawk, $q<0.5$ mean-position), escaping energy $E=2E_0(1-t/T)$, soft/hard besiege, progressive rapid dives with Lévy flight ($\beta=1.5$) | MVP | `optimization/hho.py` | 6 |
| OR-02 | Discrete HHO for scheduling: random keys + decoder; rapid dives replaced/augmented by discrete moves (swap, insert, block-reverse, platform-flip) guided by most-delayed vehicles; greedy acceptance; elite local search every $k$ iterations | MVP | `optimization/dhho.py`, `optimization/operators.py` | 7 |
| OR-03 | Multi-Objective HHO: external archive (max size $A$), Pareto dominance, crowding-distance truncation, leader (rabbit) selected by binary tournament on crowding from archive; supports `pareto`, `weighted`, `epsilon` strategies | MVP | `optimization/mohho.py`, `optimization/pareto.py` | 8 |
| OR-04 | Transportation scheduling (decoder over resources) | MVP | `scheduling/decoder.py` | 7, 10, 11 |
| OR-05 | Route and resource allocation — MVP: platform/bay choice only; POST: route choice | MVP (partial) / POST | `scheduling/decoder.py`; Phase 18 | 7 / 18 |
| OR-06 | Travel time & delay minimization ($f_1$) | MVP | `scheduling/objectives.py` | 4, 7 |
| OR-07 | Safety & security risk minimization ($f_2$, $f_3$) | MVP | `safety/risk.py` | 9 |
| OR-08 | Mandatory safety constraint enforcement (decoder by construction + validator + repair/reject) | MVP | `scheduling/decoder.py`, `safety/validator.py`, `safety/repair.py` | 7, 9 |
| OR-09 | Congestion management — MVP: capacity HC-8 + crowding term in $f_2$; POST: demand-responsive | MVP (basic) / POST | `safety/risk.py` | 9 / 18 |
| OR-10 | Dynamic rescheduling (event-triggered re-optimization, warm start) | POST | `optimization/rescheduler.py` | 17 |
| OR-11 | Pareto front generation + hypervolume | MVP | `optimization/pareto.py` | 8 |
| OR-12 | Convergence analysis (per-iteration history, stagnation detection) | MVP | `optimization/base.py` (`HistoryRecorder`) | 6 |
| OR-13 | Reproducibility: single `seed` → `numpy.random.Generator(PCG64(seed))`, spawned child streams per component; no global RNG; deterministic decoder | MVP | `core/rng.py` | 0, 6 |
| OR-14 | Termination: max iterations, max evaluations, time limit, cancel token, stagnation (optional) | MVP | `optimization/base.py` | 6 |
| OR-15 | Baselines FCFS, HHO-std, GA with equal evaluation budget | MVP | `benchmark/baselines/` | 15 |
| OR-16 | PSO, NSGA-II baselines | POST | `benchmark/baselines/` | 23 |

**Safety rule (non-negotiable):** mandatory safety constraints are **never** relaxed to improve time. They are not penalties in any objective; they are enforced in the decoder and verified by the validator. An infeasible solution is repaired (policy `repair`: re-decode with forced shifts at the violation point; re-validate) or discarded (policy `reject`). The stored `safety_compliance_pct` of every persisted solution must equal 100 %; anything else is a bug (test `test_no_stored_violation`).

### 7.1 Default algorithm parameters

| Algorithm | Parameter | Default | Range |
|---|---|---|---|
| HHO / DHHO / MOHHO | `population` | 30 | 5–200 |
| | `iterations` | 200 | 1–5000 |
| | `max_evals` | null (= pop × iter) | — |
| | `time_limit_s` | 60 | 1–3600 |
| | `levy_beta` | 1.5 | 1.0–2.0 |
| DHHO / MOHHO | `discrete_moves` | ["swap","insert","block_reverse","platform_flip"] | subset |
| | `local_search_every` | 10 | 0–100 (0 = off) |
| | `seed_with_fcfs` | true | bool |
| MOHHO | `archive_size` | 50 | 10–500 |
| | `leader_selection` | "crowding_tournament" | "crowding_tournament" \| "random" |
| GA | `population` 50, `generations` 100, `crossover` "ox" (p=0.9), `mutation` "swap/insert" (p=0.2), `tournament_k` 3, `elitism` 2 |
| FCFS | `order_by` | "planned_departure" | "planned_departure" \| "release" |

---

## 8. FastAPI Requirements

### 8.1 Conventions

- Base path `/api/v1`; JSON only (except uploads/downloads); OpenAPI at `/openapi.json`, docs at `/docs`.
- Times in seconds from scenario start (`*_s` fields); timestamps ISO-8601 UTC.
- Pagination: `?limit=50&offset=0` → `{ "items": [...], "total": n }`.
- Errors: uniform envelope (§13.2) with HTTP status 400/404/409/413/422/500.
- Long-running work (runs, benchmarks, simulations) returns **202 Accepted** with a resource id; never blocks the event loop.

### 8.2 Endpoint catalogue

| # | Method | Path | Request | Response | Codes | Scope |
|---|---|---|---|---|---|---|
| E01 | GET | `/health` | — | `{status, version, db}` | 200 | MVP |
| E02 | GET | `/networks` | `?mode=` | `Page[NetworkSummary]` | 200 | MVP |
| E03 | POST | `/networks` | `NetworkIn` | `NetworkOut` | 201, 422 | MVP |
| E04 | GET | `/networks/{id}` | — | `NetworkOut` | 200, 404 | MVP |
| E05 | PUT | `/networks/{id}` | `NetworkIn` | `NetworkOut` | 200, 404, 409 (in use) | MVP (whole replace) |
| E06 | DELETE | `/networks/{id}` | — | — | 204, 404, 409 | MVP |
| E07 | GET | `/networks/{id}/graph` | — | `{nodes:[{id,label,x,y,kind,risk}], edges:[{id,source,target,single_track,risk}]}` (Cytoscape-ready) | 200, 404 | MVP |
| E08 | PATCH | `/networks/{id}/nodes/{code}` etc. | partial | updated element | 200 | POST (editor, Phase 21) |
| E09 | GET | `/datasets` | `?mode=&network_id=` | `Page[DatasetSummary]` | 200 | MVP |
| E10 | POST | `/datasets` | `DatasetIn` | `DatasetOut` | 201, 422 | MVP |
| E11 | POST | `/datasets/generate` | `GenerateDatasetIn` | `DatasetOut` (creates network + dataset) | 201, 422 | MVP |
| E12 | POST | `/datasets/import` | multipart: `file` (.json / .zip of CSVs) | `DatasetOut` + `warnings[]` | 201, 400, 413, 422 | MVP |
| E13 | GET | `/datasets/{id}` | `?include=vehicles` | `DatasetOut` | 200, 404 | MVP |
| E14 | DELETE | `/datasets/{id}` | — | — | 204, 404, 409 (has runs) | MVP |
| E15 | GET | `/datasets/{id}/validate` | — | `{valid, errors[], warnings[]}` (route connectivity, times, capacities) | 200 | MVP |
| E16 | GET | `/algorithms` | — | `[{name, label, kind: single|multi|baseline, description}]` | 200 | MVP |
| E17 | GET | `/algorithms/{name}/schema` | — | JSON-Schema of params + defaults | 200, 404 | MVP |
| E18 | POST | `/runs` | `RunCreate` | `RunOut` (status `queued`) | 202, 404, 422, 429 (queue full) | MVP |
| E19 | GET | `/runs` | `?dataset_id=&algorithm=&status=` | `Page[RunOut]` | 200 | MVP |
| E20 | GET | `/runs/{id}` | — | `RunOut` (+ progress snapshot) | 200, 404 | MVP |
| E21 | POST | `/runs/{id}/cancel` | — | `RunOut` | 202, 404, 409 (finished) | MVP |
| E22 | DELETE | `/runs/{id}` | — | — | 204, 404, 409 (running) | MVP |
| E23 | GET | `/runs/{id}/events` | — | `text/event-stream` of `ProgressEvent` | 200, 404 | MVP (SSE fallback) |
| E24 | WS | `/ws/runs/{id}` | — | stream of `ProgressEvent` JSON | 101 / close 4404 | MVP |
| E25 | GET | `/runs/{id}/solutions` | `?pareto_only=true` | `[SolutionOut]` | 200, 404 | MVP |
| E26 | GET | `/runs/{id}/solutions/{sid}/schedule` | — | `{solution, entries:[ScheduleEntryOut]}` | 200, 404 | MVP |
| E27 | GET | `/runs/{id}/pareto` | — | `{objectives:[..], points:[{solution_id, f}], hypervolume, reference_point}` | 200, 404 | MVP |
| E28 | GET | `/runs/{id}/convergence` | — | `[ConvergencePointOut]` | 200, 404 | MVP |
| E29 | GET | `/runs/{id}/solutions/{sid}/violations` | — | `[ViolationOut]` | 200, 404 | MVP |
| E30 | POST | `/safety/assess` | `{dataset_id, solution_id}` or `{dataset_id, schedule: [...]}` | `{feasible, violations[], indicators{safety_risk, security_risk, min_headway_margin, crowding_peak, compliance_pct}, metric_basis}` | 200, 422 | MVP |
| E31 | POST | `/simulations` | `{solution_id, replications, perturbation:{dist, mean_s, p_incident}, seed}` | `SimulationOut` (queued) | 202, 404, 422 | MVP |
| E32 | GET | `/simulations/{id}` | — | `SimulationOut` (+ metrics: mean/95p delay, propagated delay, safety events) | 200, 404 | MVP |
| E33 | POST | `/benchmarks` | `{name, dataset_ids, algorithms, repetitions, budget:{evals}, base_seed}` | `BenchmarkOut` (queued) | 202, 422 | MVP |
| E34 | GET | `/benchmarks` / `/benchmarks/{id}` | — | `BenchmarkOut` + summary (mean±std, Wilcoxon p) | 200, 404 | MVP |
| E35 | GET | `/compare` | `?run_ids=a,b,c` | side-by-side metrics + per-vehicle delay deltas | 200, 404 | MVP |
| E36 | GET | `/export/runs/{id}` | `?format=json\|csv&solution_id=` | file download (JSON bundle or ZIP of CSVs) | 200, 404 | MVP |
| E37 | GET | `/export/benchmarks/{id}` | `?format=csv\|json` | file download | 200, 404 | MVP |
| E38 | GET | `/dashboard/summary` | — | `{counts, last_runs, best_kpis}` | 200 | MVP |
| E39 | POST | `/runs/{id}/reschedule` | disruption event | new run (warm start) | 202 | POST (Phase 17) |
| E40 | POST | `/auth/*` | — | — | — | POST (Phase 26) |

### 8.3 Execution model

- `RunManager` (singleton via FastAPI lifespan) owns a `concurrent.futures.ThreadPoolExecutor(max_workers=settings.max_concurrent_runs, default 2)`.
  - NumPy-heavy loops release the GIL partially; MVP sizes run in seconds–minutes. `ProcessPoolExecutor` is an ADR-documented switch (`EXECUTOR=process`) for heavier runs; progress then flows through a `multiprocessing.Queue` drained by a thread into the `ProgressBus`.
- `CancelToken` = `threading.Event`; optimizers check it at each iteration boundary and return the best-so-far result with `status=cancelled`.
- `ProgressBus`: `dict[run_id, set[asyncio.Queue]]`; publishing from worker threads uses `loop.call_soon_threadsafe`. Events are throttled (≥ 250 ms) and the last snapshot is cached for late subscribers and for `GET /runs/{id}`.
- Queue limit: `settings.max_queued_runs` (default 10) → 429 when exceeded.
- On startup, runs left in `running`/`queued` are marked `failed` with error `"server restarted"`.

### 8.4 Validation rules (service level, beyond Pydantic)

Route nodes must exist and consecutive nodes must be connected by a link (NetworkX `has_edge`); planned times non-decreasing along a route; `planned_departure ≥ planned_arrival + min_dwell`; each stop node has ≥ 1 platform/bay resource (auto-created if missing, with warning); risk scores in [0,1]; algorithm params validated against the algorithm's Pydantic param model; upload size ≤ `settings.max_upload_mb` (default 5).

---

## 9. Frontend Requirements

### 9.1 Pages and components

| Page / area | Route | Key components | Requirements | Scope / priority |
|---|---|---|---|---|
| Main dashboard | `/` | `KpiCards`, `RecentRunsTable`, `QuickActions`, `ModeBadge` | FR-UI-01 | MVP · P1 |
| Mode switch | global top bar | `ModeSwitch` (railway / urban) → Zustand `mode`; filters datasets/runs and selects mode-specific views | FR-UI-02 | MVP · P1 |
| Datasets | `/datasets` | `DatasetTable`, `GenerateDatasetDialog`, `ImportDatasetDialog` (drag-drop JSON/ZIP, shows warnings), `DatasetDetailDrawer` (vehicles, routes, validation) | FR-UI-03 | MVP · P1 |
| Network view | `/networks/:id` | `NetworkGraph` (Cytoscape; colour by risk, dashed single-track, node badges = platforms/bays), `ElementInspector` | FR-UI-04 | MVP · P1 |
| Railway workspace | `/railway` | dataset picker → network graph + timetable table + last run Gantt/time-distance | §7 spec | MVP · P2 |
| Urban workspace | `/urban` | dataset picker → network graph + line/stop table + headway regularity chart | §7 spec | MVP · P2 |
| Optimization | `/optimize` | `AlgorithmSelect`, `ParamsForm` (rendered from JSON-Schema), `ObjectiveConfigPanel` (enable, weight, ε, strategy), `SeedInput`, `RunControls` (Start/Cancel), `RunProgressCard` (progress bar, iteration, best f, ETA, live mini-convergence) | FR-UI-05..08 | MVP · P1 |
| Run detail | `/runs/:id` | tabs: **Schedule** (`GanttChart` by resource, `TimeDistanceDiagram` railway), **Pareto** (`ParetoScatter` with axis selector, click → select solution), **Convergence** (`ConvergenceChart`), **Safety** (`SafetyIndicators`, `ViolationsTable`, "model-based" banner), **Simulation** (`SimulationPanel`), **Export** | FR-UI-09..12, 14 | MVP · P1 |
| Comparison | `/compare` | `RunMultiSelect`, `MetricsComparisonTable`, `DelayBarChart`, `DelayDeltaByVehicle`, `ScheduleDiff` (baseline vs optimized Gantt overlay) | FR-UI-13 | MVP · P1 |
| Benchmarks | `/benchmarks` | `BenchmarkForm`, `BenchmarkSummaryTable` (mean±std, p-values), `BoxPlot` | FR-UI-13 | MVP · P2 |
| History | `/history` | `RunHistoryTable` (filters, status, re-run with same seed, delete) | §7 spec | MVP · P2 |
| Simulation controls | inside run detail | replications, perturbation distribution, seed, results chart | §7 spec | MVP · P2 |
| Network editor | `/networks/:id/edit` | drag nodes, add links/resources | §7 spec | POST (Phase 21) |
| Real-time ops view | `/live` | live positions | — | POST (Phase 22) |

### 9.2 UI quality requirements

- Responsive ≥ 1280 px primary, usable at 768 px (sidebar collapses).
- Every data view handles **loading**, **empty** and **error** states with shared components.
- Gantt: virtualized lanes for ≥ 100 resources; zoom/pan on time axis; tooltip (vehicle, node, arrival, departure, delay); delayed bars highlighted; colour per vehicle type.
- Charts readable in light theme (dark theme POST); colour-blind-safe palette; units always shown (s / min).
- Safety/security panels always show the badge **"Model-based indicator — not a certified safety assessment"**.
- Accessibility: keyboard navigation for forms/tabs, ARIA labels on charts' summary tables.

---
## 10. Development Phases

### 10.1 Phase overview

| Phase | Title | Stage | Scope | Depends on | Milestone |
|---|---|---|---|---|---|
| 0 | Project initialization and architecture setup | A | MVP | — | M0 |
| 1 | Problem definition and requirements analysis | A | MVP | 0 | M1 |
| 2 | Literature review and algorithm selection | A | MVP | 1 | M1 |
| 3 | Transportation network modelling | A | MVP | 1 | M1 |
| 4 | Mathematical formulation of objectives and constraints | A | MVP | 2, 3 | M1 |
| 5 | Dataset generation, preparation and management | A | MVP | 3, 4 | M2 |
| 6 | Standard Harris Hawks Optimization | A | MVP | 2 | M2 |
| 7 | Discrete HHO for transportation scheduling | A | MVP | 4, 5, 6 | M2 |
| 8 | Multi-objective HHO and Pareto optimization | A | MVP | 7, 9* | M3 |
| 9 | Safety & security constraints and risk assessment | A | MVP | 4, 7 | M3 |
| 10 | Railway scheduling module | A | MVP | 7, 9 | M3 |
| 11 | Urban scheduling module | A | MVP | 7, 9 | M3 |
| 12 | Basic transportation simulation engine | A | MVP | 3, 10/11 | M4 |
| 13 | FastAPI development and backend integration | A | MVP | 5, 8, 9, 10, 11, 12 | M4 |
| 14 | React frontend and interactive visualization | A | MVP | 13 | M5 |
| 15 | Baseline benchmarking | A | MVP | 8, 10, 11 | M4 |
| 16 | MVP integration, testing and validation | A | MVP | 13, 14, 15 | **M6 — Functional MVP release** |
| 17 | Dynamic scheduling and disruption management | B | POST | 16 | M7 |
| 18 | Advanced route and resource allocation | B | POST | 16 | M7 |
| 19 | Advanced safety and security risk modelling | B | POST | 16 | M7 |
| 20 | External simulator integration (SUMO, railway) | B | POST | 16, 12 | M8 |
| 21 | Advanced frontend and network editing | B | POST | 16 | M8 |
| 22 | Real-time transportation data integration | B | POST | 17, 20 | M8 |
| 23 | Extended benchmarking (GA tuning, PSO, NSGA-II) | B | POST | 16 | M7 |
| 24 | Performance optimization and scalability | B | POST | 16, 23 | M9 |
| 25 | Extended testing and scientific validation | B | POST | 17–24 | M9 |
| 26 | Production deployment and documentation | B | POST | 25 | **M10 — Complete research platform** |

\* Phase 8 needs the $f_2$/$f_3$ evaluators from Phase 9 for full tri-objective runs; it can start with $f_1$ + a stub second objective and integrate when Phase 9 lands. Recommended execution order: 0 → 1 → 2 ∥ 3 → 4 → 5 ∥ 6 → 7 → 9 → 8 → 10 ∥ 11 → 15 ∥ 12 → 13 → 14 → 16.

Mapping to the PLO module brief: *Mathematical modeling* = Phases 3–4 · *DHHO engine* = Phases 6–7, 9 (validator) · *Experimental evaluation* = Phase 15 · *Backend* = Phase 13 · *Frontend* = Phase 14 · *Integration & deployment* = Phase 16 (local deployment).

---

### Phase 0 — Project Initialization and Architecture Setup `[MVP]`

**Objective.** Create a runnable skeleton (backend + frontend + tooling) that embodies the architecture in §4, so every later phase only adds code inside agreed packages.

**Functional requirements.**
- FR-0.1 `GET /api/v1/health` returns `{status:"ok", version, db:"ok"}`.
- FR-0.2 Frontend shell renders the app layout with sidebar, top bar and mode switch, and shows backend health.

**Technical requirements.**
- TR-0.1 Python 3.11+ virtualenv; `backend/pyproject.toml` (ruff, mypy, pytest config); `requirements.txt` and `requirements-dev.txt` pinned with `~=`.
- TR-0.2 Vite React-TS app in `frontend/`, Tailwind, ESLint/Prettier, Vitest, dev proxy `/api` → `http://localhost:8000`.
- TR-0.3 `app/config.py` with pydantic-settings, `.env.example`.
- TR-0.4 Seeded RNG utility `app/core/rng.py` (`make_rng(seed)`, `spawn(rng, n)`).
- TR-0.5 Structured logging setup (`app/logging_config.py`).
- TR-0.6 `git init`, `.gitignore` (venv, node_modules, `*.db`, `exports/`, `experiments/results/`), `.editorconfig`.

**Tasks.**
- [ ] 0.1 Create directory tree of §11 (empty `__init__.py` files, placeholder READMEs for `docs/`).
- [ ] 0.2 Backend: `app/main.py` with `create_app()` factory, lifespan hook (DB init, RunManager start/stop), CORS for `http://localhost:5173`, `/api/v1` router, health router.
- [ ] 0.3 `app/db/session.py` (engine, `SessionLocal`, `get_db` dependency), `app/db/base.py` (`DeclarativeBase`).
- [ ] 0.4 `app/exceptions.py` base hierarchy and `app/api/errors.py` handlers (§13).
- [ ] 0.5 Frontend: scaffold with `npm create vite@latest frontend -- --template react-ts`; add Tailwind, React Router, TanStack Query, Zustand, Recharts; create `AppShell`, `Sidebar`, `TopBar`, `ModeSwitch`, `HealthIndicator`.
- [ ] 0.6 `npm run gen:api` script (openapi-typescript against `http://localhost:8000/openapi.json` → `src/api/schema.d.ts`).
- [ ] 0.7 `run_local.sh` (dev mode: start uvicorn `--reload` + `npm run dev`; prod mode: build frontend, FastAPI serves `frontend/dist` at `/`).
- [ ] 0.8 `README.md` with setup steps; `Makefile` targets: `setup`, `dev`, `test`, `lint`, `build`, `run`.
- [ ] 0.9 Initialize `Handoff.md` status to Phase 0 in progress.

**Files/directories.** `backend/app/{main.py,config.py,logging_config.py,exceptions.py}`, `backend/app/core/rng.py`, `backend/app/db/{base.py,session.py}`, `backend/app/api/{__init__.py,errors.py,deps.py}`, `backend/app/api/routers/health.py`, `backend/tests/{conftest.py,test_health.py}`, `frontend/*`, `run_local.sh`, `Makefile`, `README.md`, `.env.example`, `.gitignore`.

**Core classes/functions.** `create_app() -> FastAPI`, `Settings(BaseSettings)`, `get_settings()`, `get_db()`, `make_rng(seed:int) -> np.random.Generator`, `spawn_rngs(rng, n) -> list[Generator]`, `HawkflowError`, `configure_logging(level)`.

**Dependencies/prerequisites.** Python 3.11+, Node 20+, npm.

**Deliverables.** Running skeleton; CI-ready commands (`make test`, `make lint`).

**Testing.** `test_health_ok` (TestClient); Vitest `AppShell.test.tsx` renders sidebar & mode switch; `make lint` passes.

**Acceptance criteria.**
- `make dev` starts both servers; the UI shows "Backend: OK".
- `make test` passes on a clean clone.

**Completion checklist.**
- [ ] Skeleton tree created
- [ ] Health endpoint + test
- [ ] Frontend shell + test
- [ ] Lint/format configured
- [ ] `run_local.sh`, `Makefile`, `README.md`
- [ ] `Handoff.md` updated

---

### Phase 1 — Problem Definition and Requirements Analysis `[MVP]`

**Objective.** Freeze the problem statement, actors, use cases, requirement IDs and scope boundaries so implementation phases have unambiguous targets.

**Functional requirements.** FR-1.1 A requirements document listing every FR/TR/AC from §3 with traceability to phases.

**Technical requirements.** TR-1.1 Requirements are versioned in `docs/requirements.md`; traceability matrix in Markdown table.

**Tasks.**
- [ ] 1.1 Write problem statement for railway and urban cases (from §1.1, §5.5).
- [ ] 1.2 Define actors (single *Planner/Researcher* user) and use cases UC-01…UC-12: create/generate/import dataset, view network, configure objectives, run optimization, monitor, cancel, inspect schedule, inspect Pareto, compare baseline, simulate, benchmark, export.
- [ ] 1.3 Define KPIs: total weighted delay, avg/max delay, punctuality (≤ 180 s railway / ≤ 120 s urban), waiting time, travel time, resource utilization, safety compliance %, min headway margin, security exposure, hypervolume, runtime.
- [ ] 1.4 Build traceability matrix FR → phase → test.
- [ ] 1.5 Confirm MVP limits (§3.2) and out-of-scope list (§3.3).

**Files.** `docs/requirements.md`, `docs/use-cases.md`.

**Core classes/functions.** — (documentation phase)

**Dependencies.** Phase 0.

**Deliverables.** Requirements & use-case documents, KPI definitions.

**Testing.** Review checklist: every AC maps to ≥ 1 test ID in §14.

**Acceptance criteria.** Every FR in §3.1 has an owner phase and a verification method.

**Completion checklist.**
- [ ] Problem statement
- [ ] Use cases UC-01..UC-12
- [ ] KPI definitions
- [ ] Traceability matrix
- [ ] `Handoff.md` updated

---

### Phase 2 — Literature Review and Algorithm Selection `[MVP]`

**Objective.** Ground the algorithmic choices (HHO variants, discretization, multi-objective handling, baselines) in literature and document why they were chosen.

**Functional requirements.** FR-2.1 A concise review with justified selections for: discretization scheme, MO archive strategy, baselines, performance indicators, statistical tests.

**Technical requirements.** TR-2.1 References in BibTeX `docs/references.bib`; review in `docs/literature-review.md` (≤ 10 pages).

**Tasks.**
- [ ] 2.1 HHO original (Heidari et al., 2019, *Future Generation Computer Systems*) — equations for exploration, energy, four besiege strategies, Lévy flight.
- [ ] 2.2 Discrete/binary/permutation HHO variants for scheduling (random-key, transfer functions, swap-based) — select **random-key + discrete local moves** (ADR-005).
- [ ] 2.3 Multi-objective HHO variants (MOHHO with archive/grid) and MOEA references (NSGA-II, MOPSO) — select **archive + crowding distance** (ADR-006).
- [ ] 2.4 Railway timetabling/rescheduling (train timetabling problem, conflict resolution, alternative graph) and urban bus scheduling/holding control — position the unified resource model.
- [ ] 2.5 Safety/security risk modelling in transport scheduling (headway buffers, crowding, exposure-based security risk).
- [ ] 2.6 Evaluation methodology: equal evaluation budgets, ≥ 30 runs, Wilcoxon signed-rank, Friedman (POST), hypervolume, IGD (POST).
- [ ] 2.7 Record decisions as ADRs (§19).

**Files.** `docs/literature-review.md`, `docs/references.bib`, `docs/adr/ADR-005-encoding.md`, `docs/adr/ADR-006-mo-archive.md`.

**Dependencies.** Phase 1.

**Deliverables.** Literature review, algorithm selection summary, ADRs.

**Testing.** Not applicable (documentation); peer review checklist.

**Acceptance criteria.** Each algorithmic component in §7 cites at least one source and has an ADR or rationale.

**Completion checklist.**
- [ ] HHO equations documented
- [ ] Discretization selected (ADR-005)
- [ ] MO strategy selected (ADR-006)
- [ ] Baselines & metrics justified
- [ ] `Handoff.md` updated

---

### Phase 3 — Transportation Network Modelling `[MVP]`

**Objective.** Implement the domain model (§6.1) and graph utilities for both railway and urban networks.

**Functional requirements.**
- FR-3.1 Represent nodes, links, resources (platforms/bays/conflict zones), vehicle types, vehicles and routes.
- FR-3.2 Validate route connectivity and resource existence.
- FR-3.3 Build a NetworkX `DiGraph` from a `Network` (railway double-track = two directed edges sharing no resource; single-track = two directed edges sharing one resource).

**Technical requirements.**
- TR-3.1 Frozen dataclasses with `__post_init__` validation; IDs as strings.
- TR-3.2 Precomputed indices (`Instance.index`: node→resources, link lookup by (u,v), vehicle→legs) built once, cached.
- TR-3.3 Running time $\tau_{v,i} = \lceil \text{length}/\text{speed} \rceil$ (+ optional acceleration margin).

**Tasks.**
- [ ] 3.1 `core/enums.py`, `core/network.py` (Node, Link, Resource, Network), `core/vehicle.py` (VehicleType, RouteStop, Vehicle), `core/instance.py` (Instance, SafetyRules, InstanceIndex), `core/schedule.py` (ScheduleEntry, Schedule, Violation).
- [ ] 3.2 `core/graph.py`: `to_networkx(network)`, `validate_route(graph, route) -> list[str]`, `shortest_path_length`.
- [ ] 3.3 `core/timeutil.py`: `parse_time("HH:MM[:SS]"|float) -> float`, `fmt_time(s)`.
- [ ] 3.4 Auto-generation of default platforms/bays when a stop node has none (with warning).
- [ ] 3.5 Running-time computation `running_time(vehicle_type, link)`.

**Files.** `backend/app/core/{enums,network,vehicle,instance,schedule,graph,timeutil}.py`, `backend/tests/unit/core/test_network.py`, `test_graph.py`.

**Core classes/functions.** `Network`, `Instance`, `InstanceIndex.build(instance)`, `to_networkx`, `validate_route`, `running_time`, `parse_time`.

**Dependencies.** Phase 1 (definitions).

**Deliverables.** Domain model package with full unit tests.

**Testing.** Construction/validation errors (missing node, disconnected route, negative length); single vs double track graph shape; `parse_time` round-trip; index correctness.

**Acceptance criteria.** A railway and an urban toy instance (≤ 5 nodes) can be built in code and validated; 100 % of `core` public functions tested.

**Completion checklist.**
- [ ] Domain dataclasses
- [ ] Graph utilities
- [ ] Index & running times
- [ ] Unit tests (≥ 90 % coverage of `core`)
- [ ] `Handoff.md` updated

---

### Phase 4 — Mathematical Formulation of Scheduling Objectives and Constraints `[MVP]`

**Objective.** Formalize the model of §5 in `docs/model.md` and implement objective evaluation for $f_1$ plus the optional exact MILP for tiny instances.

**Functional requirements.**
- FR-4.1 Complete mathematical model document (sets, parameters, variables, objectives, HC-1..HC-10, mode specializations, encoding).
- FR-4.2 `TimeObjective` computing $f_1$ and its components from a `Schedule`.
- FR-4.3 MILP (PuLP) for ≤ 8 vehicles, single objective $f_1$, used to validate the decoder and measure optimality gap.

**Technical requirements.**
- TR-4.1 Objective evaluation vectorized with NumPy over schedule arrays (`ScheduleArrays`: arrival, departure, planned, weights).
- TR-4.2 MILP optional dependency (`pulp`); tests skipped if not installed (`pytest.importorskip`).

**Tasks.**
- [ ] 4.1 Write `docs/model.md` (notation table, objectives, constraints with big-M forms, assumptions, worked 3-train example).
- [ ] 4.2 `scheduling/objectives.py`: `ObjectiveConfig`, `TimeObjective.evaluate(schedule, instance) -> TimeBreakdown`, `ObjectiveEvaluator` composing enabled objectives into a vector (safety/security plugged in Phase 9).
- [ ] 4.3 `scheduling/metrics.py`: delays, punctuality, waiting, travel time, utilization per resource.
- [ ] 4.4 `scheduling/milp.py`: `build_milp(instance)`, `solve_milp(instance, time_limit_s) -> Schedule | None`.
- [ ] 4.5 Normalization helper (`normalize_by_reference(f, f_ref)`).

**Files.** `docs/model.md`, `backend/app/scheduling/{objectives,metrics,milp}.py`, tests `tests/unit/scheduling/test_objectives.py`, `test_milp.py`.

**Core classes/functions.** `ObjectiveEvaluator`, `TimeObjective`, `TimeBreakdown`, `compute_metrics(schedule, instance) -> ScheduleMetrics`, `solve_milp`.

**Dependencies.** Phases 2, 3.

**Deliverables.** Model document; objective & metrics code; MILP validator.

**Testing.** Hand-computed $f_1$ on a 3-vehicle example; utilization in [0,1]; MILP solution passes all hard constraints (validator from Phase 9 re-runs it later).

**Acceptance criteria.** `docs/model.md` reviewed; objective values match hand calculation to 1e-6.

**Completion checklist.**
- [ ] Model document
- [ ] Time objective & metrics
- [ ] MILP (optional) + tests
- [ ] `Handoff.md` updated

---

### Phase 5 — Dataset Generation, Preparation and Management `[MVP]`

**Objective.** Provide reproducible synthetic railway and urban scenarios plus JSON/CSV import/export.

**Functional requirements.**
- FR-5.1 `generate_railway(size, n_vehicles, perturbation, seed)`: line of 6 (small) / 12 (medium) stations, one single-track section, one junction branch, 2–4 platforms per station, mix IC/regional/freight, clock-face timetable, initial delays per perturbation level.
- FR-5.2 `generate_urban(size, n_vehicles, perturbation, seed)`: grid 4×4 (small) / 6×6 (medium) intersections, 3–6 bus lines, stop bays, signalised intersections with conflict zones, headway-based timetable, bunching perturbations.
- FR-5.3 Import JSON (format §6.4) and CSV bundle; export the same formats.
- FR-5.4 Shipped samples: `railway_small.json`, `railway_medium.json`, `urban_small.json`, `urban_medium.json`, `railway_tiny_milp.json` (≤ 6 trains).

**Technical requirements.**
- TR-5.1 Generators are pure functions of their arguments (same seed ⇒ byte-identical JSON).
- TR-5.2 Import uses Pydantic models `DatasetFile` for validation; returns `(Instance, warnings)`.
- TR-5.3 Perturbation levels: none 0 %, low 10 % of vehicles delayed U(60,300) s, medium 25 % U(120,600), high 40 % U(300,1200).
- TR-5.4 Security risk scores and time-of-day factors generated from seeded distributions and flagged `synthetic: true`.

**Tasks.**
- [ ] 5.1 `datasets/schemas_io.py` (file-format Pydantic models, version check).
- [ ] 5.2 `datasets/generator.py` (railway & urban generators, `GeneratorParams`).
- [ ] 5.3 `datasets/importers.py` (`load_json`, `load_csv_bundle`, `to_instance`), `datasets/exporters.py` (`dump_json`, `dump_csv_bundle`).
- [ ] 5.4 Generate and commit samples into `data/samples/`.
- [ ] 5.5 CLI: `python -m app.datasets.cli generate --mode railway --size small --seed 42 -o data/samples/railway_small.json`.

**Files.** `backend/app/datasets/{schemas_io,generator,importers,exporters,cli}.py`, `data/samples/*.json`, `data/samples/csv/railway_small/*.csv`, tests `tests/unit/datasets/*`.

**Core classes/functions.** `generate_railway`, `generate_urban`, `GeneratorParams`, `DatasetFile`, `load_json`, `load_csv_bundle`, `dump_json`, `dump_csv_bundle`.

**Dependencies.** Phases 3, 4.

**Deliverables.** Generators, I/O, five sample datasets.

**Testing.** Determinism (hash of output for fixed seed); JSON round-trip (dump → load equals); CSV round-trip; invalid file → explicit errors (missing node, bad time format); every generated route passes `validate_route`.

**Acceptance criteria.** All samples load, validate and round-trip; generator determinism test passes.

**Completion checklist.**
- [ ] Railway generator
- [ ] Urban generator
- [ ] JSON/CSV import & export
- [ ] Sample datasets committed
- [ ] Tests
- [ ] `Handoff.md` updated

---

### Phase 6 — Standard Harris Hawks Optimization `[MVP]`

**Objective.** Implement canonical continuous HHO with the shared optimizer infrastructure (params, history, callbacks, termination, cancellation, seeding).

**Functional requirements.**
- FR-6.1 HHO minimizes any `ContinuousProblem(dim, lb, ub, f)`.
- FR-6.2 Records convergence history; supports progress callback and cancel token.
- FR-6.3 Validated on Sphere, Rastrigin, Rosenbrock, Ackley (dim 30).

**Technical requirements.**
- TR-6.1 Equations (Heidari et al. 2019):
  - $E_0\sim U(-1,1)$, $E = 2E_0(1-t/T)$.
  - $|E|\ge1$: $q\ge0.5$: $X(t{+}1)=X_{rand}-r_1|X_{rand}-2r_2X|$; $q<0.5$: $X(t{+}1)=(X_{rabbit}-X_m)-r_3(LB+r_4(UB-LB))$.
  - $|E|<1$, $r\ge0.5$, $|E|\ge0.5$: soft besiege $X=\Delta X - E|JX_{rabbit}-X|$, $J=2(1-r_5)$.
  - $r\ge0.5$, $|E|<0.5$: hard besiege $X=X_{rabbit}-E|\Delta X|$.
  - $r<0.5$, $|E|\ge0.5$: soft besiege with progressive rapid dives, $Y=X_{rabbit}-E|JX_{rabbit}-X|$, $Z=Y+S\cdot LF(D)$, greedy select.
  - $r<0.5$, $|E|<0.5$: hard besiege with dives, $Y=X_{rabbit}-E|JX_{rabbit}-X_m|$, $Z=Y+S\cdot LF(D)$.
  - Lévy: $LF=0.01\frac{u\sigma}{|v|^{1/\beta}}$, $\sigma=\left(\frac{\Gamma(1+\beta)\sin(\pi\beta/2)}{\Gamma(\frac{1+\beta}{2})\beta 2^{(\beta-1)/2}}\right)^{1/\beta}$.
- TR-6.2 Vectorized per-population where possible; per-hawk branching acceptable.
- TR-6.3 Single `Generator` passed in; no `np.random.*` global calls (enforced by a ruff ban rule / grep test).

**Tasks.**
- [ ] 6.1 `optimization/base.py`: `BaseParams`, `TerminationCriteria`, `ProgressEvent` dataclass, `ProgressCallback`, `CancelToken`, `HistoryRecorder`, `OptimizationResult`, `Optimizer` protocol, `ProblemAdapter` protocol.
- [ ] 6.2 `optimization/operators.py`: `levy_flight(rng, dim, beta)`.
- [ ] 6.3 `optimization/hho.py`: `HHOParams`, `HarrisHawksOptimizer.run(problem, params, seed, callback, cancel)`.
- [ ] 6.4 `optimization/test_functions.py`: Sphere, Rastrigin, Rosenbrock, Ackley.
- [ ] 6.5 `optimization/registry.py`: `register(name, cls, params_model, kind)`, `get_optimizer(name)`, `list_algorithms()`, `params_schema(name)`.

**Files.** `backend/app/optimization/{base,operators,hho,test_functions,registry}.py`, tests `tests/unit/optimization/test_hho.py`, `test_levy.py`, `test_reproducibility.py`.

**Core classes/functions.** `HarrisHawksOptimizer`, `HHOParams`, `OptimizationResult(best_x, best_f, history, evals, runtime_s, status)`, `HistoryRecorder.record(iteration, pop_f, best_f, evals)`, `levy_flight`.

**Dependencies.** Phase 2 (equations), Phase 0 (rng).

**Deliverables.** Working continuous HHO + optimizer infrastructure.

**Testing.** Sphere dim 30, pop 30, 500 iters → best < 1e-10 (HHO typically reaches ~0); Rastrigin best < 1 in ≥ 80 % of 10 seeds; same seed ⇒ identical history; cancel token stops within one iteration; callback invoked once per iteration; bounds respected.

**Acceptance criteria.** Benchmark tests pass; reproducibility test passes. (**AC-01** partially satisfied.)

**Completion checklist.**
- [ ] Optimizer infrastructure
- [ ] Lévy flight
- [ ] HHO
- [ ] Registry
- [ ] Benchmark-function tests
- [ ] `Handoff.md` updated

---

### Phase 7 — Discrete HHO Adaptation for Transportation Scheduling `[MVP]`

**Objective.** Encode schedules, build the feasible-by-construction decoder, and adapt HHO into DHHO that solves the single-objective ($f_1$ or weighted) scheduling problem.

**Functional requirements.**
- FR-7.1 `RandomKeyEncoding` mapping keys ↔ (priority permutation, platform/bay preferences) and `encode_permutation(π)` for seeding (e.g. FCFS hawk).
- FR-7.2 `ResourceTimetable`: per-resource sorted reservation intervals with direction tags; `earliest_fit(resource, t_min, duration, direction, separation)`.
- FR-7.3 `SerialScheduleDecoder.decode(keys) -> Schedule` satisfying HC-1..HC-10.
- FR-7.4 `SchedulingProblem` implementing `ProblemAdapter` (dim, decode, evaluate, neighbours).
- FR-7.5 `DiscreteHHO`: HHO dynamics on keys + discrete moves + greedy acceptance + periodic elite local search.

**Technical requirements.**
- TR-7.1 Decoder complexity target $O(|legs| \cdot \log k)$ per decode via `bisect` on interval lists; medium instance decode ≤ 20 ms.
- TR-7.2 Decoder handles: same-direction headway on entry and exit (no overtaking), single-track opposing clearance, multi-capacity links (count overlap ≤ cap), platform/bay separation, intersection conflict zones (urban), horizon overflow (schedule beyond horizon allowed but flagged in metrics).
- TR-7.3 Discrete moves operate on the permutation then re-encode keys preserving relative key order: `swap(i,j)`, `insert(i→j)`, `block_reverse(i..j)`, `platform_flip(stop)`; moves biased toward the top-k delayed vehicles (`delay-guided`).
- TR-7.4 DHHO mapping: exploration → continuous HHO update on keys (clip to [0,1]); soft/hard besiege → continuous update; **rapid dives** → candidate $Y$ (continuous), candidate $Z$ = best of `k` delay-guided discrete neighbours of $Y$; greedy selection as in HHO.
- TR-7.5 Fitness cache (LRU keyed on permutation+platform tuple) to avoid re-decoding duplicates.

**Tasks.**
- [ ] 7.1 `optimization/encoding.py`: `RandomKeyEncoding(n_vehicles, platform_slots)`, `keys_to_solution`, `solution_to_keys`.
- [ ] 7.2 `scheduling/resources.py`: `Reservation`, `ResourceTimetable` (`reserve`, `earliest_fit`, `occupancy(t)`, `intervals(resource)`).
- [ ] 7.3 `scheduling/decoder.py`: `SerialScheduleDecoder(instance, adapter_rules)`; `_schedule_vehicle(v, platform_prefs)`; iterative earliest-time search across leg + next platform jointly; fallback platform logic.
- [ ] 7.4 `scheduling/problem.py`: `SchedulingProblem(instance, objective_evaluator, encoding)`.
- [ ] 7.5 `optimization/operators.py`: add discrete moves + `delay_guided_neighbours`.
- [ ] 7.6 `optimization/dhho.py`: `DHHOParams`, `DiscreteHarrisHawksOptimizer`.
- [ ] 7.7 Register `dhho`, `hho` (HHO-std = continuous HHO + decoder, no discrete moves) in the registry.

**Files.** `backend/app/optimization/{encoding,dhho}.py`, `backend/app/scheduling/{resources,decoder,problem}.py`, tests `tests/unit/scheduling/test_resources.py`, `test_decoder.py`, `tests/unit/optimization/test_dhho.py`, `test_encoding.py`.

**Core classes/functions.** `RandomKeyEncoding`, `ResourceTimetable.earliest_fit`, `SerialScheduleDecoder.decode`, `SchedulingProblem`, `DiscreteHarrisHawksOptimizer`, `swap_move`, `insert_move`, `block_reverse_move`, `platform_flip_move`.

**Dependencies.** Phases 4, 5, 6. (Validator in Phase 9 is used to verify decoder outputs — implement a minimal `quick_check` here, full validator in Phase 9.)

**Deliverables.** DHHO solving railway_small/urban_small for $f_1$.

**Testing.**
- Property test (Hypothesis): for 200 random key vectors on each sample dataset, decoded schedule has **zero** violations (validator) — the core safety-by-construction guarantee.
- Encoding round-trip: `solution_to_keys(keys_to_solution(k))` yields the same permutation.
- Decoder determinism.
- `earliest_fit` edge cases (touching intervals, separation, opposing directions, capacity 2).
- DHHO on railway_small with perturbation `medium` beats FCFS $f_1$ in ≥ 9/10 seeds; on `railway_tiny_milp` gap to MILP ≤ 5 % (if PuLP installed).

**Acceptance criteria.** **AC-02** satisfied; property test passes.

**Completion checklist.**
- [ ] Encoding
- [ ] Resource timetables
- [ ] Decoder (railway + urban rules)
- [ ] SchedulingProblem adapter
- [ ] DHHO + discrete moves
- [ ] Property & performance tests
- [ ] `Handoff.md` updated

---

### Phase 8 — Multi-Objective HHO and Pareto Optimization `[MVP]`

**Objective.** Extend DHHO to multiple objectives ($f_1$ time, $f_2$ safety risk, $f_3$ security risk) producing a valid Pareto front.

**Functional requirements.**
- FR-8.1 `ParetoArchive`: insert with dominance filtering, crowding-distance truncation to `archive_size`, leader selection.
- FR-8.2 `MOHHO` with strategies `pareto` (archive), `weighted` (scalarized, normalized by FCFS reference) and `epsilon` (penalized ε-constraints on $f_2$, $f_3$).
- FR-8.3 Hypervolume (2D exact; 3D via `hv` slicing algorithm, ≤ 200 points) with reference point = 1.1 × nadir of archive ∪ FCFS.
- FR-8.4 Knee-point / best-compromise selection (min normalized distance to ideal) marked as `rank=0` solution.

**Technical requirements.**
- TR-8.1 Each hawk's "rabbit" is a leader from the archive (crowding tournament) — preserves diversity.
- TR-8.2 Greedy acceptance in dives uses Pareto dominance; non-dominated ties resolved randomly.
- TR-8.3 Archive stores keys + objective vectors + decoded schedule reference (schedules re-decoded on demand to save memory).
- TR-8.4 History records archive size and hypervolume per iteration.

**Tasks.**
- [ ] 8.1 `optimization/pareto.py`: `dominates`, `non_dominated_sort` (fast), `crowding_distance`, `ParetoArchive`, `hypervolume_2d`, `hypervolume_3d`, `knee_point`.
- [ ] 8.2 `optimization/mohho.py`: `MOHHOParams`, `MultiObjectiveHHO`.
- [ ] 8.3 Scalarization helpers in `scheduling/objectives.py` (`weighted`, `epsilon_penalty`).
- [ ] 8.4 Register `mohho`.

**Files.** `backend/app/optimization/{pareto,mohho}.py`, tests `tests/unit/optimization/test_pareto.py`, `test_mohho.py`.

**Core classes/functions.** `ParetoArchive.add(x, f) -> bool`, `ParetoArchive.select_leader(rng)`, `crowding_distance(F)`, `hypervolume(F, ref)`, `MultiObjectiveHHO.run(...) -> MOOptimizationResult(archive, history, ...)`.

**Dependencies.** Phase 7; Phase 9 for real $f_2$/$f_3$ (use stub objective in tests until then).

**Deliverables.** MOHHO producing Pareto fronts for railway and urban samples.

**Testing.** Dominance unit tests; archive never contains dominated points (property test); crowding distance on known sets; HV of known 2D fronts; MOHHO on ZDT1 (continuous sanity, keys only) achieves HV ≥ 0.6; on railway_small archive size ≥ 5 and all members feasible.

**Acceptance criteria.** **AC-03** satisfied: every returned front is mutually non-dominated and every member validated feasible.

**Completion checklist.**
- [ ] Pareto utilities
- [ ] Archive & leader selection
- [ ] MOHHO (pareto / weighted / epsilon)
- [ ] Hypervolume & knee point
- [ ] Tests
- [ ] `Handoff.md` updated

---
### Phase 9 — Safety and Security Constraints and Risk Assessment `[MVP]`

**Objective.** Implement the independent validator for hard constraints, the repair/reject policy, and model-based safety ($f_2$) and security ($f_3$) risk indicators.

**Functional requirements.**
- FR-9.1 `ScheduleValidator.validate(schedule, instance) -> list[Violation]` checking HC-1..HC-10 **independently from the decoder** (different code path: pairwise interval sweep per resource).
- FR-9.2 `RepairOperator.repair(schedule) -> Schedule`: shift-forward repair from the first violation, re-validate; max `n` passes; else reject.
- FR-9.3 `SafetyRiskModel` ($f_2$): headway-margin deficit + crowding term.
- FR-9.4 `SecurityRiskModel` ($f_3$): occupancy-weighted exposure × risk × time-of-day factor.
- FR-9.5 `SafetyIndicators`: compliance % (checked constraint instances satisfied / total), min headway margin, # near-minimum separations (< buffer), crowding peak, security exposure by node top-5. All tagged `metric_basis="model-based"`.

**Technical requirements.**
- TR-9.1 Validator is O(Σ_r k_r log k_r) using sorted occupations per resource.
- TR-9.2 Tolerance `eps = 1e-6 s` for floating comparisons (configurable).
- TR-9.3 Constraint codes stable (HC-1..HC-10) and documented — used by API/UI.
- TR-9.4 Risk models parameterized by `SafetyRules` and resource risk scores; no hidden constants.

**Tasks.**
- [ ] 9.1 `safety/constraints.py`: `ConstraintCode` enum + descriptions; constraint-instance counting for compliance %.
- [ ] 9.2 `safety/validator.py`: `ScheduleValidator`.
- [ ] 9.3 `safety/repair.py`: `RepairOperator`, `apply_policy(schedule, policy) -> (Schedule | None, list[Violation])`.
- [ ] 9.4 `safety/risk.py`: `SafetyRiskModel.evaluate`, `SecurityRiskModel.evaluate`.
- [ ] 9.5 `safety/indicators.py`: `compute_safety_indicators(schedule, instance) -> SafetyIndicators`.
- [ ] 9.6 Plug $f_2$, $f_3$ into `ObjectiveEvaluator`.
- [ ] 9.7 Integrate validator into optimizers' finalization step (every returned solution validated; policy applied).

**Files.** `backend/app/safety/{constraints,validator,repair,risk,indicators}.py`, tests `tests/unit/safety/*`.

**Core classes/functions.** `ScheduleValidator`, `RepairOperator`, `SafetyRiskModel`, `SecurityRiskModel`, `SafetyIndicators`, `compute_safety_indicators`.

**Dependencies.** Phases 4, 7.

**Deliverables.** Safety package; tri-objective evaluation.

**Testing.** For each HC code, a hand-crafted schedule with exactly one injected violation is detected with the right code and magnitude (10 tests); valid schedules → zero violations; repair fixes injected headway/platform conflicts; $f_2$ decreases when buffers increase (monotonicity test); $f_3$ zero when all risk scores are zero; decoder property test (Phase 7) now uses the full validator.

**Acceptance criteria.** **AC-05** and **AC-06** satisfied: decoder outputs always validate; injected violations are detected and repaired or rejected.

**Completion checklist.**
- [ ] Constraint catalogue
- [ ] Independent validator
- [ ] Repair/reject policy
- [ ] Safety & security risk models
- [ ] Indicators
- [ ] Tests
- [ ] `Handoff.md` updated

---

### Phase 10 — Railway Transportation Scheduling Module `[MVP]`

**Objective.** Provide railway-specific translation (blocks, platforms, single track, junction) and railway outputs (time-distance data, punctuality definition).

**Functional requirements.**
- FR-10.1 `RailwayAdapter.build(instance) -> SchedulingRules` (resource map per leg: block resource(s) with direction, platform alternatives; separation: headway, clearance, platform separation).
- FR-10.2 Railway KPIs: punctuality ≤ 180 s, delay at terminal, delay propagation, platform utilization, single-track utilization.
- FR-10.3 Time-distance series: for each train, list of (cumulative distance, time) points along a selected corridor.

**Technical requirements.**
- TR-10.1 Double-track link = two directional resources; single-track link = one shared resource with direction tags (opposing clearance).
- TR-10.2 Pass-through stops (min_dwell 0, non-commercial) still reserve a through-track/platform resource for the passing interval (configurable `through_track` resource).

**Tasks.**
- [ ] 10.1 `scheduling/railway.py`: `RailwayAdapter`, `railway_kpis(schedule, instance)`, `time_distance_series(schedule, instance, corridor)`.
- [ ] 10.2 End-to-end engine test: `railway_medium` → DHHO and MOHHO → validated schedule → KPIs.
- [ ] 10.3 Example notebook/script `experiments/examples/railway_demo.py`.

**Files.** `backend/app/scheduling/railway.py`, tests `tests/unit/scheduling/test_railway.py`, `tests/integration/test_railway_e2e.py`, `experiments/examples/railway_demo.py`.

**Core classes/functions.** `RailwayAdapter`, `railway_kpis`, `time_distance_series`.

**Dependencies.** Phases 7, 9.

**Deliverables.** Railway module solving the brief's scenario (trains, routes, stations, resources; delay minimization; temporal & safety constraints).

**Testing.** Single-track meet/pass scenario (2 opposing trains) yields one waiting at the passing station with clearance respected; overtaking at a 2-platform station allowed, prevented inside a block; medium instance DHHO run < 30 s (pop 30, 200 it).

**Acceptance criteria.** Railway half of **AC-04**.

**Completion checklist.**
- [ ] Railway adapter
- [ ] Railway KPIs & time-distance
- [ ] Integration test
- [ ] Demo script
- [ ] `Handoff.md` updated

---

### Phase 11 — Urban Transportation Scheduling Module `[MVP]`

**Objective.** Provide urban-specific translation (road links with capacity, stop bays, signalised intersections) and urban KPIs.

**Functional requirements.**
- FR-11.1 `UrbanAdapter.build(instance) -> SchedulingRules` (link capacity, bay alternatives, conflict zones at intersections for crossing lines with inter-green $g_z$).
- FR-11.2 Urban KPIs: punctuality ≤ 120 s, headway regularity (coefficient of variation of headways per line/stop), bunching events (headway < 30 % planned), bay utilization.
- FR-11.3 Headway regularity series for UI.

**Technical requirements.**
- TR-11.1 MVP intersection model: each conflicting movement pair through a node shares a `conflict_zone` resource (cap 1, separation $g_z$); signal cycles are **not** simulated in optimization (POST).
- TR-11.2 Bus holding at stops is represented by dwell extension (decoder waiting), which is how regularity is improved.

**Tasks.**
- [ ] 11.1 `scheduling/urban.py`: `UrbanAdapter`, `urban_kpis`, `headway_series`.
- [ ] 11.2 End-to-end engine test on `urban_medium`.
- [ ] 11.3 Example script `experiments/examples/urban_demo.py`.

**Files.** `backend/app/scheduling/urban.py`, tests `tests/unit/scheduling/test_urban.py`, `tests/integration/test_urban_e2e.py`.

**Core classes/functions.** `UrbanAdapter`, `urban_kpis`, `headway_series`.

**Dependencies.** Phases 7, 9.

**Deliverables.** Urban module with the same engine.

**Testing.** Two lines crossing at an intersection respect inter-green; link capacity 2 allows two buses but never three; bunching reduced vs FCFS on `urban_small` with perturbation `medium` in ≥ 8/10 seeds.

**Acceptance criteria.** Urban half of **AC-04** → **AC-04** satisfied together with Phase 10.

**Completion checklist.**
- [ ] Urban adapter
- [ ] Urban KPIs & headway series
- [ ] Integration test
- [ ] Demo script
- [ ] `Handoff.md` updated

---

### Phase 12 — Basic Transportation Simulation Engine `[MVP]`

**Objective.** Evaluate a planned schedule's robustness with a SimPy discrete-event simulation under stochastic perturbations, while still enforcing safety rules during simulation.

**Functional requirements.**
- FR-12.1 Simulate a schedule: vehicles follow the planned order on each resource (no re-optimization), running times and dwells perturbed (lognormal/exponential extra time), optional random incident delaying a link.
- FR-12.2 Replications (default 30) with seeds `base_seed + i`.
- FR-12.3 Output metrics: mean/95th-percentile arrival delay, delay propagation (secondary delay), punctuality, # safety-rule interventions (times a vehicle had to wait to keep separation), simulated security exposure; per-vehicle delay distribution; event trace for 1 replication (capped).

**Technical requirements.**
- TR-12.1 SimPy `Resource`/`PriorityResource` per infrastructure resource, plus explicit separation timers; planned order enforced with per-resource sequence tokens.
- TR-12.2 Simulation is advisory: results labelled **"simulated"**.
- TR-12.3 Runs in the same executor as optimization; ≤ 10 s for 30 replications on medium instances.

**Tasks.**
- [ ] 12.1 `simulation/perturbation.py`: `PerturbationModel(dist, mean_s, p_incident, incident_duration_s)`.
- [ ] 12.2 `simulation/engine.py`: `ScheduleSimulator(instance, schedule, rules).run(replications, seed) -> SimulationResult`.
- [ ] 12.3 `simulation/metrics.py`: aggregation helpers.

**Files.** `backend/app/simulation/{engine,perturbation,metrics}.py`, tests `tests/unit/simulation/*`.

**Core classes/functions.** `ScheduleSimulator`, `PerturbationModel`, `SimulationResult`, `aggregate_replications`.

**Dependencies.** Phases 3, 10/11.

**Deliverables.** Simulation service usable from API and benchmarks.

**Testing.** Zero perturbation ⇒ simulated times equal planned schedule; perturbation ⇒ delays ≥ 0 and no separation breach in trace; determinism per seed.

**Acceptance criteria.** Zero-noise equivalence test passes; simulation available via service.

**Completion checklist.**
- [ ] Perturbation model
- [ ] SimPy simulator
- [ ] Aggregated metrics
- [ ] Tests
- [ ] `Handoff.md` updated

---

### Phase 13 — FastAPI Development and Backend Integration `[MVP]`

**Objective.** Expose the engine through a validated, non-blocking REST + WebSocket/SSE API backed by SQLite (endpoints E01–E38 of §8.2).

**Functional requirements.** FR-API-01 … FR-API-09; CRUD for networks and datasets (module brief: *Implement CRUD operations*, *Connect the database*, *Connect the optimization engine*).

**Technical requirements.**
- TR-13.1 SQLAlchemy models (§6.2), repositories (`NetworkRepository`, `DatasetRepository`, `RunRepository`, `SolutionRepository`, `SimulationRepository`, `BenchmarkRepository`).
- TR-13.2 `InstanceBuilder.from_dataset(db, dataset_id) -> Instance` and `DatasetPersister.save(instance) -> dataset_id`.
- TR-13.3 `RunManager` + `ProgressBus` + `CancelToken` per §8.3.
- TR-13.4 Bulk insert of schedule entries (`session.execute(insert(...), rows)`).
- TR-13.5 Exports via Pandas → CSV in ZIP, or JSON bundle (`run.json` with params, seed, engine version, objectives, metrics, schedule, pareto, convergence).
- TR-13.6 OpenAPI tags and examples for every endpoint.

**Tasks.**
- [ ] 13.1 `db/models.py`, `db/repositories.py`.
- [ ] 13.2 `schemas/{common,network,dataset,algorithm,run,results,safety,simulation,benchmark}.py`.
- [ ] 13.3 `services/{instance_builder,dataset_service,run_manager,progress_bus,result_service,simulation_service,benchmark_service,export_service,dashboard_service}.py`.
- [ ] 13.4 Routers: `api/routers/{health,networks,datasets,algorithms,runs,results,safety,simulations,benchmarks,compare,export,dashboard}.py`; `api/ws.py` (WebSocket) and SSE endpoint.
- [ ] 13.5 Startup: create tables; mark stale runs failed; optionally seed sample datasets (`SEED_SAMPLES=true`).
- [ ] 13.6 Generate TS types; commit `frontend/src/api/schema.d.ts`.

**Files.** `backend/app/db/*`, `backend/app/schemas/*`, `backend/app/services/*`, `backend/app/api/routers/*`, `backend/app/api/ws.py`, tests `tests/api/*`.

**Core classes/functions.** `RunManager.submit/cancel/status`, `ProgressBus.publish/subscribe`, `InstanceBuilder.from_dataset`, `ExportService.run_bundle(run_id, fmt)`, `ResultService.persist(run_id, result)`.

**Dependencies.** Phases 5, 8, 9, 10, 11, 12.

**Deliverables.** Complete MVP API with OpenAPI docs.

**Testing.**
- CRUD tests for networks/datasets (create, read, list, update, delete, 404, 409, 422).
- Import tests with valid/invalid JSON and CSV ZIP, oversize upload → 413.
- Run lifecycle: POST → 202; WS receives ≥ 1 progress and a `completed` event; results endpoints return data; persisted solutions have zero violations.
- Cancel test (long run) → status `cancelled` with partial best.
- Export test: CSV ZIP contains `schedule.csv`, `pareto.csv`, `convergence.csv`, `metrics.csv`; JSON bundle parses.
- Concurrency: two runs at once complete; event loop responsive (health < 100 ms during run).

**Acceptance criteria.** All E01–E38 MVP endpoints implemented and tested; API half of **AC-07**; **AC-12** (backend part).

**Completion checklist.**
- [ ] DB models & repositories
- [ ] Pydantic schemas
- [ ] Services (instance builder, run manager, progress bus, results, export, simulation, benchmark)
- [ ] Routers + WS + SSE
- [ ] API tests
- [ ] TS types generated
- [ ] `Handoff.md` updated (endpoint table)

---

### Phase 14 — React Frontend Development and Interactive Visualization `[MVP]`

**Objective.** Deliver the MVP UI (§9) on top of the API: dashboard, dataset & network views, mode workspaces, optimization interface with live progress, schedule Gantt/time-distance, Pareto, convergence, safety, comparison, history and export.

**Functional requirements.** FR-UI-01 … FR-UI-14 (module brief: *dashboard, network management, mission management, optimization interface, Gantt charts and reports*). In the MVP "network management" = create via generate/import + view/inspect; "mission management" = vehicle/route table view + import (inline editing of vehicle planned times is MVP-optional P3).

**Technical requirements.**
- TR-14.1 Typed API layer using generated `schema.d.ts`; query keys centralized in `api/queryKeys.ts`.
- TR-14.2 `useRunProgress(runId)` — WebSocket with exponential-backoff reconnect; falls back to SSE then 2 s polling.
- TR-14.3 `ParamsForm` renders algorithm JSON-Schema (number/integer/boolean/enum/array-of-enum) — no hardcoded parameter lists.
- TR-14.4 `GanttChart` custom SVG: props `{lanes, bars, timeRange, onSelect}`, d3-scale for axes, zoom via wheel + drag, virtualization above 60 lanes.
- TR-14.5 `TimeDistanceDiagram` custom SVG (railway) — one polyline per train, colour by type, dashed = delayed.
- TR-14.6 `ParetoScatter` (Recharts ScatterChart) with objective-axis selectors for 3 objectives, knee point highlighted, click selects solution → updates schedule tab.
- TR-14.7 Shared `LoadingState`, `EmptyState`, `ErrorState`; `ModelBasedBadge`.

**Tasks.**
- [ ] 14.1 Layout, routing, mode store, API client.
- [ ] 14.2 Dashboard page (E38).
- [ ] 14.3 Datasets page: table, generate dialog (E11), import dialog (E12), detail drawer with vehicles & routes, validation (E15).
- [ ] 14.4 Network page: Cytoscape graph (E07), inspector.
- [ ] 14.5 Railway & urban workspaces.
- [ ] 14.6 Optimization page: algorithm select (E16), params form (E17), objective panel, seed, start (E18), cancel (E21), progress card (E23/E24).
- [ ] 14.7 Run detail: Schedule (E26) Gantt + time-distance; Pareto (E27); Convergence (E28); Safety (E29, E30); Simulation (E31, E32); Export (E36).
- [ ] 14.8 Comparison page (E35), Benchmarks page (E33, E34, E37), History page (E19, E22).
- [ ] 14.9 Vitest tests for key components; Playwright smoke test.

**Files.** `frontend/src/{api,hooks,store,components,features,pages}/**`, `frontend/src/routes.tsx`, `frontend/e2e/smoke.spec.ts`.

**Core components/functions.** `AppShell`, `ModeSwitch`, `DatasetTable`, `ImportDatasetDialog`, `NetworkGraph`, `ParamsForm`, `ObjectiveConfigPanel`, `RunControls`, `RunProgressCard`, `GanttChart`, `TimeDistanceDiagram`, `ParetoScatter`, `ConvergenceChart`, `SafetyIndicators`, `ViolationsTable`, `MetricsComparisonTable`, `ScheduleDiff`, `ExportMenu`, `useRunProgress`, `useMode`.

**Dependencies.** Phase 13.

**Deliverables.** MVP UI covering all FR-UI items.

**Testing.** Vitest: `ParamsForm` renders schema & validates; `GanttChart` renders N bars for N entries and highlights delayed; `ParetoScatter` selection callback; `useRunProgress` falls back to polling when WS fails (mock); Playwright smoke (§14).

**Acceptance criteria.** **AC-08**, **AC-09**, **AC-10**, **AC-11** (UI), **AC-12** (UI) satisfied manually and by smoke test.

**Completion checklist.**
- [ ] Shell, routing, API client
- [ ] Dashboard
- [ ] Datasets & import
- [ ] Network visualization
- [ ] Workspaces (railway/urban)
- [ ] Optimization config & live progress
- [ ] Gantt / time-distance
- [ ] Pareto & convergence
- [ ] Safety indicators
- [ ] Comparison, benchmarks, history, export
- [ ] Component tests + e2e smoke
- [ ] `Handoff.md` updated

---

### Phase 15 — Baseline Benchmarking `[MVP]`

**Objective.** Compare DHHO/MOHHO with FCFS, standard HHO and a simple GA (module brief: *Compare DHHO with FCFS and Genetic Algorithm; evaluate delays, execution time and resource utilization; measure safety-constraint compliance*).

**Functional requirements.**
- FR-15.1 Baselines: `FCFSScheduler` (order by planned departure/release, first-fit platforms, same decoder), `HHO-std` (Phase 7 registry entry), `SimpleGA` (permutation + platform genes, OX crossover, swap/insert mutation, tournament k=3, elitism 2, same decoder).
- FR-15.2 `BenchmarkRunner`: datasets × algorithms × repetitions (default 30, quick mode 5) with **equal evaluation budget** (default 6 000 evals) and seeds `base_seed + rep`.
- FR-15.3 Metrics per run: $f_1,f_2,f_3$, total/avg/max delay, # delayed, punctuality, runtime, resource utilization (mean/max per resource class), safety compliance % and # violations (must be 0 / 100 %), hypervolume (MO runs vs common reference point).
- FR-15.4 Statistics: mean ± std, median, best; Wilcoxon signed-rank (DHHO vs each baseline, paired by seed) with p-values; win/tie/loss counts.
- FR-15.5 Report: `experiments/results/<timestamp>/{raw.csv,summary.csv,stats.csv,report.md,figures/*.png}` (boxplots, convergence mean curves, Pareto overlays).

**Technical requirements.**
- TR-15.1 CLI `python -m app.benchmark.cli --config experiments/configs/mvp.yaml [--quick]`.
- TR-15.2 Same runner used by API E33 (results persisted in `benchmark_results`).
- TR-15.3 Every result row carries engine version, dataset hash, params, seed → reproducible.

**Tasks.**
- [ ] 15.1 `benchmark/baselines/{fcfs,ga}.py`.
- [ ] 15.2 `benchmark/runner.py`, `benchmark/stats.py`, `benchmark/report.py`, `benchmark/cli.py`.
- [ ] 15.3 `experiments/configs/{mvp.yaml,quick.yaml}`.
- [ ] 15.4 Run quick benchmark; commit summary (not raw) to `docs/results/mvp-benchmark.md`.

**Files.** `backend/app/benchmark/**`, `experiments/configs/*.yaml`, `docs/results/mvp-benchmark.md`, tests `tests/unit/benchmark/*`.

**Core classes/functions.** `FCFSScheduler`, `SimpleGA`, `GAParams`, `BenchmarkRunner.run(config) -> BenchmarkResult`, `wilcoxon_table`, `render_report`.

**Dependencies.** Phases 8, 10, 11 (12 for optional robustness column).

**Deliverables.** Benchmark tooling and an MVP results report.

**Testing.** FCFS deterministic and feasible; GA operators preserve permutation validity (property test); runner equal-budget enforcement (eval counter); stats on synthetic data match SciPy; quick benchmark runs < 5 min.

**Acceptance criteria.** **AC-11** (engine side) and **AC-14**: rerunning the quick config reproduces identical `summary.csv` (excluding runtime columns).

**Completion checklist.**
- [ ] FCFS baseline
- [ ] GA baseline
- [ ] HHO-std baseline registered
- [ ] Runner with equal budget
- [ ] Statistics & report
- [ ] Results document
- [ ] `Handoff.md` updated

---

### Phase 16 — MVP Integration, Testing and Validation `[MVP]`

**Objective.** Integrate all modules, test with realistic scenarios, validate safety constraints end-to-end, and deliver a locally deployable MVP (module brief Phase 6: *Integrate all modules; test with realistic scenarios; validate security constraints; deploy the complete application*).

**Functional requirements.**
- FR-16.1 Realistic scenarios: `railway_regional_line.json` (12 stations, single-track section, ~40 mixed trains, peak-hour perturbation) and `urban_corridor.json` (6×6 grid, 5 lines, ~60 buses).
- FR-16.2 End-to-end walkthrough documented in `docs/user-guide.md` with screenshots.
- FR-16.3 Local deployment: `./run_local.sh prod` builds the frontend and serves UI + API from `http://localhost:8000`.

**Technical requirements.**
- TR-16.1 Full test suite green: pytest (unit, property, integration, API), Vitest, Playwright smoke.
- TR-16.2 Coverage ≥ 80 % for `optimization`, `scheduling`, `safety`.
- TR-16.3 Safety audit script `python -m app.safety.audit --db hawkflow.db` re-validates **every** stored solution; must report 0 violations.
- TR-16.4 Performance checks per §15 targets.

**Tasks.**
- [ ] 16.1 Create realistic scenarios; run DHHO, MOHHO, baselines through the UI.
- [ ] 16.2 Fix integration defects; record known issues in `Handoff.md`.
- [ ] 16.3 Safety audit + reproducibility audit (`scripts/repro_check.py` re-runs 3 stored runs and compares objectives).
- [ ] 16.4 Playwright e2e: generate dataset → run DHHO → see Gantt → run MOHHO → see Pareto → compare with FCFS → export CSV.
- [ ] 16.5 Documentation: README (setup, run, test), user guide, API guide (`docs/api.md` linking `/docs`), architecture (`docs/architecture.md` with diagrams from §4).
- [ ] 16.6 Tag release `v0.1.0-mvp`; update `Handoff.md` to Stage B ready.

**Files.** `data/samples/{railway_regional_line,urban_corridor}.json`, `backend/app/safety/audit.py`, `scripts/repro_check.py`, `frontend/e2e/mvp_flow.spec.ts`, `docs/{user-guide,api,architecture}.md`, `README.md`, `CHANGELOG.md`.

**Core classes/functions.** `audit_database(db_url) -> AuditReport`, `repro_check(run_ids)`.

**Dependencies.** Phases 13, 14, 15.

**Deliverables.** **Functional MVP release v0.1.0-mvp.**

**Testing.** Entire strategy of §14; MVP DoD checklist §18.1.

**Acceptance criteria.** All AC-01..AC-15 checked in §3.4 and `Handoff.md`.

**Completion checklist.**
- [ ] Realistic scenarios
- [ ] Integration fixes
- [ ] Safety audit = 0 violations
- [ ] Reproducibility audit passes
- [ ] E2E flow test
- [ ] Documentation complete
- [ ] Release tagged
- [ ] `Handoff.md` → MVP complete

> **Milestone M6 — Functional MVP release.** Stage B may begin only now.

---
### Stage B — Post-MVP Phases

> All Stage B phases are `[POST]`. They use the same template in condensed form. **Do not begin until M6 is reached.**

### Phase 17 — Dynamic Scheduling and Disruption Management `[POST]`

- **Objective:** re-optimize the schedule when there are disruptions (a train delayed, a link blocked for a time window, a platform out of service) while keeping the parts already executed.
- **Functional requirements:** disruption events API (E39); a "freeze horizon" (legs before $t_{now}$ are fixed); warm start from the current keys; rescheduling KPIs (deviation from the original plan, number of changed orders).
- **Technical requirements:** `Disruption` model; `Rescheduler` wrapping DHHO/MOHHO with partial-schedule constraints; resource timetables pre-filled with frozen reservations and blocked windows; time-limited runs (≤ 10 s).
- **Tasks:** `core/disruption.py`, `optimization/rescheduler.py`, `services/reschedule_service.py`, a UI disruption panel, simulation-triggered disruptions.
- **Files:** as listed + `tests/unit/optimization/test_rescheduler.py`.
- **Core classes/functions:** `Disruption`, `Rescheduler.reschedule(schedule, events, t_now)`.
- **Dependencies:** M6.
- **Deliverables:** event-driven rescheduling demo.
- **Testing:** the frozen part is unchanged; a blocked link is never used during its window; rescheduled solutions are feasible.
- **Acceptance criteria:** a rescheduling run finishes in < 10 s on medium instances, with zero violations.
- **Checklist:** - [ ] disruption model - [ ] rescheduler - [ ] API/UI - [ ] tests - [ ] `Handoff.md`

### Phase 18 — Advanced Route and Resource Allocation `[POST]`

- **Objective:** add route choice (alternative paths, passing loops) and richer resource allocation (rolling stock, crews optional).
- **Functional requirements:** alternative routes per vehicle (k-shortest paths via NetworkX); demand-responsive congestion management; capacity-aware route choice.
- **Technical requirements:** the encoding is extended with route-choice keys; the decoder resolves route then times.
- **Tasks:** `scheduling/routing.py`, encoding v2, migration of datasets (format_version 1.1).
- **Core classes/functions:** `RouteChoiceEncoding`, `k_shortest_routes`.
- **Dependencies:** M6.
- **Deliverables:** route-choice optimization.
- **Testing:** the chosen routes are valid; feasibility property test with route keys.
- **Acceptance criteria:** improvement over fixed routes on the junction scenario.
- **Checklist:** - [ ] routing - [ ] encoding v2 - [ ] tests - [ ] `Handoff.md`

### Phase 19 — Advanced Safety and Security Risk Modelling `[POST]`

- **Objective:** replace the simplified indicators with richer models: probabilistic conflict risk, fatigue/workload proxies, crowd-density dynamics, and a threat-scenario security model (with expert-elicited scores).
- **Functional requirements:** pluggable risk models (`RiskModel` protocol); sensitivity analysis of the risk weights.
- **Technical requirements:** risk-model registry; Monte-Carlo risk estimation using the simulation engine.
- **Tasks:** `safety/models/*`, a UI risk-model selector, documentation of assumptions.
- **Dependencies:** M6, Phase 12.
- **Deliverables:** advanced risk models, still labelled model-based.
- **Testing:** monotonicity and sensitivity tests.
- **Acceptance criteria:** each model is documented, validated on synthetic cases, and selectable per run.
- **Checklist:** - [ ] risk registry - [ ] models - [ ] sensitivity - [ ] `Handoff.md`

### Phase 20 — External Transportation Simulator Integration `[POST]`

- **Objective:** validate urban schedules in SUMO (via TraCI) and railway schedules in an external simulator (e.g. OpenTrack export or the open-source RailSim, if available).
- **Functional requirements:** export of the network and schedule to SUMO (`.net.xml`, `.rou.xml`); running SUMO headless; importing its statistics.
- **Technical requirements:** an optional dependency `eclipse-sumo`; an adapter interface `ExternalSimulator`.
- **Tasks:** `simulation/external/sumo_adapter.py`, converters, an integration test (skipped when SUMO is absent).
- **Dependencies:** M6, Phase 12.
- **Deliverables:** SUMO round-trip for the urban corridor.
- **Acceptance criteria:** the SUMO run completes, and its delays are within a documented tolerance of the SimPy results.
- **Checklist:** - [ ] exporter - [ ] runner - [ ] importer - [ ] tests - [ ] `Handoff.md`

### Phase 21 — Advanced Frontend and Network Editing `[POST]`

- **Objective:** an interactive network editor (add/move/delete nodes, links, resources); inline editing of the vehicle timetable; dark theme; saved views.
- **Functional requirements:** E08 partial-update endpoints; undo/redo; validation feedback while editing.
- **Technical requirements:** Cytoscape edit extensions; optimistic updates with TanStack Query.
- **Tasks:** `features/network-editor/*`, `features/timetable-editor/*`.
- **Dependencies:** M6.
- **Acceptance criteria:** a network can be built from scratch in the UI and optimized.
- **Checklist:** - [ ] editor - [ ] timetable editing - [ ] dark theme - [ ] tests - [ ] `Handoff.md`

### Phase 22 — Real-Time Transportation Data Integration `[POST]`

- **Objective:** ingest live feeds (GTFS-Realtime for urban; railway open-data feeds where available) and IoT/GPS positions, then trigger rescheduling.
- **Functional requirements:** feed connectors, a live operations view, alerts.
- **Technical requirements:** async ingestion workers, a rate limiter, data-quality checks, and replay mode for testing.
- **Dependencies:** Phases 17, 20.
- **Acceptance criteria:** replayed GTFS-RT data triggers correct rescheduling.
- **Checklist:** - [ ] connectors - [ ] live view - [ ] replay tests - [ ] `Handoff.md`

### Phase 23 — Extended Benchmarking (GA tuning, PSO, NSGA-II) `[POST]`

- **Objective:** a broader scientific comparison: tuned GA (irace or grid), discrete PSO, NSGA-II, MOPSO; IGD/spread indicators; Friedman + Nemenyi tests; parameter sensitivity of DHHO.
- **Technical requirements:** the same decoder and budget for all methods; optionally `pymoo` for the NSGA-II reference.
- **Tasks:** `benchmark/baselines/{pso,nsga2,mopso}.py`, `benchmark/stats.py` extensions, `experiments/configs/extended.yaml`.
- **Acceptance criteria:** the extended report is generated and reproducible.
- **Checklist:** - [ ] PSO - [ ] NSGA-II - [ ] MOPSO - [ ] extended stats - [ ] report - [ ] `Handoff.md`

### Phase 24 — Performance Optimization and Scalability `[POST]`

- **Objective:** support large networks (≥ 200 nodes, ≥ 1 000 vehicles) and concurrent users.
- **Technical requirements:**
  - profiling with `py-spy`, then a Numba or Cython decoder hot path
  - ProcessPool or Celery/RQ workers with Redis
  - PostgreSQL with Alembic migrations (ADR-003)
  - parallel population evaluation
  - result pagination and streaming
- **Acceptance criteria:**
  - 10× decoder speed-up over the MVP
  - a large instance finishes in under 5 min
- **Checklist:** - [ ] profiling - [ ] fast decoder - [ ] workers - [ ] PostgreSQL - [ ] `Handoff.md`

### Phase 25 — Extended Testing and Scientific Validation `[POST]`

- **Objective:** confirm that the research results hold up.
- **Activities:**
  - cross-validation on real timetables (open data)
  - comparison with MILP and CP-SAT optima on mid-size instances
  - a statistical power analysis
  - load tests (Locust)
  - mutation testing on core modules
- **Acceptance criteria:**
  - a validation report is complete
  - every claim in it is backed by reproducible experiments
- **Checklist:** - [ ] real-data validation - [ ] exact comparisons - [ ] load tests - [ ] report - [ ] `Handoff.md`

### Phase 26 — Production Deployment and Documentation `[POST]`

- **Objective:** a deployable platform.
- **Scope:**
  - Docker images and Compose / Kubernetes
  - authentication and authorization (E40; OAuth2/JWT, roles)
  - HTTPS and secrets management
  - observability (structured logs, metrics, tracing)
  - backups
  - cloud deployment
  - complete documentation (user, admin, developer, API, research)
- **Acceptance criteria:** the final product Definition of Done (§18.2) is met.
- **Checklist:** - [ ] containers - [ ] auth - [ ] observability - [ ] deployment - [ ] docs - [ ] `Handoff.md`

> **Milestone M10 — Complete transportation optimization research platform.**

---

## 11. Complete Proposed Project Directory Structure

```
<root>/
├── Dev-Plan.md                      # this document
├── Handoff.md                       # progress tracking (kept in sync)
├── README.md                        # setup / run / test
├── CHANGELOG.md
├── Makefile                         # setup, dev, test, lint, build, run, bench
├── run_local.sh                     # dev | prod local launcher
├── .env.example
├── .gitignore
├── .editorconfig
├── backend/
│   ├── pyproject.toml               # ruff, mypy, pytest, coverage config
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── app/
│   │   ├── __init__.py              # __version__
│   │   ├── main.py                  # create_app(), lifespan, static UI mount (prod)
│   │   ├── config.py                # Settings (pydantic-settings)
│   │   ├── logging_config.py
│   │   ├── exceptions.py            # HawkflowError hierarchy
│   │   ├── core/                    # pure domain model
│   │   │   ├── enums.py  network.py  vehicle.py  instance.py  schedule.py
│   │   │   ├── graph.py  timeutil.py  rng.py
│   │   ├── datasets/
│   │   │   ├── schemas_io.py  generator.py  importers.py  exporters.py  cli.py
│   │   ├── scheduling/
│   │   │   ├── resources.py  decoder.py  problem.py  objectives.py  metrics.py
│   │   │   ├── railway.py  urban.py  milp.py
│   │   ├── safety/
│   │   │   ├── constraints.py  validator.py  repair.py  risk.py  indicators.py  audit.py
│   │   ├── optimization/
│   │   │   ├── base.py  registry.py  encoding.py  operators.py
│   │   │   ├── hho.py  dhho.py  mohho.py  pareto.py  test_functions.py
│   │   ├── simulation/
│   │   │   ├── engine.py  perturbation.py  metrics.py
│   │   │   └── external/            # [POST] sumo_adapter.py
│   │   ├── benchmark/
│   │   │   ├── baselines/  fcfs.py  ga.py   # [POST] pso.py nsga2.py mopso.py
│   │   │   ├── runner.py  stats.py  report.py  cli.py
│   │   ├── services/
│   │   │   ├── instance_builder.py  dataset_service.py  run_manager.py  progress_bus.py
│   │   │   ├── result_service.py  simulation_service.py  benchmark_service.py
│   │   │   ├── export_service.py  dashboard_service.py
│   │   ├── db/
│   │   │   ├── base.py  session.py  models.py  repositories.py
│   │   ├── schemas/
│   │   │   ├── common.py  network.py  dataset.py  algorithm.py  run.py  results.py
│   │   │   ├── safety.py  simulation.py  benchmark.py
│   │   └── api/
│   │       ├── deps.py  errors.py  ws.py
│   │       └── routers/
│   │           ├── health.py  networks.py  datasets.py  algorithms.py  runs.py  results.py
│   │           ├── safety.py  simulations.py  benchmarks.py  compare.py  export.py  dashboard.py
│   └── tests/
│       ├── conftest.py              # tmp SQLite, TestClient, sample instances fixtures
│       ├── unit/{core,datasets,scheduling,safety,optimization,simulation,benchmark}/
│       ├── integration/             # engine end-to-end (railway, urban)
│       └── api/                     # endpoint tests incl. WS/SSE
├── frontend/
│   ├── package.json  vite.config.ts  tsconfig.json  tailwind.config.ts  postcss.config.js
│   ├── index.html  .eslintrc.cjs  .prettierrc  playwright.config.ts
│   ├── src/
│   │   ├── main.tsx  App.tsx  routes.tsx  index.css
│   │   ├── api/        client.ts  queryKeys.ts  schema.d.ts (generated)  endpoints/*.ts
│   │   ├── hooks/      useRunProgress.ts  useMode.ts  useExport.ts
│   │   ├── store/      uiStore.ts
│   │   ├── components/
│   │   │   ├── ui/     Button Card Table Tabs Badge Modal Spinner EmptyState ErrorState ModelBasedBadge
│   │   │   └── layout/ AppShell Sidebar TopBar ModeSwitch HealthIndicator
│   │   ├── features/
│   │   │   ├── datasets/ network/ optimization/ schedule/ pareto/ convergence/
│   │   │   ├── safety/ comparison/ simulation/ benchmarks/ export/
│   │   ├── pages/      DashboardPage DatasetsPage NetworkPage RailwayWorkspacePage UrbanWorkspacePage
│   │   │               OptimizationPage RunDetailPage ComparisonPage BenchmarksPage HistoryPage NotFoundPage
│   │   └── test/       setup.ts
│   └── e2e/            smoke.spec.ts  mvp_flow.spec.ts
├── data/
│   └── samples/        railway_tiny_milp.json railway_small.json railway_medium.json
│                       urban_small.json urban_medium.json railway_regional_line.json urban_corridor.json
│                       csv/railway_small/*.csv
├── experiments/
│   ├── configs/        quick.yaml mvp.yaml   # [POST] extended.yaml
│   ├── examples/       railway_demo.py urban_demo.py
│   └── results/        (git-ignored)
├── scripts/            repro_check.py gen_samples.sh
└── docs/
    ├── requirements.md  use-cases.md  literature-review.md  references.bib
    ├── model.md  architecture.md  api.md  user-guide.md
    ├── results/mvp-benchmark.md
    └── adr/ADR-001…ADR-010.md
```

---

## 12. Development Dependencies and Environment Configuration

### 12.1 `backend/requirements.txt` (runtime)

```
fastapi~=0.115
uvicorn[standard]~=0.32
pydantic~=2.9
pydantic-settings~=2.6
sqlalchemy~=2.0
numpy~=2.1
scipy~=1.14
networkx~=3.4
pandas~=2.2
simpy~=4.1
python-multipart~=0.0.17
sse-starlette~=2.1
pyyaml~=6.0
matplotlib~=3.9
pulp~=2.9            # optional (MILP validation); import guarded
```

### 12.2 `backend/requirements-dev.txt`

```
-r requirements.txt
pytest~=8.3
pytest-cov~=6.0
pytest-asyncio~=0.24
hypothesis~=6.115
httpx~=0.27
ruff~=0.7
mypy~=1.13
```

### 12.3 `frontend/package.json` (key dependencies)

| Runtime | Dev |
|---|---|
| react, react-dom (18), react-router-dom (6), @tanstack/react-query (5), zustand, recharts, cytoscape, react-cytoscapejs, d3-scale, d3-time-format, clsx | vite, @vitejs/plugin-react, typescript, tailwindcss, postcss, autoprefixer, vitest, @testing-library/react, @testing-library/user-event, jsdom, @playwright/test, eslint, prettier, openapi-typescript |

Scripts: `dev`, `build`, `preview`, `test` (vitest run), `test:e2e` (playwright test --trace off), `lint`, `format`, `gen:api`.

### 12.4 Environment configuration (`.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `HAWKFLOW_ENV` | `dev` | `dev` / `test` / `prod` |
| `DATABASE_URL` | `sqlite:///./hawkflow.db` | SQLAlchemy URL (PostgreSQL post-MVP) |
| `LOG_LEVEL` | `INFO` | logging level |
| `LOG_JSON` | `false` | JSON log output |
| `CORS_ORIGINS` | `http://localhost:5173` | comma-separated |
| `MAX_CONCURRENT_RUNS` | `2` | executor workers |
| `MAX_QUEUED_RUNS` | `10` | queue limit (429 beyond) |
| `EXECUTOR` | `thread` | `thread` / `process` |
| `MAX_UPLOAD_MB` | `5` | dataset upload limit |
| `DEFAULT_TIME_LIMIT_S` | `120` | hard cap per run |
| `PROGRESS_THROTTLE_MS` | `250` | event throttling |
| `EXPORT_DIR` | `./exports` | temp export files |
| `SEED_SAMPLES` | `true` | load `data/samples` on first start |
| `SERVE_FRONTEND` | `false` (`true` in prod mode) | mount `frontend/dist` |
| `VITE_API_BASE` (frontend) | `/api/v1` | API base URL |

All settings are read via `Settings` (pydantic-settings) — never `os.environ` directly elsewhere.

---

## 13. Error Handling and Logging Strategy

### 13.1 Exception hierarchy (`app/exceptions.py`)

```
HawkflowError (base, code="internal_error", http 500)
├── ValidationError            code="validation_error"      http 422
│   ├── DatasetFormatError     code="dataset_format_error"  http 400
│   └── RouteConnectivityError code="route_not_connected"   http 422
├── NotFoundError              code="not_found"             http 404
├── ConflictError              code="conflict"              http 409   (delete in-use, cancel finished run)
├── CapacityError              code="queue_full"            http 429
├── PayloadTooLargeError       code="payload_too_large"     http 413
├── InfeasibleScheduleError    code="infeasible_schedule"   http 422   (reject policy, no feasible solution)
├── OptimizationError          code="optimization_failed"   http 500
└── SimulationError            code="simulation_failed"     http 500
```

Engine packages raise domain errors; they never import FastAPI. `app/api/errors.py` maps them to HTTP.

### 13.2 API error envelope

```json
{ "error": { "code": "route_not_connected", "message": "Vehicle IC101: no link between B and D",
             "details": [{"loc": ["vehicles", 0, "route", 2], "msg": "..."}], "request_id": "4f1c…" } }
```

Pydantic `RequestValidationError` is re-wrapped into the same envelope. Unhandled exceptions → 500 with a generic message; the stack trace is logged only server-side.

### 13.3 Logging

- Python `logging` configured once (`configure_logging`); logger per module (`logging.getLogger(__name__)`).
- A request middleware adds `request_id` (UUID4, also returned in the `X-Request-ID` header) and logs method, path, status and duration.
- Run-scoped logger adapter adds `run_id`, `algorithm`, `seed`. It logs start, end, best objectives, evaluations, runtime and violations found/repaired.
- Levels: DEBUG (decoder details, off by default), INFO (lifecycle), WARNING (repairs, auto-created resources, import warnings), ERROR (failures).
- Failed runs store `error` (message + exception type) in `runs.error`. A `log` progress event is sent to the UI.
- Frontend: a global error boundary; API errors are shown as toasts with `code` and `message`, and the `request_id` can be copied.

---

## 14. Testing Strategy

| Level | Tool | Scope | Location | Gate |
|---|---|---|---|---|
| Unit | pytest | core, datasets, scheduling, safety, optimization, simulation, benchmark | `backend/tests/unit` | every commit |
| Property-based | Hypothesis | decoder feasibility for random keys; archive non-domination; GA operator validity; encoding round-trip | `backend/tests/unit/**/test_*_props.py` | every commit |
| Algorithm sanity | pytest | HHO on benchmark functions; DHHO beats FCFS; MILP gap on tiny instance | `backend/tests/unit/optimization` | every commit (fast settings) |
| Reproducibility | pytest | same seed gives the same history and objectives, for every algorithm | `tests/unit/optimization/test_reproducibility.py` | every commit |
| Integration | pytest | dataset → instance → optimize → validate → metrics, for railway and urban | `backend/tests/integration` | every commit |
| API | pytest + TestClient/httpx | all endpoints, error codes, WS/SSE, cancel, export | `backend/tests/api` | every commit |
| Frontend unit | Vitest + Testing Library | ParamsForm, GanttChart, ParetoScatter, useRunProgress, ModeSwitch | `frontend/src/**/*.test.tsx` | every commit |
| E2E | Playwright (pre-installed Chromium; `--trace off`) | smoke + MVP flow | `frontend/e2e` | before milestone |
| Safety audit | `app.safety.audit` | re-validate all stored solutions | script | before release |
| Benchmark | `app.benchmark.cli --quick` | performance regression vs last summary | script | before release |

**Mandatory tests:**
- `test_decoder_always_feasible` (property, both modes)
- `test_validator_detects_each_hc` (×10)
- `test_no_stored_violation` (API)
- `test_seed_reproducibility[algo]`
- `test_cancel_run`
- `test_mohho_front_non_dominated`
- `test_dhho_beats_fcfs`
- `test_import_roundtrip`
- `test_export_bundle`

**Coverage targets:**
- ≥ 80 % on `optimization`, `scheduling` and `safety`
- ≥ 70 % on the rest of the backend
- frontend: tests for key components only (no coverage gate in the MVP)

**Test data:** fixtures load `data/samples/*.json`. Tests run with small population/iteration settings (`FAST_PARAMS`) so that the full suite takes under 3 minutes.

---

## 15. Performance and Scalability Requirements

| Item | MVP target | Post-MVP target |
|---|---|---|
| Decode one schedule (medium: ~60 vehicles, ~600 legs) | ≤ 20 ms | ≤ 2 ms (Numba) |
| DHHO medium run (pop 30, 200 it ≈ 6 000 evals) | ≤ 60 s | ≤ 10 s |
| MOHHO medium run (same budget) | ≤ 90 s | ≤ 15 s |
| Simulation 30 replications medium | ≤ 10 s | ≤ 2 s |
| API latency during a run (health, list endpoints) | p95 < 100 ms | p95 < 50 ms |
| Progress event latency | < 1 s | < 250 ms |
| Gantt render (1 500 bars) | < 500 ms, smooth zoom | virtualized 20 000 bars |
| Concurrent runs | 2 | N workers (distributed) |
| Instance size | ≤ 30 nodes, ≤ 100 vehicles | ≥ 200 nodes, ≥ 1 000 vehicles |

**MVP techniques:**
- NumPy arrays for evaluation
- `bisect`-based interval search
- a fitness cache
- throttled progress events
- bulk DB inserts
- pagination

**Rule:** profile before optimizing. No premature optimization.

**Scalability path (post-MVP):**
- ProcessPool, then a task queue (Celery/RQ)
- PostgreSQL
- stateless API instances
- a Redis pub/sub `ProgressBus` replacing the in-process one, behind the same interface

---

## 16. Security and Maintainability Considerations

**Security (application, MVP-level, local single-user):**
- Input limits: upload size, maximum nodes/vehicles per dataset (`MAX_VEHICLES=500`), parameter bounds (population ≤ 200, iterations ≤ 5 000, time limit ≤ 3 600 s). This prevents resource exhaustion.
- Uploads are parsed only as JSON/CSV (no pickle, no eval). ZIP extraction checks member names (no path traversal) and total uncompressed size.
- SQL goes only through the SQLAlchemy ORM or bound parameters.
- CORS is restricted to configured origins. The server binds to `127.0.0.1` by default.
- No secrets in the repository; `.env` is git-ignored.
- Error responses never leak stack traces.
- Authentication and authorization, HTTPS, and rate limiting are `[POST]` (Phase 26). The MVP documents that it is single-user and must not be exposed publicly.

**Safety vs security wording:** *safety* = protection from accidents (separation, capacity, conflicts). *Security* = protection of passengers from threats (model-based exposure). Both indicators are labelled model-based.

**Maintainability:**
- Strict layering (§4.3), with import rules checked by a test that scans imports (`tests/unit/test_architecture.py`).
- Type hints everywhere. mypy runs on `app/core`, `app/optimization`, `app/scheduling` and `app/safety`. ruff handles lint and format.
- Algorithms are registered in a registry. A new algorithm = 1 module + 1 params model + 1 `register()` call, with no API or UI change (the UI reads the JSON-Schema).
- Single source of truth for API types: OpenAPI, from which TS types are generated.
- Docstrings with equation references (e.g. `# Eq. (6) Heidari 2019`).
- ADRs for every non-trivial decision. CHANGELOG follows Keep-a-Changelog.
- Engine version (`app.__version__`) is stored with every run, so results stay traceable.

---

## 17. Planning Matrices, Priorities and Milestones

### 17.1 Phase dependency matrix

Rows = phase; ✔ = depends on the column phase.

| ↓ needs → | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | ✔ | | | | | | | | | | | | | | | | |
| 2 | | ✔ | | | | | | | | | | | | | | | |
| 3 | | ✔ | | | | | | | | | | | | | | | |
| 4 | | | ✔ | ✔ | | | | | | | | | | | | | |
| 5 | | | | ✔ | ✔ | | | | | | | | | | | | |
| 6 | ✔ | | ✔ | | | | | | | | | | | | | | |
| 7 | | | | | ✔ | ✔ | ✔ | | | | | | | | | | |
| 8 | | | | | | | | ✔ | | ✔ | | | | | | | |
| 9 | | | | | ✔ | | | ✔ | | | | | | | | | |
| 10 | | | | | | | | ✔ | | ✔ | | | | | | | |
| 11 | | | | | | | | ✔ | | ✔ | | | | | | | |
| 12 | | | | ✔ | | | | | | | ✔ | ✔ | | | | | |
| 13 | | | | | | ✔ | | | ✔ | ✔ | ✔ | ✔ | ✔ | | | | |
| 14 | | | | | | | | | | | | | | ✔ | | | |
| 15 | | | | | | | | | ✔ | | ✔ | ✔ | | | | | |
| 16 | | | | | | | | | | | | | | ✔ | ✔ | ✔ | |
| 17–26 | | | | | | | | | | | | | | | | | ✔ |

```mermaid
flowchart LR
    P0[P0 Init] --> P1[P1 Requirements]
    P1 --> P2[P2 Literature]
    P1 --> P3[P3 Network model]
    P2 --> P4[P4 Math model]
    P3 --> P4
    P3 --> P5[P5 Datasets]
    P4 --> P5
    P2 --> P6[P6 HHO]
    P0 --> P6
    P4 --> P7[P7 DHHO]
    P5 --> P7
    P6 --> P7
    P4 --> P9[P9 Safety & security]
    P7 --> P9
    P7 --> P8[P8 MOHHO]
    P9 --> P8
    P7 --> P10[P10 Railway]
    P9 --> P10
    P7 --> P11[P11 Urban]
    P9 --> P11
    P10 --> P12[P12 Simulation]
    P11 --> P12
    P8 --> P13[P13 FastAPI]
    P10 --> P13
    P11 --> P13
    P12 --> P13
    P5 --> P13
    P8 --> P15[P15 Baselines]
    P10 --> P15
    P11 --> P15
    P13 --> P14[P14 React UI]
    P13 --> P16[P16 MVP integration]
    P14 --> P16
    P15 --> P16
    P16 --> M6{{M6 Functional MVP}}
    M6 --> B[P17–P26 Stage B]
```

### 17.2 MVP versus post-MVP feature matrix

| Feature | MVP | Post-MVP | Phase(s) |
|---|---|---|---|
| Standard HHO | ✔ | | 6 |
| Discrete HHO | ✔ | | 7 |
| Multi-objective HHO + Pareto front | ✔ | | 8 |
| Railway static scheduling | ✔ | | 10 |
| Urban static scheduling | ✔ | | 11 |
| Mandatory safety constraints + validator + repair/reject | ✔ | | 7, 9 |
| Basic safety & security risk indicators | ✔ | advanced models | 9 / 19 |
| Synthetic generation, JSON/CSV import | ✔ | | 5 |
| Basic SimPy simulation | ✔ | | 12 |
| SUMO / external simulators | | ✔ | 20 |
| FCFS, HHO-std, GA baselines | ✔ | | 15 |
| PSO, NSGA-II, MOPSO, tuned GA | | ✔ | 23 |
| REST API + WS/SSE progress, cancel | ✔ | | 13 |
| Dashboard, datasets, network view, workspaces | ✔ | | 14 |
| Gantt, time-distance, Pareto, convergence, safety panel | ✔ | | 14 |
| Comparison, benchmarks, history, export | ✔ | | 14, 15 |
| Platform/bay allocation | ✔ | | 7 |
| Route choice / advanced resource allocation | | ✔ | 18 |
| Network editor / timetable editor | | ✔ | 21 |
| Dynamic rescheduling / disruptions | | ✔ | 17 |
| Real-time data, GPS, IoT | | ✔ | 22 |
| ML / predictive analytics | | ✔ | (future) |
| Large-scale networks, distributed optimization | | ✔ | 24 |
| PostgreSQL + migrations | | ✔ | 24 |
| Authentication, multi-user | | ✔ | 26 |
| Cloud deployment | | ✔ | 26 |
| GIS integration | | ✔ | (future) |

### 17.3 Development priorities (MoSCoW, MVP)

- **Must:**
  - decoder feasibility and validator (safety first)
  - DHHO
  - MOHHO
  - railway and urban adapters
  - FCFS and GA baselines
  - run API with progress and cancel
  - Gantt, Pareto, convergence
  - export
  - reproducibility
- **Should:**
  - SimPy simulation
  - time-distance diagram
  - benchmarks page
  - MILP validation
  - hypervolume in 3D
  - SSE fallback
- **Could:**
  - inline timetable editing
  - ε-constraint strategy UI polish
  - schedule diff overlay
  - dark theme
- **Won't (MVP):** everything in §3.3.

### 17.4 Project milestones

| Milestone | Content | Exit criteria |
|---|---|---|
| **M0** — Skeleton | Phase 0 | `make dev` and `make test` green |
| **M1** — Model frozen | Phases 1–4 | `docs/model.md` reviewed; domain model and $f_1$ tested |
| **M2** — Single-objective engine | Phases 5–7 | DHHO beats FCFS on samples; decoder property test green |
| **M3** — Safety-aware MO engine | Phases 8–11 | MOHHO fronts valid for railway and urban; validator catches all HC codes |
| **M4** — Backend complete | Phases 12, 13, 15 | API tests green; quick benchmark report produced |
| **M5** — UI complete | Phase 14 | all FR-UI items demonstrable |
| **M6** — **Functional MVP release v0.1.0** | Phase 16 | AC-01..AC-15 checked |
| M7 — Dynamic & extended science | Phases 17, 18, 19, 23 | per-phase criteria |
| M8 — Integrations & UX | Phases 20, 21, 22 | per-phase criteria |
| M9 — Scale & validation | Phases 24, 25 | per-phase criteria |
| **M10** — **Complete research platform v1.0** | Phase 26 | final DoD §18.2 |

---

## 18. Definitions of Done

### 18.1 MVP Definition of Done

| AC | Verification |
|---|---|
| AC-01 | `test_hho_sphere`, `test_hho_rastrigin` pass; HHO registered |
| AC-02 | `test_dhho_beats_fcfs` (railway & urban) passes |
| AC-03 | `test_mohho_front_non_dominated`; UI Pareto front shows ≥ 5 points on railway_small |
| AC-04 | Integration tests `test_railway_e2e`, `test_urban_e2e` pass; both modes are selectable in the UI |
| AC-05 | `test_decoder_always_feasible` (Hypothesis, ≥ 200 examples per mode); safety audit gives 0 violations |
| AC-06 | `test_repair_fixes_injected_conflicts`, `test_reject_policy` pass |
| AC-07 | API tests green; UI talks to the API (Playwright smoke) |
| AC-08 | Playwright `mvp_flow`: configure, then start and finish a run |
| AC-09 | Network graph and Gantt are visible in the e2e screenshots |
| AC-10 | Pareto and convergence charts render with the correct number of points (Vitest + e2e) |
| AC-11 | The comparison page shows DHHO vs FCFS/HHO-std/GA; the benchmark report is generated |
| AC-12 | `test_export_bundle`; the e2e download succeeds |
| AC-13 | Coverage report meets the §14 targets |
| AC-14 | `test_seed_reproducibility[*]`; `scripts/repro_check.py` passes |
| AC-15 | A fresh clone works following README steps only (checked once by hand and recorded in `Handoff.md`) |

**Also required:**
- lint passes (ruff, eslint)
- `docs/` complete (model, architecture, API, user guide, MVP benchmark results)
- `Handoff.md` updated
- no open "blocker" issues
- release tagged `v0.1.0-mvp`

### 18.2 Final product Definition of Done

- Every Stage B phase (17–26) meets its acceptance criteria.
- Dynamic rescheduling, route choice, advanced risk models, external simulators and real-time data are all running end-to-end.
- The extended benchmark (GA, PSO, NSGA-II, MOPSO) has statistical significance analysis and a reproducible report.
- The platform handles large instances within the §15 post-MVP targets.
- Authentication and authorization, containerized deployment, observability and backups are in place.
- Documentation is complete for users, admins, developers, the API and research. Scientific validation is complete; simulated vs real-world-validated results are explicitly separated.
- Security review is done; no critical or high findings.
- Release `v1.0.0`.

---

## 19. Architectural Decision Records (initial)

| ADR | Decision | Rationale | Status |
|---|---|---|---|
| ADR-001 | Pure-Python engine separated from FastAPI and the DB | testability, reuse from CLI/experiments, future distribution | Accepted |
| ADR-002 | Unified resource-constrained scheduling model, with railway and urban as adapters | one optimizer, decoder and validator for both modes; avoids duplicated logic; not limited to JSSP | Accepted |
| ADR-003 | SQLite for the MVP with `create_all`; PostgreSQL and Alembic post-MVP | the user chose SQLite; zero setup for local single-user use | Accepted |
| ADR-004 | **Simple GA baseline is in the MVP** (PSO and NSGA-II post-MVP) | the PLO module brief requires the comparison "DHHO vs FCFS vs Genetic Algorithm"; this overrides the framework spec, which deferred GA to Phase 23 | Accepted |
| ADR-005 | Random-key encoding + serial decoder + discrete neighbourhood moves for DHHO | keeps the HHO equations intact on continuous keys, guarantees a valid permutation, and adds scheduling-aware moves; feasibility comes by construction | Accepted |
| ADR-006 | MOHHO with an external archive, crowding-distance truncation and leader tournament | simple, well established (MOPSO/NSGA-II style), works for 2–3 objectives | Accepted |
| ADR-007 | Mandatory safety rules are hard constraints (decoder + independent validator), never penalties | the requirement "safety must never be compromised to improve travel time" | Accepted |
| ADR-008 | "Security" = model-based passenger exposure objective; "safety" = hard rules + safety-margin objective | clarifies an ambiguous term; all indicators are labelled model-based | Accepted |
| ADR-009 | Thread executor + in-process ProgressBus; WebSocket primary, then SSE, then polling as fallbacks | non-blocking with minimal infrastructure; the ProgressBus interface allows Redis later | Accepted |
| ADR-010 | Local deployment only for the MVP (`run_local.sh`, FastAPI serves the built UI) | the user chose local; Docker and cloud come in Phase 26 | Accepted |

ADR files live in `docs/adr/`. New decisions are appended here and in `Handoff.md` §5.

---

## 20. Development Guidelines

1. **MVP first.** Complete Stage A end-to-end before any Stage B work. Post-MVP ideas go to `Handoff.md` → *Backlog*, not into code.
2. **End-to-end over feature count.** A thin vertical slice (dataset → DHHO → API → Gantt) should exist by M4/M5. Breadth comes after that.
3. **Modular architecture and separation of concerns.** Respect the layering in §4.3; the architecture test enforces it.
4. **No duplicated logic.** There is one decoder, one validator, one objective evaluator and one registry. Railway and urban differ only through adapters.
5. **Avoid premature optimization and overengineering.** Measure first (§15). No queues, caches or microservices in the MVP beyond what is specified.
6. **Reusable components and functions.** UI primitives live in `components/ui`; chart components are generic (props, not API calls).
7. **Scientific correctness.** Equations follow the cited sources and are referenced in docstrings. Comparisons use equal budgets, paired seeds and statistical tests.
8. **Reproducibility.** Every stochastic call uses an injected `Generator`. Seeds, params, dataset hash and engine version are stored with each result.
9. **Configurable algorithms.** All parameters come from Pydantic param models with defaults and bounds; there are no magic numbers in algorithm bodies.
10. **Validate each phase before the next one.** A phase is "done" only when its checklist, tests and `Handoff.md` update are complete.
11. **Simulated vs real.** Label every safety/security/simulation metric as model-based or simulated, in the API (`metric_basis`), the UI (badge) and reports.
12. **Python ↔ FastAPI ↔ React compatibility.** Regenerate TS types after each API change (`npm run gen:api`) and commit them with the API change.
13. **Sync documents.** Keep `Dev-Plan.md` and `Handoff.md` synchronized (§21).
14. **Safety is non-negotiable.** No code path may persist or display as feasible a schedule that fails the validator.
15. **Commits.** Use small conventional commits (`feat(dhho): …`, `test(safety): …`, `docs(plan): …`), one phase task per commit where practical.

---

## 21. Handoff Synchronization Rules

- `Handoff.md` is the **status** view and `Dev-Plan.md` is the **specification** view.
- When a task checkbox is completed here, the corresponding phase row and task list in `Handoff.md` are updated in the same commit.
- Changes to scope, files, classes or endpoints must update both documents. The `Dev-Plan.md` version increments (minor for additions, patch for clarifications) and is recorded in the `Handoff.md` changelog.
- At the end of every work session, `Handoff.md` §1 (current position) and §11 (next steps) must be accurate. A new contributor or AI agent should be able to resume from them alone.

---

## Appendix A — Glossary

| Term | Meaning |
|---|---|
| HHO | Harris Hawks Optimization (Heidari et al., 2019) |
| DHHO | Discrete HHO, adapted to scheduling (random keys + decoder + discrete moves) |
| MOHHO | Multi-objective HHO with a Pareto archive |
| FCFS | First-Come, First-Served baseline (order by planned departure/release) |
| GA | Genetic Algorithm baseline (permutation encoding) |
| Random key | A continuous vector whose sort order defines a permutation |
| Decoder | Converts an encoded solution into a feasible timetable |
| Headway | Minimum time separation between consecutive vehicles on a resource in the same direction |
| Clearance | Minimum time between opposing movements on a single-track section |
| Block section | A railway track segment that only one train may occupy at a time |
| Bay | A bus stop berth |
| Pareto front | The set of non-dominated solutions |
| Hypervolume | The volume of objective space dominated by a front, bounded by a reference point |
| Knee point | The best-compromise solution on the front |
| Model-based indicator | A metric computed from model assumptions, not certified real-world measurement |
