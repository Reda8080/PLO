# ADR-007 — Mandatory safety rules are hard constraints
**Status:** Accepted
**Context:** "Safety must never be compromised to improve travel time."
**Decision:** HC-1..HC-10 are enforced by the decoder and re-checked by an independent validator (different algorithm); infeasible schedules are repaired (re-decode) or rejected; never penalties.
**Consequences:** Stored solutions are 100 % compliant (`test_no_stored_violation`, `python -m app.services.audit`). The `violations` table is effectively never written.
