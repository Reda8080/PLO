# HawkFlow — Mathematical Model (as implemented)

> Scope: Dev-Plan §5, Phase 4 (FR-4.1). This document describes the model **as coded** in
> `backend/app` (engine version 0.1.0). Where the code deviates from Dev-Plan §5 the deviation is
> flagged with **Deviation**. All safety/security quantities are *model-based indicators*, not
> certified safety assessments.

Source files referenced below (paths relative to `backend/app/`):

| Topic | File |
|---|---|
| Domain model | `core/network.py`, `core/vehicle.py`, `core/instance.py`, `core/schedule.py` |
| Resource reservations | `scheduling/resources.py` |
| Serial decoder | `scheduling/decoder.py` |
| Objectives $f_1$, scalarization | `scheduling/objectives.py` |
| Risk models $f_2$, $f_3$ | `safety/risk.py` |
| Hard-constraint catalogue | `safety/constraints.py` |
| Independent validator | `safety/validator.py` |
| Repair / reject | `safety/repair.py` |
| Exact MILP | `scheduling/milp.py` |
| Random-key encoding | `optimization/encoding.py` |
| Problem adapter | `scheduling/problem.py` |

---

## 1. Problem statement

Given a transportation network (nodes, links, node-bound resources), a set of vehicles with
**predefined routes** and planned timetables, and mandatory separation rules, find a timetable
(arrival/departure at every route stop, the platform/bay/conflict-zone used at every stop, and
hence the passing order on every shared resource) that never violates a hard constraint and
minimizes time cost $f_1$, safety-risk $f_2$ and security-risk exposure $f_3$.

Railway and urban modes share one model; they differ only in the data (see §9).

---

## 2. Notation

### 2.1 Sets and indices

| Symbol | Code | Meaning |
|---|---|---|
| $N$ | `Network.nodes` | Nodes (stations, junctions, stops, intersections, depots) |
| $L$ | `Network.links` | Links $l=\{u,v\}$, usable in both directions; at most one link per node pair |
| $R$ | `InstanceIndex.resources` | Node-bound occupation resources (platform, bay, conflict zone, through track) |
| $R_n \subseteq R$ | `InstanceIndex.node_resources[n]` | Alternative resources at node $n$, $\lvert R_n\rvert\ge1$ (a `"<node>.auto"` resource is created when none is given) |
| $V$ | `Instance.vehicles` | Vehicles, indexed in input order (`vehicle_order`) |
| $\rho_v=(n_{v,0},\dots,n_{v,m_v})$ | `Vehicle.route` | Route of $v$: $m_v+1\ge 2$ stops |
| $l_{v,i}$, $\sigma_{v,i}$ | `Leg.link_id`, `Leg.direction` | Link of leg $i\to i{+}1$ and its direction ($+1$ if traversed $u\to v$, else $-1$) |

### 2.2 Parameters

| Symbol | Code | Meaning |
|---|---|---|
| $w_v$ | `VehicleType.priority_weight` | Priority weight of $v$'s type |
| $r_v$ | `Vehicle.release_s` | Release time (includes injected initial delay) |
| $A^0_{v,i}, D^0_{v,i}$ | `RouteStop.planned_arrival_s / planned_departure_s` | Planned times (may be undefined) |
| $\chi_{v,i}\in\{0,1\}$ | `RouteStop.commercial` | Commercial stop flag |
| $\delta_{v,i}$ | `RouteStop.min_dwell_s` | Minimum dwell |
| $\tau_{v,i}$ | `Leg.running_time_s` | Running time $=\lceil \text{length}_{l}/\text{speed}_{type(v)}\rceil$ (`running_time`) |
| $h_l$, $c_l$ | `Link.headway_s`, `Link.clearance_s` | Same-direction headway, opposing clearance |
| $\mathrm{st}_l$ | `Link.single_track` | Single-track flag |
| $\mathrm{cap}_l$ | `Link.capacity` | Max simultaneous same-direction vehicles on $l$ |
| $s_r$ | `Resource.separation_s` | Separation between consecutive occupations of $r$ (platform separation or intersection inter-green) |
| $\kappa^S_r,\kappa^S_l$ | `Resource.safety_risk`, `Link.safety_risk` | Safety-risk coefficients $\in[0,1]$ |
| $\kappa^X_n,\kappa^X_r,\kappa^X_l$ | `*.security_risk` | Security-risk scores $\in[0,1]$ |
| $\theta_n$ | `Node.crowd_threshold` | Crowding threshold (number of vehicles present at $n$); no crowding term if undefined |
| $\mathrm{occ}_v$ | `Vehicle.occupancy` | Passenger load estimate |
| $\phi(t)$ | `Instance.tod_factor` | Time-of-day factor: piecewise constant from `time_of_day_factors` $(t_a,t_b,f)$, default 1 |
| $\beta$ | `SafetyRules.headway_buffer_ratio` (0.5) | Buffer ratio in $f_2$ |
| $\gamma$ | `SafetyRules.crowding_weight` (0.01) | Crowding weight in $f_2$ |
| $B^{\max}$ | `SafetyRules.max_buffer_s` (300) | Max voluntary origin buffer |
| $\Theta$ | `SafetyRules.punctuality_threshold_s` (180) | Punctuality threshold (KPI only) |
| $H$ | `Instance.horizon_s` | Scenario horizon (used for big-M) |

### 2.3 Decision variables

| Variable | Domain | Meaning | Code |
|---|---|---|---|
| $a_{v,i}$ | $\mathbb{R}_{\ge0}$ | Arrival at stop $i$ (at the origin: start of the origin occupation, $a_{v,0}=d_{v,0}-\delta_{v,0}$) | `ScheduleEntry.arrival_s` |
| $d_{v,i}$ | $\mathbb{R}_{\ge0}$ | Departure from stop $i$ (at the terminus: $d_{v,m_v}=a_{v,m_v}+\delta_{v,m_v}$) | `ScheduleEntry.departure_s` |
| $y_{v,i,r}$ | $\{0,1\}$ | 1 if stop $i$ of $v$ occupies $r\in R_{n_{v,i}}$ | `ScheduleEntry.resource_id` |
| $x_{v,i,v',i',r}$ | $\{0,1\}$ | 1 if occupation $(v,i)$ precedes $(v',i')$ on $r$ | implicit (decoder order) / MILP binary |
| $o_{v,i,v',i'}$ | $\{0,1\}$ | 1 if traversal $(v,i)$ precedes $(v',i')$ on the shared link | implicit / MILP binary |
| $b_v$ | $[0,B^{\max}]$ | Voluntary safety buffer added to $v$'s origin departure (**not in Dev-Plan §5.2**) | encoded keys, `buffers_s` |

Derived quantities (per `ScheduleEntry.delay_s` and `TimeObjective`):

$$
\Delta_{v,0}=\max\big(0,\,d_{v,0}-D^0_{v,0}\big),\qquad
\Delta_{v,i}=\max\big(0,\,a_{v,i}-A^0_{v,i}\big)\ (i\ge1)
$$

(set to 0 when the planned time is undefined).

**Deviation.** Dev-Plan defines $\Delta_{v,i}$ only from arrivals; the code uses the *departure*
delay at the origin (there is no meaningful planned arrival there).

Waiting is counted only at intermediate stops $0<i<m_v$ and excludes the time a vehicle must stand
to respect its planned commercial departure:

$$
\nu_{v,i}=\begin{cases}\max\big(\delta_{v,i},\,D^0_{v,i}-a_{v,i}\big) & \chi_{v,i}=1,\ D^0_{v,i}\text{ defined}\\ \delta_{v,i} & \text{otherwise}\end{cases}
\qquad
W_{v,i}=\max\big(0,\,d_{v,i}-a_{v,i}-\nu_{v,i}\big)
$$

**Deviation.** Dev-Plan §5.2 defines $W_{v,i}=d_{v,i}-a_{v,i}-\delta_{v,i}$ (no planned-departure
hold, all stops).

Travel time: $T_v = a_{v,m_v}-d_{v,0}$.

---

## 3. Objectives (all minimized)

### 3.1 $f_1$ — time (`scheduling/objectives.py::TimeObjective`)

$$
f_1=\alpha_1\sum_{v\in V}\sum_{i=0}^{m_v} w_v\,\Delta_{v,i}\;+\;\alpha_2\sum_{v\in V}\sum_{i=1}^{m_v-1}W_{v,i}\;+\;\alpha_3\sum_{v\in V}T_v
$$

with `TimeWeights(delay, waiting, travel)` $=(\alpha_1,\alpha_2,\alpha_3)=(1,\,0.2,\,0)$. The
weights are not exposed through the API (always the defaults). Note that the delay of a late
vehicle is counted at **every** stop where a planned time exists, so a delay that propagates along
a route is penalized repeatedly.

### 3.2 $f_2$ — safety risk (`safety/risk.py::SafetyRiskModel`)

Margin term for an observed gap $g$ against a required separation $s>0$:

$$
\mu(g,s)=\max\Big(0,\;1-\frac{g-s}{\beta s}\Big)\qquad(\mu=0\text{ if }s\le 0)
$$

$\mu=1$ when the gap is exactly the legal minimum and falls to $0$ once the gap exceeds the
minimum by $\beta s$ (50 % with the default). Hard constraints guarantee $g\ge s$, so $\mu\in[0,1]$
for decoded schedules.

$$
f_2=\underbrace{\sum_{r\in R}\sum_{k}\kappa^S_r\,\mu\big(a_{(k+1)}-d_{(k)},\,s_r\big)}_{\text{node resources}}
+\underbrace{\sum_{l\in L}\sum_{\sigma\in\{\pm1\}}\sum_{k}\kappa^S_l\,\mu\big(\min(e_{(k+1)}-e_{(k)},\,x_{(k+1)}-x_{(k)}),\,h_l\big)}_{\text{links, per direction}}
+\gamma\,\underbrace{\sum_{n\in N}\int\max\big(0,\,q_n(t)-\theta_n\big)\,dt}_{\text{crowding, vehicle·s}}
$$

where $(k)$ indexes occupations of $r$ (resp. traversals of $l$ in direction $\sigma$, with entry
$e=d_{v,i}$ and exit $x=a_{v,i+1}$) sorted by start time, and $q_n(t)$ is the number of vehicles
present at node $n$ (any of its resources) at time $t$.

**Deviations from Dev-Plan §5.3.** (i) Links use the smaller of the entry and exit gap per direction
and are summed per direction; opposing single-track clearance margins are not in $f_2$.
(ii) Crowding counts *vehicles* at a node (threshold `crowd_threshold`), not passengers.

Reported side indicators: `headway_margin_deficit` (first two terms), `crowding_vehicle_s`,
`near_minimum_separations` (#pairs with $\mu>0$), `min_headway_margin_s`
($\min(g-s)$), `crowding_peak_vehicles`.

### 3.3 $f_3$ — security-risk exposure (`safety/risk.py::SecurityRiskModel`)

$$
f_3=\frac{1}{3600}\sum_{v:\,\mathrm{occ}_v>0}\mathrm{occ}_v\Big[\sum_{i=0}^{m_v}\max\big(\kappa^X_{n_{v,i}},\kappa^X_{r_{v,i}}\big)\,(d_{v,i}-a_{v,i})\,\phi(a_{v,i})
+\sum_{i=0}^{m_v-1}\kappa^X_{l_{v,i}}\,(a_{v,i+1}-d_{v,i})\,\phi(d_{v,i})\Big]
$$

in **risk-weighted passenger-hours**; $r_{v,i}$ is the resource used at stop $i$. The five
nodes with the highest exposure are reported as `security_top_nodes`.

**Deviation.** Dev-Plan §5.3 uses $\kappa^X_{n}$ only and has no $1/3600$ scaling.

### 3.4 Objective vector and scalarization

`ObjectiveConfig` enables a subset of `("time","safety","security")` (time alone by default;
if none is enabled, time is used). `ObjectiveEvaluator.vector` returns $f=(f_k)_{k\in K}$ for the
enabled set $K$, in that fixed order.

The **reference point** $f^{\text{ref}}$ is the objective vector of the FCFS schedule
(`SchedulingProblem.reference`, computed once per problem from `fcfs_permutation`, zero buffers and
first resource at each stop). With $\hat f_k=|f^{\text{ref}}_k|$ (or 1 if $|f^{\text{ref}}_k|\le10^{-9}$),
`scalarize` returns:

| Case | Scalar $F$ |
|---|---|
| $\lvert K\rvert=1$ | $F=f_1$ (raw, un-normalized; the weight is ignored) |
| strategy `weighted` (default) or `pareto` | $F=\sum_{k\in K}\lambda_k\,f_k/\hat f_k$ |
| strategy `epsilon` | $F=f_{k_0}/\hat f_{k_0}+10\sum_{k\in K\setminus k_0,\ \varepsilon_k\ne\text{null}}\max(0,f_k-\varepsilon_k)/\hat f_k$ |

where $k_0$ is the first enabled objective (time when enabled) and $\varepsilon_k$ are in the
objective's raw units. The penalty factor 10 is hard-coded. MOHHO uses Pareto dominance for
acceptance (see `architecture.md`); $F$ is then only used to report a scalar best and for the
knee selection normalization.

---

## 4. Hard constraints HC-1 … HC-10

Codes are defined in `safety/constraints.py`; `safety/validator.py` checks them on the output
schedule only (per-resource sorted sweeps, tolerance $10^{-6}$ s), independently of the decoder.
The MILP column gives the linearization used by `scheduling/milp.py` with $M=4H$.

| ID | Rule | Formulation | Validator check | MILP form |
|---|---|---|---|---|
| HC-1 | No early departure | $d_{v,0}\ge\max(r_v,D^0_{v,0})$; $d_{v,i}\ge D^0_{v,i}$ for commercial $0<i<m_v$ | per stop | linear bounds |
| HC-2 | Running time | $a_{v,i+1}\ge d_{v,i}+\tau_{v,i}$ | per leg | **equality** $a_{v,i+1}=d_{v,i}+\tau_{v,i}$ (decoder semantics: vehicles wait at stops, never on links) |
| HC-3 | Dwell | $d_{v,i}\ge a_{v,i}+\delta_{v,i}$ | per stop | linear; $a_{v,0}=d_{v,0}-\delta_{v,0}$, $d_{v,m}=a_{v,m}+\delta_{v,m}$ |
| HC-4 | Same-direction headway on a link | if $(v,i)$ before $(v',i')$, same $l$ and $\sigma$: $d_{v',i'}\ge d_{v,i}+h_l$ and $a_{v',i'+1}\ge a_{v,i+1}+h_l$ | consecutive pairs sorted by entry | $e_2\ge e_1+h-M(1-o)$, $x_2\ge x_1+h-M(1-o)$, $e_1\ge e_2+h-Mo$, $x_1\ge x_2+h-Mo$ |
| HC-5 | Opposing movements on single track | $\mathrm{st}_l=1$, opposite $\sigma$: $d_{v',i'}\ge a_{v,i+1}+c_l$ or vice versa | all opposing pairs | $e_2\ge x_1+c-M(1-o)$, $e_1\ge x_2+c-Mo$ |
| HC-6 | Platform/bay exclusivity | $y_{v,i,r}=y_{v',i',r}=1$: $a_{v',i'}\ge d_{v,i}+s_r$ or vice versa | consecutive occupations of $r$ (non-conflict-zone) | $a_2\ge d_1+s_r-M(1-x)-M(2-y_1-y_2)$, $a_1\ge d_2+s_r-Mx-M(2-y_1-y_2)$ |
| HC-7 | Assignment | $\sum_{r\in R_{n_{v,i}}}y_{v,i,r}=1$; entry count equals route length | per stop | $\sum_r y=1$ |
| HC-8 | Link capacity | $\lvert\{v \text{ on } l \text{ in direction }\sigma \text{ at } t\}\rvert\le\mathrm{cap}_l\ \forall t$ | event sweep per direction | **not modelled** |
| HC-9 | Intersection conflict-zone separation | as HC-6 for $r$ of kind `conflict_zone`, with $s_r$ = inter-green | as HC-6, reported as HC-9 | same disjunction as HC-6 |
| HC-10 | Ordering consistency (no overtaking inside a link) | same $l,\sigma$: entry order = exit order | exits of consecutive entries | implied by the shared binary $o$ in HC-4 |

Remarks:

* **Deviation (HC-8).** Capacity applies per direction only; opposing traffic on double track is
  treated as running on separate tracks and is unconstrained.
* **Deviation (HC-10).** Dev-Plan defines HC-10 as $x_{v,v',r}+x_{v',v,r}=1$ for every shared
  resource; in the code it is the no-overtaking rule on links. Pairwise order consistency on node
  resources is implicit in HC-6.
* The MILP (`solve_milp`) is limited to $\le 10$ vehicles (Dev-Plan: $\le 8$), uses only $f_1$ with
  $\alpha=(1,0.2,0)$, has no voluntary buffers and no HC-8; waiting at commercial stops uses an
  extra binary $z$ to linearize $\max(a+\delta, D^0)$.

---

## 5. Random-key encoding (`optimization/encoding.py`)

A solution is a vector $z\in[0,1]^D$ with

$$
D=2|V|+\sum_{v\in V}(m_v+1)
$$

| Block | Indices | Decoding |
|---|---|---|
| Priority | $z_{0..|V|-1}$ | permutation $\pi=\operatorname{argsort}(z_{0..|V|-1})$ (stable) |
| Voluntary buffer | $z_{|V|..2|V|-1}$ | $b_v=10\cdot\operatorname{round}\big(B^{\max}\,\mathrm{clip}(2(z-0.5),0,1)^2/10\big)$ — zero for $z\le0.5$ |
| Resource preference | one key per route stop | $p_{v,i}=\min(\lfloor z\cdot|R_{n_{v,i}}|\rfloor,\ |R_{n_{v,i}}|-1)$ |

Keys are clipped to $[0,1]$ before decoding. `signature(z)` = (π, buffers, preferences) is the
cache key of `SchedulingProblem`, so key vectors decoding to the same discrete decision share one
evaluation (the evaluation counter is still incremented).

**Deviation.** Dev-Plan §5.6 has $D=|V|+\sum_v(m_v+1)$; the buffer block was added so the optimizer
can trade delay for safety margin (needed for a non-trivial $f_2$/$f_3$ trade-off).

`permutation_to_keys(π)` encodes a permutation as ranks $(k+0.5)/|V|$ (used for the FCFS seed);
`set_permutation` re-assigns existing key values to a new order (used by discrete moves).

---

## 6. Serial schedule-generation decoder (`scheduling/decoder.py`)

Input: $(\pi, b, p)$. A fresh `ResourceTimetable` holds, per node resource, occupation intervals
and, per link, traversals $(e,x,\sigma)$.

For each vehicle $v$ in order $\pi$ (the next vehicle starts only after $v$ is fully reserved):

1. Origin lower bound $\ell_0=\max(r_v, D^0_{v,0})+b_v$ (HC-1).
2. For leg $i$, candidate departure $t=\max(\ell_i, \text{back-off}_i)$ where
   $\ell_i=a_{v,i}+\delta_{v,i}$, raised to $D^0_{v,i}$ at commercial stops (HC-1, HC-3).
3. `LinkTimetable.earliest_entry(t, τ, σ)` shifts $t$ forward until the traversal $[t,t+\tau]$
   respects headway on entry **and** exit with every same-direction traversal (HC-4, HC-10),
   clearance with every opposing traversal on single track (HC-5) and same-direction capacity
   (HC-8). Each conflict yields the smallest feasible later entry; iteration repeats until no
   conflict remains.
4. At the next stop the vehicle needs a resource free on $[t+\tau,\ t+\tau+\text{stay}]$
   (stay = dwell, extended to the planned departure at commercial stops), including $s_r$ on both
   sides (HC-6/HC-9). The preferred resource $p_{v,i+1}$ is tried first, then the others in
   order (first-fit, HC-7). If none is free, $t$ is moved to the earliest window of any
   alternative minus $\tau$ and step 3 is repeated.
5. At the origin the vehicle must also hold a resource on $[t-\delta_{v,0},t]$.
6. At an intermediate stop the vehicle must be able to **stay** on its current resource from
   $a_{v,i}$ to the new departure $t$. If neither the current nor an alternative resource is
   free for that interval, the decoder **backtracks**: it raises the departure lower bound of
   leg $i-1$ so the vehicle arrives after the blocking occupation (plus separation), and
   re-plans from stop $i-1$.
7. When all legs are placed the vehicle's occupations and traversals are reserved; terminus
   departure $d_{v,m}=a_{v,m}+\delta_{v,m}$.

**Why it is feasible by construction.** Every reservation is checked against all previously
reserved intervals with the same rules the validator applies (HC-2..HC-10), lower bounds enforce
HC-1/HC-3, and later vehicles only *add* reservations that are themselves checked against earlier
ones — earlier reservations are never moved. A vehicle can always be placed: waiting only moves
times later, and after the last reservation every resource is free forever, so a feasible time
always exists. The vehicle reserves its whole route before the next one is processed, so there is
no circular waiting (no deadlock). A safety guard raises `DecodingError` after 200 000 steps.
Decoding is deterministic: the same keys always give the same schedule. Property tests
(`tests/unit/test_scheduling_safety.py::test_decoder_always_feasible`,
`test_decoder_feasible_on_medium_with_branch`) validate random keys with the independent
validator.

Limitations: vehicles never wait on links (HC-2 is an equality in practice); the decoder is
greedy per vehicle, so optimality depends on $\pi$, $b$ and $p$ (the search space of the
metaheuristics); every feasible schedule a semi-active serial decoder can produce is reachable,
but not every feasible timetable is.

`fcfs_permutation` sorts vehicles by $\max(r_v, D^0_{v,0})$ (or by $r_v$ with
`order_by="release"`), ties by input order.

### Repair / reject (`safety/repair.py`)

Schedules that do not come from the decoder (e.g. edited or imported) are validated with
`apply_policy`. On violations, policy `repair` re-decodes with the vehicle order of first
departures and the schedule's resources as preferences (buffers dropped) and re-validates;
policy `reject` (or a failed repair) discards it. `RunManager` applies the policy to every
solution before it is stored; because decoded schedules are already feasible, repair is a
safety net rather than a normal path.

---

## 7. Assumptions and limitations

* Static scheduling with fixed routes; the only allocation decision is the platform/bay/zone at each stop.
* At most one link per node pair; links usable in both directions; deterministic running times $\lceil\text{length}/\text{speed}\rceil$ (no acceleration margin).
* Vehicles do not wait on links; all waiting happens on node resources (which must be free).
* Node resources have capacity 1 (the `capacity` field of `Resource` is stored but not used).
* Double-track links: directions are independent; capacity is per direction.
* Risk scores, occupancy and time-of-day factors are synthetic inputs; $f_2$ and $f_3$ are model-based indicators.
* Planned times are optional; missing planned times give zero delay at that stop.
* The FCFS reference can be zero for an objective (e.g. no delay); normalization then uses 1.

---

## 8. Worked 3-train example

Computed with the code (script in the style of the `mini` fixture of
`backend/tests/unit/test_scheduling_safety.py`).

**Network (railway).** Stations A (`security_risk` 0.4, one platform A.P1), B (0.2, platforms
B.P1, B.P2), C (0.1, one platform C.P1); all platforms $s_r=60$ s, $\kappa^S_r=0.2$.
Link AB: 6 000 m, **single track**, $h=120$, $c=60$, $\kappa^S=0.5$, $\kappa^X=0.1$. Link BC:
6 000 m, double track, $h=120$, capacity 2, $\kappa^S=0.3$, $\kappa^X=0$. $\phi\equiv1$.

**Trains.**

| Train | Type (speed, $w$) | Route | $\tau$ per leg | Planned (s) | $r_v$ | occ |
|---|---|---|---|---|---|---|
| T1 | IC (40 m/s, 3) | A→B→C | 150 | dep A 0; B 150/210; arr C 360 | 0 | 300 |
| T2 | RE (30 m/s, 2) | A→B→C | 200 | dep A 300; B 500/560; arr C 760 | 300 | 120 |
| T3 | RE (30 m/s, 2) | C→B→A | 200 | dep C 100; B 300/360; arr A 560 | 100 | 150 |

All stops commercial, dwell 60 s (0 at origins). T2 and T3 both need single-track AB around
$t\in[300,560]$ in opposite directions: a conflict.

**Encoding.** $D=2\cdot3+3\cdot3=15$. Slots per stop: $[1,2,1]$ for every train.
FCFS order (by planned departure) is $\pi=(T1,T3,T2)$, encoded as priority keys
$(0.167, 0.833, 0.5)$ and zeros elsewhere.

**Decoding $\pi=(T1,T3,T2)$ (FCFS).** T1 and T3 run on time (T3 uses AB 360–560 and A.P1
560–620). T2 cannot enter AB before $560+c=620$, and its origin platform A.P1 is free only at
$620+s=680$: T2 departs 680, arrives B 880, C 1 140 → $\Delta=380$ s at each of its three stops.

**Decoding $\pi=(T1,T2,T3)$.** T2 runs on time (AB 300–500). T3 reaches B at 300 on time but
cannot enter AB until $500+60=560$; it waits at B (on B.P2, since B.P1 is held by T2 from 500)
and arrives at A at 760 ($\Delta=200$).

| Order | $\sum w\Delta$ | $\sum W$ | $f_1=\sum w\Delta+0.2\sum W$ | $f_2$ | $f_3$ | $F$ (weighted, all 3 enabled, $\lambda=1$) |
|---|---|---|---|---|---|---|
| T1,T3,T2 (FCFS) | $2\cdot380\cdot3=2280$ | 0 | **2 280** | 0.2 | 6.350 | 3.000 |
| T1,T2,T3 | $2\cdot200=400$ | $560-300-60=200$ | **440** | 0 | 8.017 | 1.455 |

* $f_2$ (FCFS) $=0.2$: on A.P1, T3 leaves at 620 and T2 arrives at 680, a gap exactly equal to
  $s=60$, so $\mu=1$ and $\kappa^S_{A.P1}\mu=0.2$. The other order has larger gaps ($\min$ margin 180 s).
* $f_3$ (T1,T2,T3): T1 $=\frac{300}{3600}(0.2\cdot60+0.1\cdot60+0.1\cdot150)=2.75$;
  T2 $=\frac{120}{3600}(0.2\cdot60+0.1\cdot60+0.1\cdot200)=1.267$;
  T3 $=\frac{150}{3600}(0.2\cdot260+0.4\cdot60+0.1\cdot200)=4.0$; total 8.017. T3's 200 s
  wait at B raises the security exposure.
* $F$ normalizes by the FCFS vector $(2280,\,0.2,\,6.35)$: $440/2280+0/0.2+8.017/6.35=1.455$.

The two schedules are mutually non-dominated in $(f_1,f_3)$: the time-optimal order exposes
passengers longer at B, which is exactly the trade-off MOHHO reports as a Pareto front.
Permutations $(T2,T1,T3)$ and $(T2,T3,T1)$ decode to the same schedule as $(T1,T2,T3)$.
All six decoded schedules pass the validator.

**Buffer and preference keys.** For
$z=(0.7,0.2,0.9\,|\,0.5,0.9,0.0\,|\,0.3,0.8,0.1,\ 0.2,0.6,0.5,\ 0.4,0.3,0.9)$:
$\pi=\operatorname{argsort}(0.7,0.2,0.9)=(T2,T1,T3)$; buffers $b=(0,190,0)$ s
($0.9\to(0.8)^2\cdot300=192\to190$); preferences T1 $(0,1,0)$, T2 $(0,1,0)$, T3 $(0,0,0)$.
T2 departs at $300+190=490$, which delays both T2 (190 s × 3 stops) and T3 (390 s at A, plus
390 s waiting at B): $f_1=2\cdot570+2\cdot390+0.2\cdot390=1998$. The buffer only pays off when
it increases a near-minimum margin enough to lower $f_2$.

**Exact check.** `solve_milp` on this instance returns objective 440 (optimal), the same as the
best decoder order; the MILP schedule passes the validator.
