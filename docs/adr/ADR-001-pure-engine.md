# ADR-001 — Pure-Python engine separated from FastAPI and the DB
**Status:** Accepted
**Context:** The optimizer must be testable, scriptable from `experiments/` and CLIs, and reusable later (distributed runs).
**Decision:** `core, datasets, scheduling, safety, optimization, simulation, benchmark` contain no FastAPI/SQLAlchemy/DB code; services orchestrate engine + DB; the API is thin.
**Consequences:** Enforced by `tests/unit/test_architecture.py` (engine ↛ `app.api/db/services/schemas`, `fastapi`, `sqlalchemy`). Intra-engine layering and "api must not use engine internals" are not enforced and are partly violated (see `docs/architecture.md` §1.2). The DB audit moved to `services/` (ADR-011).
