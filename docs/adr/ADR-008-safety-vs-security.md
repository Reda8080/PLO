# ADR-008 — "Safety" vs "security"
**Status:** Accepted
**Context:** The terms were ambiguous in the specification.
**Decision:** Safety = hard separation rules + a safety-margin objective f2 (headway-margin deficit + crowding). Security = model-based passenger exposure objective f3 (risk-weighted passenger-hours with time-of-day factors).
**Consequences:** All indicators are labelled `metric_basis: "model-based"` (simulation: `"simulated"`) and are not certified assessments.
