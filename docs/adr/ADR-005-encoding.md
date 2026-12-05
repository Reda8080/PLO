# ADR-005 — Random keys + serial decoder + discrete moves for DHHO
**Status:** Accepted (amended)
**Context:** HHO is continuous; scheduling needs permutations and resource choices, and every schedule must be safe.
**Decision:** Random-key vector decoded into a vehicle priority permutation (argsort) and per-stop platform/bay preferences; a serial decoder produces hard-feasible schedules; DHHO adds delay-guided discrete moves (swap, insert, block reverse, platform flip) in rapid dives and periodic elite local search.
**Amendment (as implemented):** a voluntary origin-buffer block of |V| keys was added (D = 2|V| + Σ(m_v+1)) with a matching `buffer` move, so the optimizer can trade delay for safety margin.
**Consequences:** HHO equations stay intact; feasibility by construction; many keys map to one decision (evaluation cache by signature).
