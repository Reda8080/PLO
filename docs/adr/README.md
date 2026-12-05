# Architectural Decision Records

| ADR | Title | Status |
|---|---|---|
| [ADR-001](ADR-001-pure-engine.md) | Pure-Python engine separated from FastAPI and the DB | Accepted |
| [ADR-002](ADR-002-unified-resource-model.md) | Unified resource-constrained model; railway/urban adapters | Accepted |
| [ADR-003](ADR-003-sqlite.md) | SQLite with `create_all` for the MVP | Accepted |
| [ADR-004](ADR-004-ga-baseline.md) | Simple GA baseline in the MVP | Accepted |
| [ADR-005](ADR-005-encoding.md) | Random keys + serial decoder + discrete moves | Accepted (amended: buffer keys) |
| [ADR-006](ADR-006-mo-archive.md) | MOHHO archive, crowding truncation, leader tournament | Accepted |
| [ADR-007](ADR-007-hard-safety-constraints.md) | Safety rules are hard constraints | Accepted |
| [ADR-008](ADR-008-safety-vs-security.md) | Safety vs security definitions | Accepted |
| [ADR-009](ADR-009-executor-progress.md) | Thread executor, ProgressBus, WS → SSE → polling | Accepted |
| [ADR-010](ADR-010-local-deployment.md) | Local deployment only | Accepted |
| [ADR-011](ADR-011-json-columns.md) | JSON columns, generator→decoder dependency, audit in services | Accepted |

ADR-001…ADR-010 come from Dev-Plan §19; ADR-011 records implementation deviations.
