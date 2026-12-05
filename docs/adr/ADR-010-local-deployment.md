# ADR-010 — Local deployment only for the MVP
**Status:** Accepted
**Context:** The user chose local execution; single user.
**Decision:** `run_local.sh` (`setup`, `dev`, `prod`, `test`); in `prod` FastAPI serves the built SPA on 127.0.0.1:8000. No auth, Docker or cloud (Phase 26).
**Consequences:** Must not be exposed publicly; CORS restricted to configured origins.
