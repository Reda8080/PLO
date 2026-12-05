# HawkFlow — Literature Review and Algorithm Selection

> **Note.** Bibliographic entries in `docs/references.bib` were compiled without access to the
> publisher records. Every entry (authors, volume, pages, DOI) must be verified before formal
> submission; uncertain fields were left out rather than guessed. Citation keys are given in
> brackets, e.g. [heidari2019hho].

Phase 2 deliverable (Dev-Plan FR-2.1, TR-2.1). For each design choice the review states what
the literature offers, what HawkFlow implements, and the corresponding ADR (`docs/adr/`).

---

## 1. Harris Hawks Optimization

Harris Hawks Optimization (HHO) [heidari2019hho] is a population-based metaheuristic inspired by
the cooperative "surprise pounce" of Harris's hawks. Each hawk $X_i\in[\mathrm{LB},\mathrm{UB}]^D$
is a candidate solution; the best solution found so far is the *rabbit* $X_{\text{rabbit}}$.
The switch between exploration and exploitation is driven by the escaping energy

$$E = 2E_0\Big(1-\frac{t}{T}\Big),\qquad E_0\sim U(-1,1),$$

which decreases over the iterations $t=0..T-1$.

| Phase | Condition | Update |
|---|---|---|
| Exploration (Eq. 1) | $\lvert E\rvert\ge1$, $q\ge0.5$ | $X_{t+1}=X_{\text{rand}}-r_1\lvert X_{\text{rand}}-2r_2X_t\rvert$ |
| | $\lvert E\rvert\ge1$, $q<0.5$ | $X_{t+1}=(X_{\text{rabbit}}-X_m)-r_3(\mathrm{LB}+r_4(\mathrm{UB}-\mathrm{LB}))$, $X_m$ = population mean |
| Soft besiege (Eq. 4) | $r\ge0.5$, $\lvert E\rvert\ge0.5$ | $X_{t+1}=\Delta X-E\lvert J X_{\text{rabbit}}-X_t\rvert$, $\Delta X=X_{\text{rabbit}}-X_t$, $J=2(1-r_5)$ |
| Hard besiege (Eq. 6) | $r\ge0.5$, $\lvert E\rvert<0.5$ | $X_{t+1}=X_{\text{rabbit}}-E\lvert\Delta X\rvert$ |
| Soft besiege with progressive rapid dives (Eqs. 7–10) | $r<0.5$, $\lvert E\rvert\ge0.5$ | $Y=X_{\text{rabbit}}-E\lvert JX_{\text{rabbit}}-X_t\rvert$, $Z=Y+S\odot\mathrm{LF}(D)$; keep the better of $Y$, $Z$ if it improves $X_t$ |
| Hard besiege with progressive rapid dives (Eqs. 11–13) | $r<0.5$, $\lvert E\rvert<0.5$ | as above with $X_m$ in place of $X_t$ inside $Y$ |

The Lévy step $\mathrm{LF}(D)=0.01\,u\,\sigma/\lvert v\rvert^{1/\beta}$, with $u,v\sim N(0,1)$ and
$\sigma=\big(\Gamma(1+\beta)\sin(\pi\beta/2)/(\Gamma(\frac{1+\beta}{2})\,\beta\,2^{(\beta-1)/2})\big)^{1/\beta}$,
$\beta=1.5$, is Mantegna's algorithm for symmetric Lévy-stable increments [mantegna1994levy].

**HawkFlow.** `optimization/hho.py` implements these equations unchanged (greedy acceptance only
in the dive phase, as in the original). It is validated on Sphere and Rastrigin (FR-BE-01) and is
reused, through small hooks, by DHHO and MOHHO so that all three share the same dynamics.
Recent surveys list many HHO variants (chaotic maps, opposition-based learning, hybrids)
[alabool2021hhoreview]; HawkFlow deliberately keeps the canonical update so that the
contribution of the scheduling-specific parts can be measured against "standard HHO".

## 2. Discrete and binary HHO variants

HHO operates in a continuous box. Three families of discretization appear in the literature:

1. **Transfer functions** map each continuous coordinate to a bit probability (S- and V-shaped
   functions [mirjalili2013transfer], first used for binary PSO [kennedy1997binarypso]). Binary
   HHO variants based on this idea target feature selection, e.g. quadratic transfer functions
   [too2019qbhho]. They fit subset-selection problems but not sequencing.
2. **Permutation operators** redefine "position update" as swap/insert sequences. They preserve
   permutations but lose the geometric meaning of the HHO equations.
3. **Random keys** [bean1994randomkeys] keep a continuous vector and decode it: the order of the
   keys (e.g. the smallest-position-value rule in PSO flow-shop scheduling
   [tasgetiren2007pso]) gives a permutation; further keys select discrete options. Biased
   random-key GAs show that a problem-specific decoder carries most of the domain knowledge
   [goncalves2011brkga].

**Selection (ADR-005).** HawkFlow uses random keys + a deterministic serial decoder + discrete
neighbourhood moves. The HHO equations run unchanged on the keys; any key vector decodes to a
valid permutation and a hard-feasible schedule. To exploit scheduling structure, the rapid-dive
step of DHHO also evaluates delay-guided moves (swap, insert, block reverse, platform flip,
buffer change; 70 % focused on the five most-delayed vehicles), and an elite local search runs
every `local_search_every` iterations. The decoder follows the serial schedule-generation scheme
known from resource-constrained project scheduling [kolisch1996serial].

## 3. Railway timetabling and rescheduling

Train timetabling and dispatching have a long OR tradition [cordeau1998survey; lusby2011track].
Caprara, Fischetti and Toth model the train timetabling problem on a time-expanded graph and
solve it by Lagrangian relaxation [caprara2002ttp]. For real-time conflict resolution the
**alternative graph** of Mascis and Pacciarelli [mascis2002blocking] models trains as jobs and
block sections as blocking machines; D'Ariano et al. solve it by branch and bound
[dariano2007bb]. MILP formulations with big-M disjunctions on track order are common
[tornquist2007ntracked], including single-track dispatching under uncertainty
[meng2011singletrack]. Cacchiani et al. review recovery models for real-time rescheduling and
classify them by delay management, rolling-stock and crew recovery, and microscopic versus
macroscopic infrastructure detail [cacchiani2014recovery].

**Positioning.** HawkFlow is macroscopic: links are block sections with headway $h_l$ and
single-track clearance $c_l$, stations have alternative platforms, and routes are fixed. Ordering
on shared resources is the decision, as in the alternative-graph and big-M MILP models; the
optional MILP (`scheduling/milp.py`) is a direct big-M model of this kind and is used to measure
the DHHO optimality gap on tiny instances. Unlike job-shop-based models, the model has release
times, due times (planned times), alternative resources and sequence-dependent separations
(ADR-002).

## 4. Urban bus operations: bunching and holding

Bus bunching comes from the instability of headways under stochastic dwell and running times.
Control strategies include holding at control points [eberlein2001holding] and headway-based
holding rules [daganzo2009bunching]; Ibarra-Rojas et al. review planning and control of bus
systems [ibarra2015bus].

**Positioning.** In HawkFlow, bus operations reuse the same resource model: stop bays and
intersection conflict zones are node resources, road links have a minimum headway (bunching
minimum) and a lane capacity. The optimizer's voluntary origin buffer acts as a planned
holding; the urban KPIs (headway coefficient of variation, bunching events with headway < 30 % of
the mean) follow the usual regularity metrics. Real-time holding control is post-MVP (Phase 17).

## 5. Safety and security in scheduling objectives

In railway practice safety is guaranteed by the signalling system through minimum headways and
clearances; timetabling models therefore treat them as hard constraints. HawkFlow does the same
(ADR-007) and adds a *margin* objective: schedules running exactly at the minimum separation
are penalized more than those with buffer (model.md §3.2). Passenger security risk has no
established scheduling formulation; HawkFlow uses a transparent exposure measure —
passenger-hours at locations and times with higher (synthetic) risk scores (ADR-008). Both are
model-based indicators, not certified safety assessments.

## 6. Multi-objective handling

NSGA-II [deb2002nsga2] introduced fast non-dominated sorting and the **crowding distance**: for
each objective the solutions are sorted, boundary points get infinite distance, interior points
the normalized difference between neighbours, summed over objectives. MOPSO
[coello2004mopso] combines a particle swarm with an **external archive** of non-dominated
solutions and selects leaders from the archive to keep diversity. Multi-objective HHO variants
follow the same archive-and-leader pattern [alabool2021hhoreview].

**Selection (ADR-006).** MOHHO (`optimization/mohho.py`) keeps an external archive (default 50)
of non-dominated (key, objective) pairs. A new point is rejected if it is dominated by or equal to
an archive member; points it dominates are removed; when the archive is full, the member with the
smallest crowding distance is dropped. The rabbit for each hawk is chosen by a binary tournament on
crowding distance (or uniformly at random). Acceptance in the dive phase uses Pareto dominance,
with a seeded coin flip when neither dominates. The reported solution is the archive member closest
to the ideal point in FCFS-normalized space.

## 7. Performance indicators and statistics

The **hypervolume** (the "size of the space covered" by a front with respect to a reference point)
was proposed by Zitzler and Thiele [zitzler1999spea]; it is Pareto-compliant and needs no true
front. HawkFlow computes it exactly for two objectives by a sweep and for three by slicing along the
third objective (adequate for archives of ≤ 500 points); faster algorithms exist for more
objectives [while2006hv]. Objectives are normalized by the FCFS reference values before computing it.

Comparisons follow the recommendations for stochastic optimizers [derrac2011tests]: equal
evaluation budgets, many independent seeded repetitions (30 in `experiments/configs/mvp.yaml`),
and non-parametric tests. The **Wilcoxon signed-rank test** [wilcoxon1945] compares DHHO with each
baseline on $f_1$, paired by seed (SciPy, `zero_method="zsplit"`); win/tie/loss counts are reported
next to the $p$-value. The Friedman test [friedman1937] for more than two algorithms and IGD are
post-MVP (Phase 25).

## 8. Baselines

| Baseline | Source | HawkFlow implementation |
|---|---|---|
| FCFS | dispatching practice | `fcfs_permutation`: order by readiness $\max(r_v, D^0_{v,0})$, first-fit resources, no buffers |
| Standard HHO | [heidari2019hho] | continuous HHO on the same keys and decoder, no discrete moves |
| Simple GA | [goldberg1989ga] | permutation genes with order crossover (OX) [davis1985ox], swap/insert mutation, tournament selection, elitism; uniform crossover on the buffer/platform keys |

All baselines share the decoder, so differences come from the search, not from the schedule
construction. NSGA-II and PSO are post-MVP (ADR-004).

## 9. Simulation

Schedules are replayed in a discrete-event simulation built on SimPy [simpy], a process-based
discrete-event framework for Python. Vehicles keep the planned order on every resource, never
leave early, and wait whenever a separation would be violated; stochastic running/dwell
extensions and incidents propagate delays. This follows the common practice of evaluating
timetable robustness by simulation rather than by the deterministic model.

## 10. Summary of selections

| Component | Selected | Alternatives considered | ADR |
|---|---|---|---|
| Base metaheuristic | canonical HHO | chaotic/OBL variants | — |
| Discretization | random keys + serial decoder + discrete moves | transfer functions, pure permutation operators | ADR-005 |
| Safety handling | hard constraints in decoder + validator | penalty functions | ADR-007 |
| Multi-objective | external archive, crowding truncation, crowding tournament | NSGA-II sorting, grid archive | ADR-006 |
| Indicators | hypervolume (FCFS-normalized) | IGD (needs reference front) | — |
| Statistics | Wilcoxon signed-rank, 30 seeds, equal budgets | Friedman (POST) | — |
| Baselines | FCFS, standard HHO, GA | PSO, NSGA-II (POST) | ADR-004 |
| Exact reference | big-M MILP with PuLP/CBC [pulp] on ≤ 10 vehicles | Lagrangian / column generation | — |
