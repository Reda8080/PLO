# ADR-002 — Unified resource-constrained model; railway and urban as adapters
**Status:** Accepted
**Context:** Railway and urban scheduling differ mostly in data, not in algorithmics; the problem is not a pure job shop.
**Decision:** One model: vehicles = jobs, route legs = operations, links (headway/clearance/capacity) and node resources (platforms, bays, conflict zones) = resources. `RailwayAdapter`/`UrbanAdapter` only add mode KPIs and views.
**Consequences:** One decoder, validator, objective set and optimizer for both modes. Mode differences live in datasets (single track, bays, inter-green). See `docs/model.md`.
