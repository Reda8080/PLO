# HawkFlow — Requirements and Traceability

| Field | Value |
|---|---|
| Source | Dev-Plan.md §1–§3, §7, §8, §13–§16 (requirement IDs are kept identical) |
| Baseline | engine/API version 0.1.0 (MVP) |
| Phase | Phase 1 (FR-1.1, TR-1.1) |

Status legend: **Done** = implemented and covered by an automated test; **Done (untested)** =
implemented, no dedicated automated test; **Partial** = implemented with a documented deviation;
**Frontend** = owned by the React application (not covered here; see `frontend/`).

---

## 1. Problem statement

**Railway.** Trains with fixed routes over stations (platforms) and block sections (single- or
double-track links) must be timetabled so that headway, single-track clearance, platform
exclusivity and capacity rules always hold, while weighted arrival delay (and optionally
safety-margin deficit and passenger security exposure) is minimized.

**Urban.** Buses/BRT with fixed routes over a road grid (stops with bays, signalised
intersections modelled as conflict zones, multi-capacity road links) are scheduled under the
same rules (bunching minimum headway, bay separation, inter-green).

Both are instances of one resource-constrained scheduling model with routing precedence
(`docs/model.md`, ADR-002).

### Actors

One actor, **Planner/Researcher** (single local user, no authentication). See `docs/use-cases.md`.

### KPIs (Phase 1, task 1.3) — `scheduling/metrics.py::compute_metrics`

| KPI | Key | Definition |
|---|---|---|
| Total weighted delay | `total_weighted_delay_s` | $\sum_v\sum_i w_v\Delta_{v,i}$ |
| Average / max delay | `avg_delay_s`, `max_delay_s` | over final (terminus) delays |
| Delayed vehicles | `n_delayed` | final delay > punctuality threshold |
| Punctuality | `punctuality_pct` | share of planned arrivals with delay ≤ threshold (180 s railway, 120 s urban in generated data; `SafetyRules.punctuality_threshold_s`) |
| Waiting time | `total_waiting_s` | $\sum W_{v,i}$ (model.md §2.3) |
| Resource utilization | `resource_utilization` | mean/max occupied share per resource class (`platform_mean`, `link_max`, …) |
| Safety compliance | `safety_compliance_pct`, `n_violations` | $100(1-\#\text{violations}/\#\text{checks})$ from the validator |
| Min headway margin | `min_headway_margin_s` | smallest gap above the legal minimum |
| Security exposure | $f_3$ / `security_top_nodes` | model.md §3.3 |
| Hypervolume | `runs.hypervolume` | MOHHO runs only |
| Runtime | `runs.runtime_s` | wall-clock |
| Urban only | `headway_cv`, `bunching_events` | `UrbanAdapter.kpis` |
| Railway only | `single_track_occupied_s`, `delay_propagation_s` | `RailwayAdapter.kpis` |

All safety/security KPIs carry `metric_basis: "model-based"`; simulation results carry `"simulated"`.

---

## 2. Functional requirements

### 2.1 Backend engine (FR-BE)

| ID | Requirement | Status | Notes / deviations |
|---|---|---|---|
| FR-BE-01 | Standard continuous HHO validated on Sphere, Rastrigin, Rosenbrock | Partial | Implemented; tests cover Sphere, Rastrigin, Ackley — **Rosenbrock is defined but not tested** |
| FR-BE-02 | DHHO: random keys + discrete moves + decoder | Done | Extra `buffer` move and buffer keys (ADR-005) |
| FR-BE-03 | MOHHO: external archive, leader selection, crowding truncation | Done | |
| FR-BE-04 | Static railway network modelling | Done | `Network` + `RailwayAdapter`; parallel links not supported |
| FR-BE-05 | Static urban network modelling | Done | `UrbanAdapter`; conflict zones as node resources |
| FR-BE-06 | Synthetic generation + JSON/CSV import | Done | Generator sizes differ from Phase 5 (see §5) |
| FR-BE-07 | Serial schedule-generation decoder | Done | |
| FR-BE-08 | Travel/waiting/delay computation and optimization | Done | Waiting definition differs (model.md §2.3) |
| FR-BE-09 | Basic safety and security risk models | Done | Formula deviations in model.md §3 |
| FR-BE-10 | Mandatory safety constraint enforcement | Done | Decoder by construction |
| FR-BE-11 | Conflict detection and independent validation | Done | `ScheduleValidator` |
| FR-BE-12 | Pareto front + hypervolume (2–3 objectives) | Done | |
| FR-BE-13 | Convergence history | Done | Stored as JSON on `runs.convergence` (ADR-011) |
| FR-BE-14 | SimPy simulation with perturbations | Done | |
| FR-BE-15 | Baselines FCFS, standard HHO, GA | Done | |
| FR-BE-16 | Reproducible, seeded experiments | Done | |

### 2.2 API (FR-API)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| FR-API-01 | Dataset create / generate / import / retrieve | Done | plus `GET /datasets/{id}/file` |
| FR-API-02 | Algorithm list + JSON-Schema of parameters | Done | |
| FR-API-03 | Non-blocking execution and cancellation | Done | 202 + background thread |
| FR-API-04 | Progress via WebSocket, SSE, polling | Done | SSE only for runs; WS also for benchmarks |
| FR-API-05 | Result retrieval | Done | violations are re-validated on request |
| FR-API-06 | Simulation execution and retrieval | Done | polling only (no progress stream) |
| FR-API-07 | Benchmark execution and retrieval | Partial | objective config fixed to time-only; MOHHO not allowed in benchmarks |
| FR-API-08 | Export CSV/JSON | Done | |
| FR-API-09 | Input validation and uniform errors | Done | error codes not declared in OpenAPI responses (only 2xx/422) |

### 2.3 Frontend (FR-UI-01 … FR-UI-14)

Owned by `frontend/` (React). They are listed in Dev-Plan §3.1.3 and are out of scope for this
backend traceability matrix, except where a backend endpoint feeds them (see §4, column "API").

### 2.4 Optimization requirements (OR, Dev-Plan §7)

| ID | Status | Implemented in | Notes |
|---|---|---|---|
| OR-01 | Done | `optimization/hho.py`, `operators.py::levy_flight` | Eqs. (1), (4), (6), (7)–(13) of Heidari et al. 2019 |
| OR-02 | Done | `optimization/dhho.py`, `operators.py` | moves: swap, insert, block_reverse, platform_flip, **buffer**; 70 % of moves focus on the 5 most-delayed vehicles |
| OR-03 | Done | `optimization/mohho.py`, `pareto.py` | strategies `weighted`/`epsilon` belong to DHHO; MOHHO always uses `pareto` |
| OR-04, OR-05 (MVP part) | Done | `scheduling/decoder.py` | platform/bay choice only |
| OR-06 | Done | `scheduling/objectives.py` | |
| OR-07 | Done | `safety/risk.py` | |
| OR-08 | Done | `decoder.py`, `validator.py`, `repair.py` | |
| OR-09 (MVP part) | Done | HC-8 + crowding term of $f_2$ | |
| OR-11 | Done | `pareto.py::hypervolume` | exact for ≤ 3 objectives |
| OR-12 | Partial | `optimization/base.py::HistoryPoint` | no stagnation detection |
| OR-13 | Done | `core/rng.py` | `spawn_rngs` exists but optimizers use one `make_rng(seed)` stream |
| OR-14 | Partial | `optimization/base.py::Termination` | iterations, max evals, time limit, cancel; no stagnation criterion; budget is checked per hawk, so a run can exceed `max_evals` by a few evaluations |
| OR-15 | Done | `benchmark/baselines/`, `benchmark/runner.py` | equal `max_evals` budget |
| OR-10, OR-16 | POST | — | not started |

---

## 3. Non-functional requirements

Dev-Plan names technical requirements `TR-*`; the NFR IDs below group §13–§16 and the TRs.

| ID | Requirement (source) | Status | Evidence |
|---|---|---|---|
| NFR-01 | Engine packages free of FastAPI/SQLAlchemy/DB imports (§4.1, §16) | Done | `tests/unit/test_architecture.py::test_engine_does_not_import_web_layers` |
| NFR-02 | No global NumPy RNG; one seed per run (OR-13) | Done | `test_no_global_numpy_rng`, `test_rng_reproducible` |
| NFR-03 | Reproducibility: same dataset + algorithm + params + seed ⇒ identical objectives (AC-14) | Done | `test_seed_reproducibility[*]`, `scripts/repro_check.py` |
| NFR-04 | Safety never traded for time; stored solutions 100 % compliant (§7 rule) | Done | `test_safety_never_traded_for_time`, `test_no_stored_violation`, `app/services/audit.py` |
| NFR-05 | Non-blocking API; long jobs return 202 (§8.1, §8.3) | Done | `test_run_lifecycle_ws_and_results`, `test_cancel_run` |
| NFR-06 | Uniform error envelope with `request_id`; no stack traces in HTTP responses (§13.2) | Done | `test_error_envelope` (note: WS/SSE `failed` events include a 3-frame traceback) |
| NFR-07 | Input limits: upload ≤ `MAX_UPLOAD_MB`, vehicles ≤ `MAX_VEHICLES`, population ≤ 200, iterations ≤ 5 000, time limit ≤ 3 600 s (§16) | Done | `test_generate_and_import` (413), Pydantic bounds |
| NFR-08 | Safe uploads: JSON/CSV only, ZIP path-traversal and size checks (§16) | Done | `test_bad_zip`, `datasets/importers.py::load_zip` |
| NFR-09 | Local single-user deployment, binds 127.0.0.1, CORS restricted (§16, ADR-010) | Done (untested) | `run_local.sh`, `config.py` |
| NFR-10 | Performance targets (§15): decode ≤ 20 ms, DHHO medium ≤ 60 s, MOHHO medium ≤ 90 s, sim 30 reps ≤ 10 s, 2 concurrent runs | Done (untested) | no automated performance test; measured in `docs/results/` |
| NFR-11 | Backend coverage ≥ 80 % on optimization/scheduling/safety (AC-13) | See `make test-backend` | coverage report, not asserted by a test |
| NFR-12 | Full backend suite < 3 min with fast settings (§14) | Done | `FAST` params in `tests/conftest.py` |
| NFR-13 | Model-based labelling of every safety/security indicator (§0) | Done | `metric_basis` fields; `SafetyAssessOut.disclaimer` |
| NFR-14 | Engine version stored with every run (§16) | Done | `runs.engine_version` |
| NFR-15 | Structured logging with request id; JSON option (§13.3) | Partial | request middleware + `LOG_JSON`; no run-scoped logger adapter |

---

## 4. Traceability matrix

Test file abbreviations: `U/core` = `backend/tests/unit/test_core.py`, `U/ds` = `test_datasets.py`,
`U/opt` = `test_optimization.py`, `U/ss` = `test_scheduling_safety.py`, `U/sb` =
`test_simulation_benchmark.py`, `U/arch` = `test_architecture.py`, `I` =
`backend/tests/integration/test_end_to_end.py`, `A` = `backend/tests/api/test_api.py`.
Phase = Dev-Plan owner phase.

| Requirement | Phase | Module / file (`backend/app/…`) | Test(s) |
|---|---|---|---|
| FR-BE-01 | 6 | `optimization/hho.py`, `operators.py`, `test_functions.py`, `base.py::ContinuousProblem` | U/opt `test_hho_sphere`, `test_hho_rastrigin`, `test_hho_history_bounds_and_callback`, `test_levy_shape` |
| FR-BE-02 | 7 | `optimization/dhho.py`, `encoding.py`, `operators.py`, `scheduling/problem.py` | U/opt `test_encoding_roundtrip`, `test_neighbours_valid`, `test_dhho_beats_fcfs[*]`, `test_dhho_matches_milp_on_tiny` |
| FR-BE-03 | 8 | `optimization/mohho.py`, `pareto.py` | U/opt `test_archive_never_dominated`, `test_crowding_extremes_infinite`, `test_mohho_front_non_dominated[*]` |
| FR-BE-04 | 3, 10 | `core/*.py`, `scheduling/railway.py` | U/core `test_instance_index_and_running_time`, `test_invalid_link_and_node`; U/sb `test_mode_adapters` |
| FR-BE-05 | 3, 11 | `core/*.py`, `scheduling/urban.py` | U/sb `test_mode_adapters`; U/ss `test_decoder_always_feasible` (urban param) |
| FR-BE-06 | 5 | `datasets/generator.py`, `importers.py`, `exporters.py`, `schemas_io.py`, `cli.py` | U/ds all tests; A `test_generate_and_import` |
| FR-BE-07 | 7 | `scheduling/decoder.py`, `resources.py` | U/ss `test_decoder_reproduces_feasible`, `test_decoder_always_feasible`, `test_decoder_feasible_on_medium_with_branch`, `test_decoder_deterministic`, `test_node_timetable_separation`, `test_link_timetable_rules` |
| FR-BE-08 | 4 | `scheduling/objectives.py`, `metrics.py` | U/ss `test_time_objective_hand_computed`, `test_metrics_and_indicators` |
| FR-BE-09 | 9 | `safety/risk.py`, `indicators.py` | U/ss `test_safety_risk_decreases_with_buffer`, `test_security_risk_zero_without_risk_scores` |
| FR-BE-10 | 7, 9 | `scheduling/decoder.py`, `safety/repair.py` | U/ss `test_decoder_always_feasible`, `test_repair_fixes_injected_conflicts`, `test_reject_policy`; I `test_safety_never_traded_for_time` |
| FR-BE-11 | 9 | `safety/validator.py`, `constraints.py` | U/ss `test_validator_detects_each_hc[HC-1..HC-10]`, `test_base_schedule_is_valid` |
| FR-BE-12 | 8 | `optimization/pareto.py` | U/opt `test_dominance_and_mask`, `test_hypervolume_known`; A `test_mohho_pareto_and_compare` |
| FR-BE-13 | 6 | `optimization/base.py`, `services/run_manager.py` | U/opt `test_hho_history_bounds_and_callback`; A `test_run_lifecycle_ws_and_results` |
| FR-BE-14 | 12 | `simulation/engine.py`, `perturbation.py` | U/sb `test_zero_noise_simulation_equals_plan`, `test_simulation_noise_and_determinism`; A `test_simulation` |
| FR-BE-15 | 15 | `benchmark/baselines/fcfs.py`, `ga.py`, `runner.py`, `stats.py`, `report.py` | U/opt `test_ox_crossover_is_permutation`; U/sb `test_benchmark_runner_and_report` |
| FR-BE-16 | 0, 6 | `core/rng.py` | U/core `test_rng_reproducible`; U/opt `test_seed_reproducibility[hho,dhho,mohho,ga,fcfs]`; U/ds `test_generator_deterministic` |
| FR-4.3 (MILP) | 4 | `scheduling/milp.py` | U/opt `test_dhho_matches_milp_on_tiny` |
| FR-API-01 | 13 | `api/routers/networks.py`, `datasets.py`, `services/dataset_service.py` | A `test_network_crud`, `test_generate_and_import`, `test_samples_seeded` |
| FR-API-02 | 13 | `api/routers/algorithms.py`, `optimization/registry.py` | A `test_health_and_algorithms`; U/opt `test_registry_schemas` |
| FR-API-03 | 13 | `api/routers/runs.py`, `services/run_manager.py`, `optimization/base.py::CancelToken` | A `test_run_lifecycle_ws_and_results`, `test_cancel_run`; U/opt `test_cancel_token_stops_run`, `test_max_evals_budget` |
| FR-API-04 | 13 | `api/ws.py`, `api/routers/runs.py::run_events`, `services/progress_bus.py` | A `test_run_lifecycle_ws_and_results` (WS + SSE on a terminal run) |
| FR-API-05 | 13 | `api/routers/results.py`, `services/result_service.py` | A `test_run_lifecycle_ws_and_results`, `test_mohho_pareto_and_compare` |
| FR-API-06 | 13 | `api/routers/simulations.py` | A `test_simulation` |
| FR-API-07 | 13, 15 | `api/routers/benchmarks.py` | A `test_benchmark_and_dashboard` |
| FR-API-08 | 13 | `api/routers/export.py`, `services/export_service.py` | A `test_run_lifecycle_ws_and_results`, `test_benchmark_and_dashboard` |
| FR-API-09 | 13 | `api/errors.py`, `exceptions.py` | A `test_error_envelope`, `test_generate_and_import` (413/400) |
| E30 safety assess | 9, 13 | `api/routers/safety.py`, `safety/indicators.py` | A `test_run_lifecycle_ws_and_results` (feasible + tampered schedule) |
| E35 compare | 13 | `api/routers/compare.py` | A `test_mohho_pareto_and_compare` |
| E38 dashboard | 13 | `api/routers/dashboard.py` | A `test_benchmark_and_dashboard` |
| FR-16.1 realistic scenarios | 16 | `data/samples/railway_regional_line.json`, `urban_corridor.json` | I `test_realistic_scenario_pipeline[*]` |
| TR-16.3 safety audit | 16 | `services/audit.py` (moved, ADR-011) | **no automated test**; run `make audit` |
| NFR-01 | 0 | all engine packages | U/arch `test_engine_does_not_import_web_layers` |
| NFR-02/03 | 0, 6 | `core/rng.py` | U/arch `test_no_global_numpy_rng`; U/opt `test_seed_reproducibility` |
| NFR-04 | 9, 16 | `services/run_manager.py::_persist` | A `test_no_stored_violation`; I `test_safety_never_traded_for_time` |

### 4.1 Acceptance criteria → tests

| AC | Verified by |
|---|---|
| AC-01 HHO engine | U/opt `test_hho_*` |
| AC-02 discrete scheduling | U/opt `test_dhho_beats_fcfs`, `test_dhho_matches_milp_on_tiny` |
| AC-03 valid non-dominated solutions | U/opt `test_mohho_front_non_dominated`, `test_archive_never_dominated` |
| AC-04 urban + railway | parametrized `any_small` fixture; I `test_realistic_scenario_pipeline` |
| AC-05 safety constraints enforced | U/ss `test_decoder_always_feasible`, `test_validator_detects_each_hc` |
| AC-06 reject or repair | U/ss `test_repair_fixes_injected_conflicts`, `test_reject_policy` |
| AC-07 API connects front and back | A (all) |
| AC-08 – AC-10 UI | frontend tests / Playwright (outside this document) |
| AC-11 baseline comparison | A `test_mohho_pareto_and_compare`, `test_benchmark_and_dashboard`; U/sb `test_benchmark_runner_and_report` |
| AC-12 export | A `test_run_lifecycle_ws_and_results` |
| AC-13 coverage | `make test-backend` (pytest-cov) |
| AC-14 reproducibility | U/opt `test_seed_reproducibility`; `scripts/repro_check.py` |
| AC-15 local run | `run_local.sh`, `README.md` |

---

## 5. Scope boundaries and recorded deviations

MVP limits (§3.2) and out-of-scope list (§3.3) are unchanged. Implementation deviations that
affect requirements:

| Item | Dev-Plan | Implementation |
|---|---|---|
| Generator sizes (FR-5.1/5.2) | railway small 6 / medium 12 stations; urban 4×4 / 6×6 | railway `tiny` 3, `small` 6, `medium` 10, `large` 16 stations (branch only medium/large); urban grid `tiny` 2×2, `small` 3×3, `medium` 4×4, `large` 6×6 |
| `GenerateDatasetIn.perturbation` default | `low` | `medium` |
| Encoding dimension (§5.6) | $\lvert V\rvert+\sum(m_v+1)$ | $2\lvert V\rvert+\sum(m_v+1)$ (buffer keys) |
| Graph type (TR-3.3) | NetworkX `DiGraph` | undirected `nx.Graph` |
| DB schema (§6.2) | normalized tables | JSON columns (ADR-011) |
| Safety audit (TR-16.3) | `python -m app.safety.audit --db` | `python -m app.services.audit --database-url` (ADR-011) |
| MILP size (FR-4.3) | ≤ 8 vehicles | ≤ 10 vehicles |
| Layering (§4.3) | safety depends only on core; api must not use engine internals | `safety/repair.py` imports the decoder; `scheduling/problem.py` imports `optimization.encoding`; `datasets` imports `scheduling` (ADR-011); routers import engine modules directly; only "engine ↛ web/DB" is enforced by tests |
