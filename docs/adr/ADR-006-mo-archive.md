# ADR-006 — MOHHO with external archive, crowding truncation and leader tournament
**Status:** Accepted
**Context:** 2–3 objectives (time, safety, security); a simple, established MO scheme was needed.
**Decision:** External archive (default 50) of non-dominated solutions; crowding-distance truncation; leader by binary tournament on crowding (or random); Pareto-dominance acceptance with a seeded coin flip on ties; reported solution = archive point closest to the ideal point in FCFS-normalized space.
**Consequences:** Exact hypervolume for ≤ 3 objectives. The HV reference point is fixed at the first archive evaluation (1.1 × max(normalized front, 1)); benchmark HV uses a different reference (1.1 in normalized space), so values are not comparable across the two.
