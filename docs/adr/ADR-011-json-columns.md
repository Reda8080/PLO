# ADR-011 — JSON columns and related layout deviations
**Status:** Accepted (records deviations from Dev-Plan §6.2, §4.3 and Phase 16)
**Context:** The normalized schema of §6.2 duplicated the validated dataset file format and added mapping code without MVP benefit.
**Decisions:**
1. Network content (`networks.content`) and dataset content (`datasets.content`, `rules`, `generator_params`) are stored as JSON documents in the dataset-file format instead of `nodes/links/resources/vehicle_types/vehicles/route_stops` tables.
2. Convergence history is a JSON list on the `runs` row (`runs.convergence`), not a `convergence_points` table.
3. Benchmark raw results, summary and statistics are JSON on `benchmarks` (`results`, `summary`, `stats`), not a `benchmark_results` table.
4. The `datasets` package depends on `scheduling`: the generator decodes the unperturbed scenario (FCFS) so the planned timetable is conflict-free.
5. The safety audit lives in `app/services/audit.py` (`python -m app.services.audit [--database-url …]`), not `app/safety/audit.py`, because engine packages must not import the DB layer (ADR-001).
**Consequences:** Simpler persistence and exact round-trip of datasets; no SQL querying inside dataset/benchmark content; schema changes of the file format need no migration but old rows must stay readable by `DatasetFile`.
