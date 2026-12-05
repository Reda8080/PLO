# HawkFlow user guide

This guide walks through one complete session, from a dataset to an exported, safety-checked schedule.
Start the app with `./run_local.sh dev` and open http://localhost:5173.
For production mode, run `./run_local.sh prod` and open http://127.0.0.1:8000.

> All safety and security figures are **model-based or simulated**. They are not a certified safety assessment.

## 1. Pick a mode
The **mode switch** in the top bar selects **Railway** or **Urban**. Every page then shows only that mode's datasets and runs.
The sidebar's health dot turns green when the API is reachable.

## 2. Dashboard (`/`)
- Counts of networks, datasets and runs.
- KPIs of the latest completed run: delay, punctuality, utilization and safety compliance.
- Runs by algorithm, and the most recent runs.
- Quick actions: *Generate dataset* and *New optimization*.

## 3. Datasets (`/datasets`)
- **Samples**: eight sample datasets are loaded on first start, from `data/samples/`.
- **Generate**: choose a size (tiny → large), a disturbance level and a seed. The same seed always gives the same dataset.
- **Import**: drop a `.json` dataset, or a `.zip` CSV bundle containing `meta.json`, `nodes.csv`, `links.csv`, `resources.csv`, `vehicle_types.csv`, `vehicles.csv` and `route_stops.csv`. Any warnings are shown after the upload, for example a node without a platform getting a default one. The upload limit is 5 MB.
- **Detail drawer**:
  - vehicles (trains or buses) with their route stops, i.e. the missions;
  - vehicle types and safety rules;
  - the validation result;
  - JSON download and delete.

## 4. Networks (`/networks`)
The network is drawn as an interactive graph:
- Node colour shows security risk and edge colour shows safety risk.
- Single-track sections are dashed.
- Clicking a node lists its platforms, bays or conflict zones. Clicking a link shows its headway, clearance and capacity.

## 5. Run an optimization (`/optimize`)
1. Choose a dataset and an algorithm:
   - **DHHO** is recommended for delay minimisation.
   - **MOHHO** finds trade-offs between time, safety and security.
   - **FCFS**, **HHO** and **GA** are the baselines.
2. Tune the parameters: population, iterations, evaluation budget and time limit. The form is generated from the algorithm's parameter schema.
3. Set the objectives: time only, weighted, ε-constraint, or a **Pareto** front (MOHHO; needs at least 2 objectives).
4. Set the seed (same seed ⇒ same result) and the infeasible-schedule policy (*repair* or *reject*). Then click **Start**.

## 6. Follow and read a run (`/runs/:id`)
- **Live progress** comes over WebSocket, falling back to SSE and then polling. It shows the iteration, evaluations, the best objective, a mini convergence curve and a **Cancel** button.
- **Schedule**:
  - a Gantt chart by resource or by vehicle, with delayed bars highlighted;
  - a **time–distance diagram** (railway) or a **headway regularity** chart (urban);
  - a per-vehicle delay table.
- **Map playback (OpenStreetMap)**: animates every train or bus moving through the network on an OpenStreetMap background.
  - **Schedule to play**: this run's optimized plan, a **simulated replay** of it (create one in the *Simulation* tab first), or the plan of another completed run on the same dataset (e.g. the FCFS baseline). Switching between them shows the effect of optimization and of disturbances.
  - **Vehicle colour** shows the current delay: green ≤ 1 min, orange up to the punctuality threshold, red beyond it. Hover over a vehicle, station or link for details.
  - **Controls**: Play / Pause, Reset, time slider, speed (×10 … ×600). The side panel shows live counts (on the network, moving, at stations, finished), the mean current delay, and the most delayed vehicles.
  - **Placement**: if the dataset's nodes carry `lat`/`lon`, they are placed exactly. Otherwise the metric layout is projected at true scale around the city chosen in *Place network in*. **Move network** lets you click anywhere on the map instead. Without real coordinates, links are drawn as straight lines, not along streets.
  - The map tiles need an internet connection (tile.openstreetmap.org); everything else works offline.
- **Pareto** (MOHHO): pick the X/Y objectives. The knee point and the FCFS reference are marked. Clicking a point selects that schedule for the other tabs.
- **Convergence**: best and mean objective per iteration (plus hypervolume for MOHHO).
- **Safety**: HC-1…HC-10 compliance from the independent validator, safety and security indicators, and any violations. Stored optimized schedules always have zero violations.
- **Simulation**: replays the schedule under random running-time, dwell and incident disturbances (SimPy). It reports mean delay, punctuality and safety interventions.
- **Export**: CSV ZIP (schedule, metrics, Pareto, convergence) or JSON.

## 7. Compare (`/compare`)
- Select completed runs on the same dataset; FCFS is the default baseline.
- The page shows a metrics table with the % change against the baseline, comparison charts, and per-vehicle delay changes.
- **Run baselines** launches FCFS, GA and HHO with the same seed.

## 8. Benchmarks (`/benchmarks`)
- Choose datasets, algorithms, repetitions and an evaluation budget. All algorithms get the same budget.
- Results show mean ± std charts, a summary table and Wilcoxon tests against DHHO, with CSV/JSON export.
- For large studies use the CLI instead: `make bench-mvp`. See `docs/results/mvp-benchmark.md`.

## 9. History (`/history`)
Filter all runs by mode, algorithm or status. From here you can cancel a run, re-run it with the same parameters and seed, or delete it.

## Troubleshooting
| Symptom | Fix |
|---|---|
| Health dot is red | Start the backend: `./run_local.sh dev`, or `cd backend && uvicorn app.main:app` |
| Upload rejected with 413 | The file is larger than `MAX_UPLOAD_MB` (`.env`) |
| A run stays *queued* | `MAX_CONCURRENT_RUNS` runs are already active; wait, or cancel one |
| Reset everything | Stop the server and delete `hawkflow.db`; the samples are re-seeded on the next start |
