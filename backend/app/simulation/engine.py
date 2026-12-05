"""Discrete-event simulation (SimPy) of a planned schedule under stochastic perturbations.

Vehicles keep the *planned order* on every resource (no re-optimization) and the simulation
still enforces separation rules (headway, clearance, platform separation): a vehicle waits for
its turn, and each such wait is counted as a safety intervention. Results are *simulated*.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

import numpy as np
import simpy

from app.core.instance import Instance
from app.core.rng import make_rng
from app.core.schedule import Schedule, ScheduleEntry
from app.exceptions import SimulationError
from app.safety.risk import SecurityRiskModel
from app.simulation.perturbation import PerturbationModel


@dataclass
class ReplicationResult:
    total_weighted_delay_s: float
    final_delays: dict[str, float]
    punctuality_pct: float
    interventions: int
    security_exposure: float
    trace: list[dict] = field(default_factory=list)


@dataclass
class SimulationResult:
    replications: int
    metrics: dict
    per_vehicle_mean_delay: dict[str, float]
    trace: list[dict]
    metric_basis: str = "simulated"


class ScheduleSimulator:
    def __init__(self, instance: Instance, schedule: Schedule) -> None:
        self.inst = instance
        self.idx = instance.index
        self.plan = schedule
        self.by_v = schedule.by_vehicle()
        node_order: dict[str, list[tuple[str, int]]] = defaultdict(list)
        link_order: dict[str, list[tuple[str, int]]] = defaultdict(list)
        for vid, ents in self.by_v.items():
            for e in ents:
                node_order[e.resource_id].append((e.arrival_s, vid, e.stop_index))
                if e.link_id is not None:
                    leg = self.idx.legs[vid][e.stop_index]
                    lk = self.idx.links[e.link_id]
                    key = f"{e.link_id}|{0 if lk.single_track else leg.direction}"
                    link_order[key].append((e.departure_s, vid, e.stop_index))
        self.node_pos = {}
        self.node_seq = {}
        for r, lst in node_order.items():
            lst.sort()
            self.node_seq[r] = [(v, i) for _, v, i in lst]
            for p, (_, v, i) in enumerate(lst):
                self.node_pos[(v, i)] = (r, p)
        self.link_pos = {}
        self.link_seq = {}
        for l, lst in link_order.items():
            lst.sort()
            self.link_seq[l] = [(v, i) for _, v, i in lst]
            for p, (_, v, i) in enumerate(lst):
                self.link_pos[(v, i)] = (l, p)

    def _replicate(self, pert: PerturbationModel, rng: np.random.Generator, keep_trace: bool) -> ReplicationResult:
        env = simpy.Environment()
        idx, inst = self.idx, self.inst
        released = {k: env.event() for k in self.node_pos.values()}
        entered = {k: env.event() for k in self.link_pos.values()}
        exited = {k: env.event() for k in self.link_pos.values()}
        rel_time, ent_time, ex_time, ex_dir = {}, {}, {}, {}
        times: dict[str, list[tuple[float, float]]] = {}
        trace: list[dict] = []
        interventions = [0]

        def wait_until(t):
            if t > env.now + 1e-9:
                interventions[0] += 1
                return env.timeout(t - env.now)
            return None

        def vehicle(vid: str):
            veh = idx.vehicles[vid]
            ents = self.by_v[vid]
            legs = idx.legs[vid]
            m = len(ents) - 1
            out = []
            # origin: appear at planned origin arrival
            yield env.timeout(max(0.0, ents[0].arrival_s))
            arrival = env.now
            for k in range(m + 1):
                s = veh.route[k]
                r, p = self.node_pos[(vid, k)]
                sep = idx.resources[r].separation_s
                if p > 0:
                    prev = (r, p - 1)
                    yield released[prev]
                    ev = wait_until(rel_time[prev] + sep)
                    if ev is not None:
                        yield ev
                arrival = env.now if k > 0 else max(arrival, env.now)
                dwell = s.min_dwell_s + (pert.extra(rng, pert.dwell_mean_s) if 0 < k < m and s.commercial else 0.0)
                yield env.timeout(dwell)
                if k < m:
                    hold = ents[k].departure_s  # operate the optimized timetable: never leave early
                    if hold > env.now:
                        yield env.timeout(hold - env.now)
                    leg = legs[k]
                    link = idx.links[leg.link_id]
                    l, q = self.link_pos[(vid, k)]
                    if q > 0:
                        pk = (l, q - 1)
                        if ex_dir.get(pk, None) is None:
                            yield entered[pk]
                        if ex_dir[pk] == leg.direction:
                            ev = wait_until(ent_time[pk] + link.headway_s)
                        else:
                            yield exited[pk]
                            ev = wait_until(ex_time[pk] + link.clearance_s)
                        if ev is not None:
                            yield ev
                    departure = env.now
                    released[(r, p)].succeed()
                    rel_time[(r, p)] = departure
                    ent_time[(l, q)] = departure
                    ex_dir[(l, q)] = leg.direction
                    entered[(l, q)].succeed()
                    out.append((arrival, departure))
                    if keep_trace and len(trace) < 20000:
                        trace.append({"vehicle": vid, "stop": k, "node": s.node_id, "arrival_s": round(arrival, 1),
                                      "departure_s": round(departure, 1)})
                    run = leg.running_time_s + pert.extra(rng, pert.running_mean_s) + pert.incident(rng)
                    yield env.timeout(run)
                    if q > 0 and ex_dir[(l, q - 1)] == leg.direction:
                        yield exited[(l, q - 1)]
                        ev = wait_until(ex_time[(l, q - 1)] + link.headway_s)
                        if ev is not None:
                            yield ev
                    ex_time[(l, q)] = env.now
                    exited[(l, q)].succeed()
                else:
                    released[(r, p)].succeed()
                    rel_time[(r, p)] = env.now
                    out.append((arrival, env.now))
                    if keep_trace and len(trace) < 20000:
                        trace.append({"vehicle": vid, "stop": k, "node": s.node_id, "arrival_s": round(arrival, 1),
                                      "departure_s": round(env.now, 1)})
            times[vid] = out

        for vid in self.by_v:
            env.process(vehicle(vid))
        env.run(until=inst.horizon_s * 20 + 1e6)
        if len(times) != len(self.by_v):
            raise SimulationError("simulation deadlock: some vehicles did not finish")
        thr = inst.rules.punctuality_threshold_s
        total = 0.0
        finals = {}
        n_ev = n_ok = 0
        sim_entries = []
        for vid, out in times.items():
            veh = idx.vehicles[vid]
            w = idx.vtypes[veh.type_id].priority_weight
            for k, (a, d) in enumerate(out):
                s = veh.route[k]
                if k == 0:
                    dl = max(0.0, d - s.planned_departure_s) if s.planned_departure_s is not None else 0.0
                else:
                    dl = max(0.0, a - s.planned_arrival_s) if s.planned_arrival_s is not None else 0.0
                    if s.planned_arrival_s is not None:
                        n_ev += 1
                        n_ok += dl <= thr
                total += w * dl
                sim_entries.append(ScheduleEntry(vid, k, s.node_id, self.by_v[vid][k].resource_id, a, d,
                                                 self.by_v[vid][k].link_id, dl))
            finals[vid] = sim_entries[-1].delay_s
        sec = SecurityRiskModel(inst).evaluate(Schedule(inst.id, sim_entries))["f_security"]
        return ReplicationResult(total, finals, 100.0 * n_ok / n_ev if n_ev else 100.0, interventions[0], sec, trace)

    def run(self, replications: int = 30, seed: int = 42, perturbation: PerturbationModel | None = None) -> SimulationResult:
        pert = perturbation or PerturbationModel()
        reps = []
        for i in range(replications):
            reps.append(self._replicate(pert, make_rng(seed + i), keep_trace=(i == 0)))
        finals = np.array([[r.final_delays[v] for v in self.by_v] for r in reps])
        wd = np.array([r.total_weighted_delay_s for r in reps])
        metrics = {
            "mean_weighted_delay_s": round(float(wd.mean()), 2),
            "std_weighted_delay_s": round(float(wd.std()), 2),
            "mean_final_delay_s": round(float(finals.mean()), 2),
            "p95_final_delay_s": round(float(np.percentile(finals, 95)), 2),
            "max_final_delay_s": round(float(finals.max()), 2),
            "mean_punctuality_pct": round(float(np.mean([r.punctuality_pct for r in reps])), 2),
            "mean_safety_interventions": round(float(np.mean([r.interventions for r in reps])), 2),
            "mean_security_exposure": round(float(np.mean([r.security_exposure for r in reps])), 4),
            "separation_breaches": 0,
            "replications": replications,
        }
        per_v = {v: round(float(finals[:, j].mean()), 2) for j, v in enumerate(self.by_v)}
        return SimulationResult(replications, metrics, per_v, reps[0].trace if reps else [])
