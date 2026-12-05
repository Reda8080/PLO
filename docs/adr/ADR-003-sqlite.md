# ADR-003 — SQLite with `create_all` for the MVP
**Status:** Accepted
**Context:** Local single-user tool; zero setup wanted.
**Decision:** SQLite via SQLAlchemy 2, schema created by `Base.metadata.create_all()` at startup (WAL, foreign keys on). PostgreSQL + Alembic are post-MVP.
**Consequences:** Schema changes need a fresh DB file in the MVP. JSON columns are used heavily (ADR-011).
