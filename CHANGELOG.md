# Changelog

All notable changes to this project are documented here (Keep a Changelog style).

## [0.1.0] — MVP (Stage A, Phases 0–16) — 2026-12-05

### Added
- Unified railway/urban scheduling model: nodes, links, platforms/bays/conflict zones, vehicle routes.
- Serial schedule-generation decoder (feasible by construction) and independent validator for HC-1…HC-10.
- Objectives: weighted delay + waiting (f1), headway-margin/crowding safety risk (f2), security exposure (f3).
- Optimizers: HHO, DHHO (delay-guided discrete moves + elite local search), MOHHO (Pareto archive,
  crowding leader selection, hypervolume, knee point); baselines FCFS and GA; PuLP/CBC MILP for tiny instances.
- SimPy stochastic simulation of a planned schedule.
- Benchmark runner (equal evaluation budget, Wilcoxon tests, CSV/Markdown/figure report).
- Dataset JSON / CSV-ZIP import & export and a synthetic generator; 8 sample datasets.
- FastAPI backend: networks, datasets, algorithms, runs (WebSocket + SSE progress, cancel), results,
  Pareto, convergence, safety assessment, simulations, benchmarks, compare, export, dashboard.
- React + TypeScript dashboard.
- 88 backend tests (unit, property-based, integration, API), reproducibility check, safety audit,
  `run_local.sh`, `Makefile`.
