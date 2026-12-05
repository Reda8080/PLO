"""Background execution of optimization runs, simulations and benchmarks (ADR-009)."""

from __future__ import annotations

import logging
import traceback
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import UTC, datetime

import numpy as np
from sqlalchemy import insert, select, update

from app import __version__
from app.core.instance import Instance
from app.core.schedule import Schedule
from app.db.models import (
    BenchmarkRow,
    DatasetRow,
    RunRow,
    ScheduleEntryRow,
    SimulationRow,
    SolutionRow,
)
from app.db.session import session_factory
from app.exceptions import (
    CapacityError,
    ConflictError,
    InfeasibleScheduleError,
    NotFoundError,
    ValidationError,
)
from app.optimization import registry
from app.optimization.base import CancelToken, ProgressEvent
from app.safety.repair import apply_policy
from app.scheduling.metrics import compute_metrics
from app.scheduling.objectives import ObjectiveConfig, ObjectiveTerm
from app.scheduling.problem import SchedulingProblem
from app.services.dataset_service import build_instance
from app.services.progress_bus import ProgressBus

log = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(UTC)


def objective_config(obj: dict, algorithm: str) -> ObjectiveConfig:
    def term(name: str, default_enabled: bool) -> ObjectiveTerm:
        t = obj.get(name) or {}
        return ObjectiveTerm(enabled=t.get("enabled", default_enabled), weight=t.get("weight", 1.0),
                             epsilon=t.get("epsilon"))
    cfg = ObjectiveConfig(time=term("time", True), safety=term("safety", False), security=term("security", False),
                          strategy=obj.get("strategy", "weighted"))
    if algorithm == "mohho":
        if len(cfg.enabled) < 2:
            raise ValidationError("MOHHO needs at least two enabled objectives")
        cfg = ObjectiveConfig(cfg.time, cfg.safety, cfg.security, "pareto")
    elif cfg.strategy == "pareto":
        cfg = ObjectiveConfig(cfg.time, cfg.safety, cfg.security, "weighted")
    return cfg


class RunManager:
    def __init__(self, bus: ProgressBus, max_workers: int = 2, max_queued: int = 10) -> None:
        self.bus = bus
        self.pool = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="hawkflow-run")
        self.tokens: dict[str, CancelToken] = {}
        self.futures: dict[str, Future] = {}
        self.max_queued = max_queued

    def shutdown(self) -> None:
        for t in self.tokens.values():
            t.cancel()
        self.pool.shutdown(wait=False, cancel_futures=True)

    def _active(self) -> int:
        return sum(not f.done() for f in self.futures.values())

    def _submit(self, key: str, fn, *args) -> None:
        if self._active() >= self.max_queued:
            raise CapacityError("too many queued jobs; try again later")
        self.tokens[key] = CancelToken()
        self.futures[key] = self.pool.submit(fn, *args)

    # ------------------------------------------------------------- runs
    def create_run(self, payload) -> str:
        with session_factory()() as db:
            ds = db.get(DatasetRow, payload.dataset_id)
            if ds is None:
                raise NotFoundError(f"dataset {payload.dataset_id} not found")
            info = registry.get(payload.algorithm)
            params = info.params_model(**payload.params)  # raises pydantic ValidationError → 422
            objective_config(payload.objectives.model_dump(), payload.algorithm)
            run_id = str(uuid.uuid4())
            db.add(RunRow(id=run_id, dataset_id=ds.id, algorithm=payload.algorithm, params=params.model_dump(),
                          objectives=payload.objectives.model_dump(), seed=payload.seed,
                          infeasible_policy=payload.infeasible_policy, status="queued", label=payload.label,
                          engine_version=__version__))
            db.commit()
        self._submit(run_id, self._execute_run, run_id)
        return run_id

    def cancel(self, run_id: str) -> None:
        with session_factory()() as db:
            run = db.get(RunRow, run_id)
            if run is None:
                raise NotFoundError(f"run {run_id} not found")
            if run.status not in ("queued", "running"):
                raise ConflictError(f"run is already {run.status}")
            tok = self.tokens.get(run_id)
            if tok:
                tok.cancel()
            if run.status == "queued" and (run_id not in self.futures or self.futures[run_id].cancel()):
                run.status = "cancelled"
                run.finished_at = _now()
                db.commit()
                self.bus.publish(run_id, {"type": "cancelled", "run_id": run_id}, force=True)

    def _execute_run(self, run_id: str) -> None:
        Session = session_factory()
        tok = self.tokens[run_id]
        try:
            with Session() as db:
                run = db.get(RunRow, run_id)
                if run is None or run.status == "cancelled":
                    return
                run.status, run.started_at = "running", _now()
                db.commit()
                inst = build_instance(db, run.dataset_id)
                algorithm, params, seed, policy = run.algorithm, dict(run.params), run.seed, run.infeasible_policy
                cfg = objective_config(run.objectives, algorithm)
            self.bus.publish(run_id, {"type": "status", "run_id": run_id, "message": "running"}, force=True)
            problem = SchedulingProblem(inst, cfg)
            opt, p = registry.build(algorithm, params)

            def cb(ev: ProgressEvent) -> None:
                prog = ev.iteration / max(ev.max_iterations, 1)
                if p.__dict__.get("max_evals"):
                    prog = max(prog, ev.evals / p.max_evals)
                if getattr(p, "time_limit_s", None):
                    prog = max(prog, ev.elapsed_s / p.time_limit_s)
                prog = min(prog, 0.99)
                self.bus.publish(run_id, {"type": "progress", "run_id": run_id, "iteration": ev.iteration,
                                          "max_iterations": ev.max_iterations, "evals": ev.evals, "best": ev.best,
                                          "archive_size": ev.archive_size, "hypervolume": ev.hypervolume,
                                          "elapsed_s": round(ev.elapsed_s, 3), "eta_s": ev.eta_s, "progress": prog})

            res = opt.run(problem, p, seed=seed, callback=cb, cancel=tok)
            self._persist(run_id, inst, problem, res, policy)
        except Exception as exc:  # noqa: BLE001
            log.exception("run %s failed", run_id)
            with Session() as db:
                db.execute(update(RunRow).where(RunRow.id == run_id).values(
                    status="failed", error=f"{type(exc).__name__}: {exc}", finished_at=_now()))
                db.commit()
            self.bus.publish(run_id, {"type": "failed", "run_id": run_id, "message": str(exc),
                                      "trace": traceback.format_exc(limit=3)}, force=True)
        finally:
            self.tokens.pop(run_id, None)

    def _persist(self, run_id: str, inst: Instance, problem: SchedulingProblem, res, policy: str) -> None:
        names = problem.objective_names
        is_mo = res.algorithm == "mohho"
        knee = res.extra.get("knee_index", 0)
        members = res.archive if is_mo else [(res.best_x, res.best_f)]
        ref_all = problem.evaluator.all_objectives(problem.decode(problem.fcfs_keys))
        Session = session_factory()
        with Session() as db:
            run = db.get(RunRow, run_id)
            assert run is not None
            stored = 0
            order = [knee] + [i for i in range(len(members)) if i != knee] if is_mo else [0]
            best_metrics = None
            for rank, i in enumerate(order):
                x, _f = members[i]
                sched = problem.decode(x)
                sched, viol, repaired = apply_policy(sched, inst, policy)
                if sched is None:
                    log.warning("run %s: solution %d rejected (%d violations)", run_id, i, len(viol))
                    continue
                allf = problem.evaluator.all_objectives(sched)
                metrics = compute_metrics(sched, inst)
                sol = SolutionRow(run_id=run_id, rank=stored, is_pareto=is_mo, f_time=allf["time"],
                                  f_safety=allf["safety"], f_security=allf["security"], feasible=True,
                                  repaired=repaired, keys=np.asarray(x).round(6).tolist(), metrics=metrics)
                db.add(sol)
                db.flush()
                self._insert_entries(db, sol.id, sched, inst)
                if stored == 0:
                    best_metrics = {k: v for k, v in metrics.items() if k != "final_delay_by_vehicle"}
                    best_metrics.update({"f_time": allf["time"], "f_safety": allf["safety"], "f_security": allf["security"]})
                stored += 1
            if stored == 0:
                raise InfeasibleScheduleError("no feasible solution could be produced (reject policy)")
            run.status = "cancelled" if res.status == "cancelled" else "completed"
            run.progress = 1.0 if run.status == "completed" else run.progress
            run.finished_at = _now()
            run.runtime_s = res.runtime_s
            run.evals = res.evals
            run.iterations = res.iterations
            run.objective_names = names
            run.reference_objectives = ref_all
            run.hypervolume = res.hypervolume
            run.convergence = [{"iteration": h.iteration, "evals": h.evals, "best": h.best_f,
                                "best_scalar": h.best_scalar, "mean_scalar": h.mean_scalar,
                                "archive_size": h.archive_size, "hypervolume": h.hypervolume,
                                "elapsed_s": round(h.elapsed_s, 4)} for h in res.history]
            run.summary = best_metrics
            db.commit()
        self.bus.publish(run_id, {"type": run.status, "run_id": run_id, "best": {n: float(v) for n, v in zip(names, res.best_f)},
                                  "iteration": res.iterations, "evals": res.evals, "progress": 1.0}, force=True)

    @staticmethod
    def _insert_entries(db, solution_id: int, sched: Schedule, inst: Instance) -> None:
        idx = inst.index
        rows = [{"solution_id": solution_id, "vehicle": e.vehicle_id, "vehicle_type": idx.vehicles[e.vehicle_id].type_id,
                 "stop_seq": e.stop_index, "node": e.node_id, "resource": e.resource_id, "link": e.link_id,
                 "arrival_s": e.arrival_s, "departure_s": e.departure_s, "delay_s": e.delay_s} for e in sched.entries]
        if rows:
            db.execute(insert(ScheduleEntryRow), rows)

    # ------------------------------------------------------------- simulations
    def create_simulation(self, payload) -> str:
        with session_factory()() as db:
            if db.get(SolutionRow, payload.solution_id) is None:
                raise NotFoundError(f"solution {payload.solution_id} not found")
            sim_id = str(uuid.uuid4())
            params = payload.model_dump(exclude={"solution_id", "replications", "seed"})
            db.add(SimulationRow(id=sim_id, solution_id=payload.solution_id, params=params, seed=payload.seed,
                                 replications=payload.replications, status="queued"))
            db.commit()
        self._submit(sim_id, self._execute_simulation, sim_id)
        return sim_id

    def _execute_simulation(self, sim_id: str) -> None:
        from app.services.result_service import load_schedule
        from app.simulation.engine import ScheduleSimulator
        from app.simulation.perturbation import PerturbationModel

        Session = session_factory()
        try:
            with Session() as db:
                sim = db.get(SimulationRow, sim_id)
                sim.status = "running"
                db.commit()
                sol = db.get(SolutionRow, sim.solution_id)
                run = db.get(RunRow, sol.run_id)
                inst = build_instance(db, run.dataset_id)
                sched = load_schedule(db, sol.id, inst)
                params, reps, seed = sim.params, sim.replications, sim.seed
            out = ScheduleSimulator(inst, sched).run(reps, seed, PerturbationModel(**params))
            with Session() as db:
                sim = db.get(SimulationRow, sim_id)
                sim.status, sim.metrics, sim.per_vehicle, sim.trace = "completed", out.metrics, out.per_vehicle_mean_delay, out.trace
                db.commit()
        except Exception as exc:  # noqa: BLE001
            log.exception("simulation %s failed", sim_id)
            with Session() as db:
                db.execute(update(SimulationRow).where(SimulationRow.id == sim_id).values(status="failed", error=str(exc)))
                db.commit()
        finally:
            self.tokens.pop(sim_id, None)

    # ------------------------------------------------------------- benchmarks
    def create_benchmark(self, payload) -> str:
        with session_factory()() as db:
            for d in payload.dataset_ids:
                if db.get(DatasetRow, d) is None:
                    raise NotFoundError(f"dataset {d} not found")
            bid = str(uuid.uuid4())
            db.add(BenchmarkRow(id=bid, name=payload.name, dataset_ids=payload.dataset_ids, algorithms=payload.algorithms,
                                repetitions=payload.repetitions, max_evals=payload.max_evals, base_seed=payload.base_seed))
            db.commit()
        self._submit(bid, self._execute_benchmark, bid)
        return bid

    def _execute_benchmark(self, bid: str) -> None:
        from app.benchmark.runner import BenchmarkConfig, run_benchmark
        from app.benchmark.stats import summarize, wilcoxon_table

        Session = session_factory()
        try:
            with Session() as db:
                b = db.get(BenchmarkRow, bid)
                b.status = "running"
                db.commit()
                insts = [build_instance(db, d) for d in b.dataset_ids]
                cfg = BenchmarkConfig(algorithms=list(b.algorithms), repetitions=b.repetitions, max_evals=b.max_evals,
                                      base_seed=b.base_seed)

            def prog(done, total, row):
                with Session() as db2:
                    db2.execute(update(BenchmarkRow).where(BenchmarkRow.id == bid).values(progress=done / total))
                    db2.commit()
                self.bus.publish(bid, {"type": "progress", "run_id": bid, "progress": done / total,
                                       "message": f"{row['dataset']} {row['algorithm']} seed {row['seed']}"})

            rows = run_benchmark(insts, cfg, progress=prog, cancel=self.tokens.get(bid))
            clean = [{k: v for k, v in r.items() if k != "convergence"} for r in rows]
            summ = summarize(rows).replace({np.nan: None}).to_dict(orient="records") if rows else []
            st = wilcoxon_table(rows) if "dhho" in cfg.algorithms else None
            stats = st.replace({np.nan: None}).to_dict(orient="records") if st is not None and not st.empty else []
            with Session() as db:
                b = db.get(BenchmarkRow, bid)
                b.status = "cancelled" if self.tokens.get(bid) and self.tokens[bid].cancelled else "completed"
                b.results, b.summary, b.stats, b.progress, b.finished_at = clean, summ, stats, 1.0, _now()
                db.commit()
            self.bus.publish(bid, {"type": "completed", "run_id": bid}, force=True)
        except Exception as exc:  # noqa: BLE001
            log.exception("benchmark %s failed", bid)
            with Session() as db:
                db.execute(update(BenchmarkRow).where(BenchmarkRow.id == bid).values(status="failed", error=str(exc)))
                db.commit()
        finally:
            self.tokens.pop(bid, None)


def mark_stale_runs() -> int:
    with session_factory()() as db:
        n = 0
        for model in (RunRow, SimulationRow, BenchmarkRow):
            rows = db.scalars(select(model).where(model.status.in_(("queued", "running")))).all()
            for r in rows:
                r.status, r.error = "failed", "server restarted"
                n += 1
        db.commit()
        return n
