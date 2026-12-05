# HawkFlow — Safety-Aware Multi-Objective Harris Hawks Optimization for Railway & Urban Scheduling

HawkFlow schedules trains (railway mode) and buses (urban mode) on a shared network so that **total
weighted delay is minimized while every hard safety rule holds** (headways, single-track opposing
clearance, platform/bay exclusivity, link capacity, intersection inter-green, no overtaking).

It implements a **Discrete Harris Hawks Optimizer (DHHO)** with a random-key encoding and a
serial schedule decoder that is *feasible by construction*, a **multi-objective HHO (MOHHO)** over
time / safety-risk / security-exposure objectives, and baselines (**FCFS**, standard continuous
**HHO**, **Genetic Algorithm**, and an exact **MILP** for tiny instances). A FastAPI backend and a
React dashboard expose network & dataset management, optimization runs with live progress,
Gantt / time–distance charts, Pareto fronts, SimPy stochastic simulation, benchmarks and exports.

> Safety and security indicators are **model-based / simulated**. They are not a certified
> real-world safety assessment.

## Quick start (local)

Requirements: Python ≥ 3.11 and Node.js ≥ 18.

### Windows (PowerShell)

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass   # allow scripts in this window only
.\run_local.ps1 setup    # creates .venv, installs backend + frontend deps, copies .env.example
.\run_local.ps1 dev      # API in a new window on http://localhost:8000, UI on http://localhost:5173
.\run_local.ps1 prod     # single process: API + built UI on http://127.0.0.1:8000
```

### Linux / macOS / Git Bash

```bash
./run_local.sh setup     # creates .venv, installs backend + frontend deps, copies .env.example
./run_local.sh dev       # API on http://localhost:8000 (docs at /docs), UI on http://localhost:5173
```

To run in production mode (one process serves both the API and the built UI on http://127.0.0.1:8000):

```bash
./run_local.sh prod
```

The SQLite database (`hawkflow.db`) is created on first start and seeded with the sample datasets
in `data/samples/`.

## Using it

1. **Datasets**: pick a seeded sample, generate a synthetic one (railway/urban, tiny → large), or
   import a JSON file / CSV ZIP bundle (format: `docs/model.md`, examples in `data/samples/`).
2. **Optimize**: choose an algorithm (DHHO recommended), objectives (time only, weighted, ε-constraint
   or Pareto), budget and seed; follow live progress over WebSocket.
3. **Results**: OpenStreetMap playback of the vehicles moving through the network, Gantt chart per resource, time–distance diagram (railway) or headway chart (urban),
   KPIs (delay, punctuality, utilization, safety compliance), Pareto front with the knee point.
4. **Simulate** a schedule under stochastic disturbances, **compare** runs, run **benchmarks**
   (Wilcoxon tests), and **export** CSV / JSON.

See `docs/user-guide.md` for a walkthrough with screenshots.

## Tests & quality

```bash
make test-backend        # 88 pytest tests, ~93 % coverage
make test-frontend       # Vitest
make lint
make repro               # same seed ⇒ identical results for every algorithm
make audit               # re-validates every stored schedule against HC-1…HC-10
make bench-quick         # 5-rep benchmark → experiments/results/<timestamp>/report.md
```

## Repository layout

| Path | Content |
|---|---|
| `backend/app/core` | Network, vehicles, instance, schedule data model |
| `backend/app/scheduling` | Resource timetables, serial decoder, objectives, metrics, MILP, mode adapters |
| `backend/app/safety` | Hard-constraint validator, repair/reject policy, safety & security risk models |
| `backend/app/optimization` | HHO, DHHO, MOHHO, Pareto archive, encoding, operators, registry |
| `backend/app/benchmark` | FCFS & GA baselines, benchmark runner, statistics, report |
| `backend/app/simulation` | SimPy schedule simulator with perturbations |
| `backend/app/{api,db,services,schemas}` | FastAPI routers, SQLAlchemy models, run manager, progress bus |
| `frontend/` | React + Vite + TypeScript dashboard |
| `data/samples/` | Sample railway & urban datasets |
| `experiments/` | Benchmark configs (results are git-ignored) |
| `docs/` | Model, architecture, API, requirements, ADRs, user guide, benchmark results |
| `Dev-Plan.md`, `Handoff.md` | Development plan and live progress tracker |

## Documentation

- `docs/model.md`: mathematical model (objectives, constraints HC-1…HC-10, encoding, decoder)
- `docs/architecture.md`, `docs/api.md`, `docs/adr/`
- `docs/results/mvp-benchmark.md`: DHHO vs FCFS / HHO / GA
- `Dev-Plan.md` (phases 0–26) and `Handoff.md` (current status)
