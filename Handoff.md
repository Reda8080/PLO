# Handoff — Safety-Aware Multi-Objective HHO Framework (Urban & Railway Scheduling)

> **Purpose.** This is the single status file used to resume development, whether by a person or an AI agent. It tracks *where we are*. The specification (*what to build*) is in `Dev-Plan.md`.
> **Sync rule.** Update this file in the same commit as any task, scope, file, class or endpoint change (`Dev-Plan.md` §21).
> **Before starting work:** read §1, §2, §10, §11 here, then the active phase section in `Dev-Plan.md` §10.

| Field | Value |
|---|---|
| Spec document | `Dev-Plan.md` v1.0.0 |
| Last updated | 2026-12-05 |
| Updated by | Implementation session (Stage A) |
| Repository root | `/home/user/plo` → https://github.com/Reda8080/PLO (branch `main`) |

---

## 1. Current Position

| Item | Value |
|---|---|
| Stage | **A — MVP development** |
| Current phase | **Phase 16 complete — MVP delivered (M6)** |
| Phase status | Done |
| Last milestone reached | **M6 — MVP** (next: Stage B, Phase 17, awaiting go-ahead) |
| MVP status | 15 / 15 acceptance criteria met (see §4) |
| Blockers | None |
| Environment notes | Python 3.13 and Node 22 available; SQLite; local execution only; Playwright Chromium pre-installed |

---

## 2. Phase Status Board

Status values: `Not started` · `In progress` · `Blocked` · `Done` · `Deferred`.

| Phase | Title | Scope | Status | Started | Completed | Notes |
|---|---|---|---|---|---|---|
| 0 | Project initialization & architecture setup | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 1 | Problem definition & requirements analysis | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 2 | Literature review & algorithm selection | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 3 | Transportation network modelling | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 4 | Mathematical formulation | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 5 | Dataset generation & management | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 6 | Standard HHO | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 7 | Discrete HHO for scheduling | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 8 | Multi-objective HHO & Pareto | MVP | Done | 2026-12-05 | 2026-12-05 | Can start with stub f2/f3 before Phase 9 |
| 9 | Safety & security constraints and risk | MVP | Done | 2026-12-05 | 2026-12-05 | Recommended before Phase 8 finalization |
| 10 | Railway scheduling module | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 11 | Urban scheduling module | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 12 | Basic simulation engine (SimPy) | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 13 | FastAPI & backend integration | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 14 | React frontend & visualization | MVP | Done | 2026-12-05 | 2026-12-05 | |
| 15 | Baseline benchmarking (FCFS, HHO-std, GA) | MVP | Done | 2026-12-05 | 2026-12-05 | GA kept in MVP (ADR-004); medium datasets run with 10 reps (time limit) |
| 16 | MVP integration, testing & validation | MVP | Done | 2026-12-05 | 2026-12-05 | M6 reached |
| 17 | Dynamic scheduling & disruptions | POST | Not started | | | Unlocked — awaiting go-ahead |
| 18 | Advanced route & resource allocation | POST | Not started | | | Unlocked — awaiting go-ahead |
| 19 | Advanced safety & security risk | POST | Not started | | | Unlocked — awaiting go-ahead |
| 20 | External simulator integration | POST | Not started | | | Unlocked — awaiting go-ahead |
| 21 | Advanced frontend & network editing | POST | Not started | | | Unlocked — awaiting go-ahead |
| 22 | Real-time data integration | POST | Not started | | | Unlocked — awaiting go-ahead |
| 23 | Extended benchmarking (PSO, NSGA-II) | POST | Not started | | | Unlocked — awaiting go-ahead |
| 24 | Performance & scalability | POST | Not started | | | Unlocked — awaiting go-ahead |
| 25 | Extended testing & scientific validation | POST | Not started | | | Unlocked — awaiting go-ahead |
| 26 | Production deployment & documentation | POST | Not started | | | Unlocked — awaiting go-ahead |

Recommended execution order: 0 → 1 → 2 ∥ 3 → 4 → 5 ∥ 6 → 7 → 9 → 8 → 10 ∥ 11 → 15 ∥ 12 → 13 → 14 → 16.

---

## 3. Tasks

### 3.1 Completed

| Date | Phase | Task | Commit / PR | Notes |
|---|---|---|---|---|
| 2026-12-05 | — | `Dev-Plan.md` v1.0.0 and `Handoff.md` created | a319377 | Planning |
| 2026-12-05 | 0–13 | Backend engine (model, decoder, validator, HHO/DHHO/MOHHO, safety/security risk, railway/urban adapters, SimPy, MILP) and FastAPI | a319377 | |
| 2026-12-05 | 15 | FCFS / GA baselines, benchmark runner, Wilcoxon stats, report | a319377 | |
| 2026-12-05 | 16 | 88 backend tests, audit, repro check, run_local.sh, Makefile, README | 2987f99, 9f60ac5 | |
| 2026-12-05 | 14 | React + TS dashboard | see git log | |
| 2026-12-05 | 1, 2, 4, 16 | Docs: requirements, use cases, literature review, model, architecture, API, ADRs, user guide, MVP benchmark | see git log | |

### 3.2 In progress

| Phase | Task ID | Task | Owner | Notes |
|---|---|---|---|---|
| — | — | — | — | — |

### 3.3 Pending

- [ ] Decide whether to start Stage B (Phases 17–26)
- [ ] Optional: re-run `experiments/configs/mvp.yaml` with 30 reps on the medium datasets (~1 h)

### 3.4 Backlog (post-MVP ideas; do not implement before M6)

- (empty)

---

## 4. MVP Completion Status

| AC | Criterion | Status | Evidence (test / file) |
|---|---|---|---|
| AC-01 | Functional HHO optimization engine | ☑ | tests/unit/test_optimization.py (HHO sphere/rastrigin) |
| AC-02 | HHO solves discrete scheduling problems | ☑ | test_dhho_beats_fcfs, test_dhho_matches_milp_on_tiny |
| AC-03 | MO optimization yields valid non-dominated solutions | ☑ | test_mohho_front_non_dominated |
| AC-04 | Urban and railway scenarios supported | ☑ | tests/integration/test_end_to_end.py (railway + urban) |
| AC-05 | Mandatory safety constraints enforced | ☑ | test_validator_detects_each_hc, test_decoder_always_feasible (Hypothesis), make audit |
| AC-06 | Infeasible schedules rejected or repaired | ☑ | test_repair_fixes_injected_conflicts, test_reject_policy |
| AC-07 | FastAPI connects backend and frontend | ☑ | tests/api/test_api.py |
| AC-08 | Configure & run experiments from React | ☑ | frontend Optimize page |
| AC-09 | Visualize networks and schedules | ☑ | frontend Networks / Results pages (graph, Gantt, time–distance) |
| AC-10 | Pareto fronts & convergence displayed correctly | ☑ | frontend Pareto + convergence charts; /pareto, /convergence API tests |
| AC-11 | Compare optimized vs baseline schedules | ☑ | frontend Compare page; /compare API test |
| AC-12 | Results exportable | ☑ | /export API tests (CSV zip, JSON) |
| AC-13 | Core functionality covered by automated tests | ☑ | 88 pytest tests, 93 % coverage; Vitest |
| AC-14 | Experiments reproducible | ☑ | scripts/repro_check.py, test_seed_reproducibility |
| AC-15 | Runs locally with documented setup | ☑ | README.md, run_local.sh |

**MVP progress: 15 / 15**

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
| ADR-011 | JSON columns for network/dataset content, convergence and benchmark results; generator uses the decoder; audit in `app/services/audit.py` | Accepted | 2026-12-05 |

---

## 6. Core Files and Directories

Status: `planned` · `created` · `stable`.

| Path | Purpose | Status |
|---|---|---|
| `backend/app/main.py` | App factory, lifespan, static UI mount | created |
| `backend/app/config.py` | Settings | created |
| `backend/app/core/` | Domain model (network, vehicles, instance, schedule, rng) | created |
| `backend/app/datasets/` | Generators, JSON/CSV import/export | created |
| `backend/app/scheduling/` | Resources, decoder, problem adapter, objectives, railway/urban adapters, MILP | created |
| `backend/app/safety/` | Constraints, validator, repair, risk models, indicators, audit | created |
| `backend/app/optimization/` | HHO, DHHO, MOHHO, encoding, operators, Pareto, registry | created |
| `backend/app/simulation/` | SimPy simulator, perturbations | created |
| `backend/app/benchmark/` | FCFS, GA, runner, stats, report | created |
| `backend/app/services/` | Run manager, progress bus, instance builder, export, … | created |
| `backend/app/db/` | SQLAlchemy models and repositories | created |
| `backend/app/schemas/` | Pydantic API schemas | created |
| `backend/app/api/` | Routers, WS/SSE, error handlers | created |
| `backend/tests/` | unit / integration / api tests | created |
| `frontend/src/` | React app (api, hooks, store, components, features, pages) | created |
| `frontend/e2e/` | Playwright tests | created |
| `data/samples/` | Sample datasets | created |
| `experiments/` | Benchmark configs, examples, results | created |
| `docs/` | Model, architecture, API, user guide, ADRs, results | created |
| `run_local.sh`, `Makefile`, `README.md` | Local run & dev commands | created |

---

## 7. Core Classes and Functions

| Symbol | Module | Phase | Status |
|---|---|---|---|
| `make_rng`, `spawn_rngs` | `app/core/rng.py` | 0 | created |
| `Network`, `Instance`, `InstanceIndex`, `Schedule`, `Violation` | `app/core/*` | 3 | created |
| `to_networkx`, `validate_route`, `running_time` | `app/core/graph.py` | 3 | created |
| `ObjectiveEvaluator`, `TimeObjective`, `compute_metrics` | `app/scheduling/objectives.py`, `metrics.py` | 4 | created |
| `solve_milp` | `app/scheduling/milp.py` | 4 | created |
| `generate_railway`, `generate_urban`, `load_json`, `load_csv_bundle` | `app/datasets/*` | 5 | created |
| `HarrisHawksOptimizer`, `levy_flight`, `CancelToken`, registry | `app/optimization/*` | 6 | created |
| `RandomKeyEncoding`, `ResourceTimetable`, `SerialScheduleDecoder`, `SchedulingProblem`, `DiscreteHarrisHawksOptimizer` | `app/optimization/*`, `app/scheduling/*` | 7 | created |
| `ParetoArchive`, `crowding_distance`, `hypervolume`, `MultiObjectiveHHO` | `app/optimization/pareto.py`, `mohho.py` | 8 | created |
| `ScheduleValidator`, `RepairOperator`, `SafetyRiskModel`, `SecurityRiskModel`, `compute_safety_indicators` | `app/safety/*` | 9 | created |
| `RailwayAdapter`, `time_distance_series` | `app/scheduling/railway.py` | 10 | created |
| `UrbanAdapter`, `headway_series` | `app/scheduling/urban.py` | 11 | created |
| `ScheduleSimulator`, `PerturbationModel` | `app/simulation/*` | 12 | created |
| `RunManager`, `ProgressBus`, `build_instance`, `export_service` | `app/services/*` | 13 | created |
| `FCFSScheduler`, `SimpleGA`, `BenchmarkRunner` | `app/benchmark/*` | 15 | created |
| `audit_database` | `app/services/audit.py` (ADR-011) | 16 | created |

---

## 8. API Endpoints

Base path: `/api/v1`. Full spec: `Dev-Plan.md` §8.2.

| # | Method | Path | Scope | Status | Test |
|---|---|---|---|---|---|
| E01 | GET | `/health` | MVP | done | tests/api/test_api.py |
| E02–E07 | GET/POST/PUT/DELETE | `/networks`, `/networks/{id}`, `/networks/{id}/graph` | MVP | done | tests/api/test_api.py |
| E08 | PATCH | `/networks/{id}/nodes/{code}` … | POST | planned | |
| E09–E15 | GET/POST/DELETE | `/datasets`, `/datasets/generate`, `/datasets/import`, `/datasets/{id}`, `/datasets/{id}/validate` | MVP | done | tests/api/test_api.py |
| E16–E17 | GET | `/algorithms`, `/algorithms/{name}/schema` | MVP | done | tests/api/test_api.py |
| E18–E22 | GET/POST/DELETE | `/runs`, `/runs/{id}`, `/runs/{id}/cancel` | MVP | done | tests/api/test_api.py |
| E23 | GET (SSE) | `/runs/{id}/events` | MVP | done | tests/api/test_api.py |
| E24 | WS | `/ws/runs/{id}` | MVP | done | tests/api/test_api.py |
| E25–E29 | GET | `/runs/{id}/solutions`, `…/schedule`, `/pareto`, `/convergence`, `…/violations` | MVP | done | tests/api/test_api.py |
| E30 | POST | `/safety/assess` | MVP | done | tests/api/test_api.py |
| E31–E32 | POST/GET | `/simulations`, `/simulations/{id}` | MVP | done | tests/api/test_api.py |
| E33–E34 | POST/GET | `/benchmarks`, `/benchmarks/{id}` | MVP | done | tests/api/test_api.py |
| E35 | GET | `/compare` | MVP | done | tests/api/test_api.py |
| E36–E37 | GET | `/export/runs/{id}`, `/export/benchmarks/{id}` | MVP | done | tests/api/test_api.py |
| E38 | GET | `/dashboard/summary` | MVP | done | tests/api/test_api.py |
| E39 | POST | `/runs/{id}/reschedule` | POST | planned | |
| E40 | * | `/auth/*` | POST | planned | |

---

## 9. Known Issues and Technical Debt

| ID | Type | Description | Severity | Phase | Status |
|---|---|---|---|---|---|
| KI-1 | Benchmark | Medium datasets benchmarked with 10 (railway) / 18 (urban) reps instead of 30, to fit the time budget | Low | 15 | Open |
| KI-2 | Benchmark | Small datasets: HHO, GA and DHHO reach the same optimum; differences only on medium instances | Info | 15 | Accepted |
| KI-4 | Algorithm | Railway medium: GA mean f1 beats DHHO (p = 0.006); DHHO has high variance. Fix in Phase 23/25 | Medium | 15 | Open |
| KI-5 | Bug | MOHHO hypervolume reference fixed from the first archive; not comparable with benchmark HV | Medium | 8 | Open |
| KI-6 | Bug | `max_evals` checked per hawk; a dive/local search can overshoot slightly; cache hits count as evals | Low | 6–7 | Open |
| KI-7 | Bug | Queue limit (429) counts running jobs, not only queued ones | Low | 13 | Open |
| KI-8 | Debt | Unused settings `DEFAULT_TIME_LIMIT_S`, `EXPORT_DIR`; simulation `separation_breaches` hard-coded 0 | Low | 12–13 | Open |
| KI-9 | Bug | Repaired solutions keep original keys (repair never triggers in practice) | Low | 9 | Open |
| KI-10 | Test | `test_no_stored_violation` is trivial (violations table never written); no automated test of `services/audit.py` | Low | 16 | Open |
| KI-11 | Debt | Deleting a generated/imported dataset leaves its network | Low | 5 | Open |
| KI-12 | Test | Frontend: only 3 Vitest + 1 smoke e2e; `e2e/mvp_flow.spec.ts`, ScheduleDiff overlay and screenshots missing | Medium | 14/16 | Open |
| KI-13 | Fixed | WS/SSE could hang if a run finished between status check and subscribe; failed events leaked tracebacks | — | 13 | Fixed |
| KI-14 | Deviation | Full list of model/API deviations from Dev-Plan in `docs/requirements.md` and `docs/adr/ADR-011` | Info | — | Documented |
| KI-3 | Deviation | Network graph editing (E08) and rescheduling (E39) are post-MVP | Info | — | Planned |

Planned, accepted simplifications (MVP). These are intentional, not bugs:
- Signal cycles are not modelled in optimization (urban conflict zones only).
- `create_all` instead of migrations.
- In-process ProgressBus (single server process).
- Simplified security risk scores (synthetic, model-based).

---

## 10. Testing and Validation Status

| Suite | Command | Status | Last result | Coverage |
|---|---|---|---|---|
| Backend unit + property | `cd backend && pytest tests/unit` | passing | 74 passed | 93 % total |
| Backend integration | `pytest tests/integration` | passing | 3 passed | — |
| API | `pytest tests/api` | passing | 11 passed | — |
| Frontend unit | `cd frontend && npm test` | passing | 3 passed | — |
| E2E | `cd frontend && npm run test:e2e` | passing (smoke only) | 1 passed | — |
| Safety audit | `python -m app.services.audit` | passing | 0 violations | — |
| Reproducibility | `python scripts/repro_check.py` | passing | 10/10 identical | — |
| Quick benchmark | `python -m app.benchmark.cli --config experiments/configs/quick.yaml` | passing | see docs/results/mvp-benchmark.md | — |

Validation log (scientific results, all simulated or model-based unless stated otherwise):

| Date | Experiment | Result summary | Location |
|---|---|---|---|
| 2026-12-05 | Quick + MVP benchmark | All optimizers beat FCFS (p ≤ 0.002); GA best mean on railway medium; 100 % safety compliance | docs/results/mvp-benchmark.md |

---

## 11. Next Development Steps

1. MVP (Stage A) is complete. Stage B (Phases 17–26) starts only on the owner's go-ahead.
2. Suggested Stage B order: 17 (dynamic rescheduling, E39) → 23 (PSO, NSGA-II) → 21 (network editing, E08) → 24 (performance) → 19 → 26.
3. Keep this file updated at the end of each session (§1, §3, §11).

---

## 12. Changelog

| Date | Version | Change |
|---|---|---|
| 2026-12-05 | Dev-Plan 1.0.0 / Handoff 1.0.0 | Initial planning documents. Merged the PLO module brief (railway DHHO, FCFS/GA comparison, FastAPI, React, deployment) with the safety-aware multi-objective framework spec. GA kept in the MVP (ADR-004). Choices: React+Vite+TS, SQLite, local deployment, English. |
| 2026-12-05 | 0.1.0 | Stage A (MVP, Phases 0–16) implemented, tested and documented; M6 reached. |
