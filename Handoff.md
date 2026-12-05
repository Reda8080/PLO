# Handoff — Safety-Aware Multi-Objective HHO Framework (Urban & Railway Scheduling)

> **Purpose.** This is the single status file used to resume development, whether by a person or an AI agent. It tracks *where we are*. The specification (*what to build*) is in `Dev-Plan.md`.
> **Sync rule.** Update this file in the same commit as any task, scope, file, class or endpoint change (`Dev-Plan.md` §21).
> **Before starting work:** read §1, §2, §10, §11 here, then the active phase section in `Dev-Plan.md` §10.

| Field | Value |
|---|---|
| Spec document | `Dev-Plan.md` v1.0.0 |
| Last updated | 2026-12-05 |
| Updated by | Planning session (no code written yet) |
| Repository root | `/home/user` |

---

## 1. Current Position

| Item | Value |
|---|---|
| Stage | **A — MVP development** |
| Current phase | **Phase 0 — Project initialization and architecture setup** |
| Phase status | Not started |
| Last milestone reached | — (next: **M0 Skeleton**) |
| MVP status | 0 / 15 acceptance criteria met |
| Blockers | None |
| Environment notes | Python 3.13 and Node 22 available; SQLite; local execution only; Playwright Chromium pre-installed |

---

## 2. Phase Status Board

Status values: `Not started` · `In progress` · `Blocked` · `Done` · `Deferred`.

| Phase | Title | Scope | Status | Started | Completed | Notes |
|---|---|---|---|---|---|---|
| 0 | Project initialization & architecture setup | MVP | Not started | | | |
| 1 | Problem definition & requirements analysis | MVP | Not started | | | |
| 2 | Literature review & algorithm selection | MVP | Not started | | | |
| 3 | Transportation network modelling | MVP | Not started | | | |
| 4 | Mathematical formulation | MVP | Not started | | | |
| 5 | Dataset generation & management | MVP | Not started | | | |
| 6 | Standard HHO | MVP | Not started | | | |
| 7 | Discrete HHO for scheduling | MVP | Not started | | | |
| 8 | Multi-objective HHO & Pareto | MVP | Not started | | | Can start with stub f2/f3 before Phase 9 |
| 9 | Safety & security constraints and risk | MVP | Not started | | | Recommended before Phase 8 finalization |
| 10 | Railway scheduling module | MVP | Not started | | | |
| 11 | Urban scheduling module | MVP | Not started | | | |
| 12 | Basic simulation engine (SimPy) | MVP | Not started | | | |
| 13 | FastAPI & backend integration | MVP | Not started | | | |
| 14 | React frontend & visualization | MVP | Not started | | | |
| 15 | Baseline benchmarking (FCFS, HHO-std, GA) | MVP | Not started | | | GA kept in MVP (ADR-004) |
| 16 | MVP integration, testing & validation | MVP | Not started | | | → M6 |
| 17 | Dynamic scheduling & disruptions | POST | Not started | | | Locked until M6 |
| 18 | Advanced route & resource allocation | POST | Not started | | | Locked until M6 |
| 19 | Advanced safety & security risk | POST | Not started | | | Locked until M6 |
| 20 | External simulator integration | POST | Not started | | | Locked until M6 |
| 21 | Advanced frontend & network editing | POST | Not started | | | Locked until M6 |
| 22 | Real-time data integration | POST | Not started | | | Locked until M6 |
| 23 | Extended benchmarking (PSO, NSGA-II) | POST | Not started | | | Locked until M6 |
| 24 | Performance & scalability | POST | Not started | | | Locked until M6 |
| 25 | Extended testing & scientific validation | POST | Not started | | | Locked until M6 |
| 26 | Production deployment & documentation | POST | Not started | | | Locked until M6 |

Recommended execution order: 0 → 1 → 2 ∥ 3 → 4 → 5 ∥ 6 → 7 → 9 → 8 → 10 ∥ 11 → 15 ∥ 12 → 13 → 14 → 16.

---

## 3. Tasks

### 3.1 Completed

| Date | Phase | Task | Commit / PR | Notes |
|---|---|---|---|---|
| 2026-12-05 | — | `Dev-Plan.md` v1.0.0 and `Handoff.md` created | — | Planning only |

### 3.2 In progress

| Phase | Task ID | Task | Owner | Notes |
|---|---|---|---|---|
| — | — | — | — | — |

### 3.3 Pending (current phase: Phase 0)

- [ ] 0.1 Create the directory tree (`Dev-Plan.md` §11)
- [ ] 0.2 Backend `create_app()`, lifespan, CORS, `/api/v1/health`
- [ ] 0.3 DB session and base
- [ ] 0.4 Exception hierarchy and error handlers
- [ ] 0.5 Frontend scaffold (Vite React-TS, Tailwind, Router, Query, Zustand, Recharts) and app shell
- [ ] 0.6 `npm run gen:api` script
- [ ] 0.7 `run_local.sh` (dev / prod)
- [ ] 0.8 `README.md`, `Makefile`
- [ ] 0.9 Update this file

### 3.4 Backlog (post-MVP ideas; do not implement before M6)

- (empty)

---

## 4. MVP Completion Status

| AC | Criterion | Status | Evidence (test / file) |
|---|---|---|---|
| AC-01 | Functional HHO optimization engine | ☐ | |
| AC-02 | HHO solves discrete scheduling problems | ☐ | |
| AC-03 | MO optimization yields valid non-dominated solutions | ☐ | |
| AC-04 | Urban and railway scenarios supported | ☐ | |
| AC-05 | Mandatory safety constraints enforced | ☐ | |
| AC-06 | Infeasible schedules rejected or repaired | ☐ | |
| AC-07 | FastAPI connects backend and frontend | ☐ | |
| AC-08 | Configure & run experiments from React | ☐ | |
| AC-09 | Visualize networks and schedules | ☐ | |
| AC-10 | Pareto fronts & convergence displayed correctly | ☐ | |
| AC-11 | Compare optimized vs baseline schedules | ☐ | |
| AC-12 | Results exportable | ☐ | |
| AC-13 | Core functionality covered by automated tests | ☐ | |
| AC-14 | Experiments reproducible | ☐ | |
| AC-15 | Runs locally with documented setup | ☐ | |

**MVP progress: 0 / 15**

---

## 5. Architectural Decisions (ADR log)

| ADR | Decision | Status | Date |
|---|---|---|---|
| ADR-001 | Pure-Python engine separated from API and DB | Accepted | 2026-12-05 |
| ADR-002 | Unified resource-constrained scheduling model; railway and urban as adapters | Accepted | 2026-12-05 |
| ADR-003 | SQLite (MVP, `create_all`); PostgreSQL + Alembic post-MVP | Accepted | 2026-12-05 |
| ADR-004 | Simple GA baseline in the MVP (required by the PLO module brief) | Accepted | 2026-12-05 |
| ADR-005 | Random-key encoding + serial decoder + discrete moves (DHHO) | Accepted | 2026-12-05 |
| ADR-006 | MOHHO with external archive + crowding + leader tournament | Accepted | 2026-12-05 |
| ADR-007 | Safety rules are hard constraints, never penalties | Accepted | 2026-12-05 |
| ADR-008 | Safety = hard rules + margin objective; security = model-based exposure objective | Accepted | 2026-12-05 |
| ADR-009 | Thread executor + in-process ProgressBus; WS → SSE → polling | Accepted | 2026-12-05 |
| ADR-010 | Local deployment only for the MVP | Accepted | 2026-12-05 |

---

## 6. Core Files and Directories

Status: `planned` · `created` · `stable`. All entries are currently `planned`.

| Path | Purpose | Status |
|---|---|---|
| `backend/app/main.py` | App factory, lifespan, static UI mount | planned |
| `backend/app/config.py` | Settings | planned |
| `backend/app/core/` | Domain model (network, vehicles, instance, schedule, rng) | planned |
| `backend/app/datasets/` | Generators, JSON/CSV import/export | planned |
| `backend/app/scheduling/` | Resources, decoder, problem adapter, objectives, railway/urban adapters, MILP | planned |
| `backend/app/safety/` | Constraints, validator, repair, risk models, indicators, audit | planned |
| `backend/app/optimization/` | HHO, DHHO, MOHHO, encoding, operators, Pareto, registry | planned |
| `backend/app/simulation/` | SimPy simulator, perturbations | planned |
| `backend/app/benchmark/` | FCFS, GA, runner, stats, report | planned |
| `backend/app/services/` | Run manager, progress bus, instance builder, export, … | planned |
| `backend/app/db/` | SQLAlchemy models and repositories | planned |
| `backend/app/schemas/` | Pydantic API schemas | planned |
| `backend/app/api/` | Routers, WS/SSE, error handlers | planned |
| `backend/tests/` | unit / integration / api tests | planned |
| `frontend/src/` | React app (api, hooks, store, components, features, pages) | planned |
| `frontend/e2e/` | Playwright tests | planned |
| `data/samples/` | Sample datasets | planned |
| `experiments/` | Benchmark configs, examples, results | planned |
| `docs/` | Model, architecture, API, user guide, ADRs, results | planned |
| `run_local.sh`, `Makefile`, `README.md` | Local run & dev commands | planned |

---

## 7. Core Classes and Functions

| Symbol | Module | Phase | Status |
|---|---|---|---|
| `make_rng`, `spawn_rngs` | `app/core/rng.py` | 0 | planned |
| `Network`, `Instance`, `InstanceIndex`, `Schedule`, `Violation` | `app/core/*` | 3 | planned |
| `to_networkx`, `validate_route`, `running_time` | `app/core/graph.py` | 3 | planned |
| `ObjectiveEvaluator`, `TimeObjective`, `compute_metrics` | `app/scheduling/objectives.py`, `metrics.py` | 4 | planned |
| `solve_milp` | `app/scheduling/milp.py` | 4 | planned |
| `generate_railway`, `generate_urban`, `load_json`, `load_csv_bundle` | `app/datasets/*` | 5 | planned |
| `HarrisHawksOptimizer`, `levy_flight`, `HistoryRecorder`, `CancelToken`, registry | `app/optimization/*` | 6 | planned |
| `RandomKeyEncoding`, `ResourceTimetable`, `SerialScheduleDecoder`, `SchedulingProblem`, `DiscreteHarrisHawksOptimizer` | `app/optimization/*`, `app/scheduling/*` | 7 | planned |
| `ParetoArchive`, `crowding_distance`, `hypervolume`, `MultiObjectiveHHO` | `app/optimization/pareto.py`, `mohho.py` | 8 | planned |
| `ScheduleValidator`, `RepairOperator`, `SafetyRiskModel`, `SecurityRiskModel`, `compute_safety_indicators` | `app/safety/*` | 9 | planned |
| `RailwayAdapter`, `time_distance_series` | `app/scheduling/railway.py` | 10 | planned |
| `UrbanAdapter`, `headway_series` | `app/scheduling/urban.py` | 11 | planned |
| `ScheduleSimulator`, `PerturbationModel` | `app/simulation/*` | 12 | planned |
| `RunManager`, `ProgressBus`, `InstanceBuilder`, `ExportService` | `app/services/*` | 13 | planned |
| `FCFSScheduler`, `SimpleGA`, `BenchmarkRunner` | `app/benchmark/*` | 15 | planned |
| `audit_database` | `app/safety/audit.py` | 16 | planned |

---

## 8. API Endpoints

Base path: `/api/v1`. Full spec: `Dev-Plan.md` §8.2.

| # | Method | Path | Scope | Status | Test |
|---|---|---|---|---|---|
| E01 | GET | `/health` | MVP | planned | |
| E02–E07 | GET/POST/PUT/DELETE | `/networks`, `/networks/{id}`, `/networks/{id}/graph` | MVP | planned | |
| E08 | PATCH | `/networks/{id}/nodes/{code}` … | POST | planned | |
| E09–E15 | GET/POST/DELETE | `/datasets`, `/datasets/generate`, `/datasets/import`, `/datasets/{id}`, `/datasets/{id}/validate` | MVP | planned | |
| E16–E17 | GET | `/algorithms`, `/algorithms/{name}/schema` | MVP | planned | |
| E18–E22 | GET/POST/DELETE | `/runs`, `/runs/{id}`, `/runs/{id}/cancel` | MVP | planned | |
| E23 | GET (SSE) | `/runs/{id}/events` | MVP | planned | |
| E24 | WS | `/ws/runs/{id}` | MVP | planned | |
| E25–E29 | GET | `/runs/{id}/solutions`, `…/schedule`, `/pareto`, `/convergence`, `…/violations` | MVP | planned | |
| E30 | POST | `/safety/assess` | MVP | planned | |
| E31–E32 | POST/GET | `/simulations`, `/simulations/{id}` | MVP | planned | |
| E33–E34 | POST/GET | `/benchmarks`, `/benchmarks/{id}` | MVP | planned | |
| E35 | GET | `/compare` | MVP | planned | |
| E36–E37 | GET | `/export/runs/{id}`, `/export/benchmarks/{id}` | MVP | planned | |
| E38 | GET | `/dashboard/summary` | MVP | planned | |
| E39 | POST | `/runs/{id}/reschedule` | POST | planned | |
| E40 | * | `/auth/*` | POST | planned | |

---

## 9. Known Issues and Technical Debt

| ID | Type | Description | Severity | Phase | Status |
|---|---|---|---|---|---|
| — | — | None yet | — | — | — |

Planned, accepted simplifications (MVP). These are intentional, not bugs:
- Signal cycles are not modelled in optimization (urban conflict zones only).
- `create_all` instead of migrations.
- In-process ProgressBus (single server process).
- Simplified security risk scores (synthetic, model-based).

---

## 10. Testing and Validation Status

| Suite | Command | Status | Last result | Coverage |
|---|---|---|---|---|
| Backend unit + property | `cd backend && pytest tests/unit` | not set up | — | — |
| Backend integration | `pytest tests/integration` | not set up | — | — |
| API | `pytest tests/api` | not set up | — | — |
| Frontend unit | `cd frontend && npm test` | not set up | — | — |
| E2E | `cd frontend && npm run test:e2e` | not set up | — | — |
| Safety audit | `python -m app.safety.audit` | not set up | — | — |
| Reproducibility | `python scripts/repro_check.py` | not set up | — | — |
| Quick benchmark | `python -m app.benchmark.cli --config experiments/configs/quick.yaml` | not set up | — | — |

Validation log (scientific results, all simulated or model-based unless stated otherwise):

| Date | Experiment | Result summary | Location |
|---|---|---|---|
| — | — | — | — |

---

## 11. Next Development Steps

1. **Phase 0:** scaffold the repository exactly as in `Dev-Plan.md` §11, then implement tasks 0.1–0.9. Exit when `make dev` and `make test` are green (milestone M0).
2. **Phase 1:** write `docs/requirements.md` and `docs/use-cases.md` with the traceability matrix.
3. **Phases 2 and 3 in parallel:** literature review + ADR-005/006 files; domain model in `app/core`.
4. Keep this file updated at the end of each session (§1, §3, §11).

---

## 12. Changelog

| Date | Version | Change |
|---|---|---|
| 2026-12-05 | Dev-Plan 1.0.0 / Handoff 1.0.0 | Initial planning documents. Merged the PLO module brief (railway DHHO, FCFS/GA comparison, FastAPI, React, deployment) with the safety-aware multi-objective framework spec. GA kept in the MVP (ADR-004). Choices: React+Vite+TS, SQLite, local deployment, English. |
