# ADR-004 — Simple GA baseline in the MVP
**Status:** Accepted
**Context:** The PLO module brief requires "DHHO vs FCFS vs Genetic Algorithm"; the framework spec deferred GA.
**Decision:** MVP baselines are FCFS, standard HHO and a simple permutation GA (OX crossover, swap/insert mutation, tournament, elitism) sharing the same decoder and evaluation budget (`benchmark/baselines/`). PSO and NSGA-II stay post-MVP.
**Consequences:** Benchmarks compare search strategies only, not schedule construction.
