import numpy as np
import pytest

from app.benchmark.baselines.ga import ox_crossover
from app.optimization import registry
from app.optimization.base import CancelToken, ContinuousProblem
from app.optimization.encoding import RandomKeyEncoding
from app.optimization.operators import levy_flight
from app.optimization.pareto import (
    ParetoArchive,
    crowding_distance,
    dominates,
    hypervolume,
    knee_point,
    non_dominated_mask,
)
from app.optimization.test_functions import FUNCTIONS
from app.scheduling.milp import solve_milp
from app.scheduling.objectives import ObjectiveConfig, ObjectiveTerm
from app.scheduling.problem import SchedulingProblem
from tests.conftest import FAST, gen

MO = ObjectiveConfig(ObjectiveTerm(), ObjectiveTerm(), ObjectiveTerm(), "pareto")


# ------------------------------------------------------------ standard HHO
def test_hho_sphere():
    f, lb, ub = FUNCTIONS["sphere"]
    opt, p = registry.build("hho", {"population": 30, "iterations": 500, "seed_with_fcfs": False})
    r = opt.run(ContinuousProblem(f, 30, lb, ub), p, seed=1)
    assert r.best_scalar < 1e-10


def test_hho_rastrigin():
    f, lb, ub = FUNCTIONS["rastrigin"]
    good = 0
    for seed in range(5):
        opt, p = registry.build("hho", {"population": 30, "iterations": 300, "seed_with_fcfs": False})
        good += opt.run(ContinuousProblem(f, 30, lb, ub), p, seed=seed).best_scalar < 1.0
    assert good >= 4


def test_hho_history_bounds_and_callback():
    f, lb, ub = FUNCTIONS["ackley"]
    events = []
    opt, p = registry.build("hho", {"population": 10, "iterations": 20, "seed_with_fcfs": False})
    r = opt.run(ContinuousProblem(f, 5, lb, ub), p, seed=2, callback=events.append)
    assert len(events) == 20 == len(r.history)
    assert all(lb <= v <= ub for v in r.best_x)
    assert [h.best_scalar for h in r.history] == sorted([h.best_scalar for h in r.history], reverse=True)


def test_levy_shape():
    rng = np.random.default_rng(0)
    assert levy_flight(rng, 7).shape == (7,)


def test_cancel_token_stops_run(railway_small):
    tok = CancelToken()
    calls = []

    def cb(ev):
        calls.append(ev)
        if ev.iteration == 2:
            tok.cancel()

    opt, p = registry.build("dhho", {"population": 8, "iterations": 100})
    r = opt.run(SchedulingProblem(railway_small), p, seed=1, callback=cb, cancel=tok)
    assert r.status == "cancelled" and r.iterations <= 3


def test_max_evals_budget(railway_small):
    for alg in ("hho", "dhho", "ga", "mohho"):
        prob = SchedulingProblem(railway_small, MO if alg == "mohho" else None)
        opt, p = registry.build(alg, {"max_evals": 300, "population": 10})
        r = opt.run(prob, p, seed=1)
        assert r.evals <= 300 + 25, alg  # an iteration may finish its last dive


# ------------------------------------------------------------ encoding & moves
def test_encoding_roundtrip():
    enc = RandomKeyEncoding(5, [[2, 1], [3, 1], [1, 1], [2, 2], [1, 3]], 300)
    perm = [3, 1, 4, 0, 2]
    x = enc.permutation_to_keys(perm)
    assert enc.decode(x).permutation == perm
    y = enc.set_permutation(np.random.default_rng(0).random(enc.dim), perm)
    assert enc.decode(y).permutation == perm
    assert enc.buffer_from_key(np.array([0.0, 0.5, 1.0])).tolist() == [0.0, 0.0, 300.0]


def test_neighbours_valid(railway_small):
    p = SchedulingProblem(railway_small)
    rng = np.random.default_rng(3)
    for z in p.neighbours(p.fcfs_keys, rng, 30, ["swap", "insert", "block_reverse", "platform_flip", "buffer"]):
        assert z.shape == (p.dim,) and z.min() >= 0 and z.max() <= 1
        assert sorted(p.encoding.decode(z).permutation) == list(range(p.encoding.n))


def test_ox_crossover_is_permutation():
    rng = np.random.default_rng(1)
    for _ in range(100):
        a, b = rng.permutation(12).tolist(), rng.permutation(12).tolist()
        assert sorted(ox_crossover(a, b, rng)) == list(range(12))


# ------------------------------------------------------------ DHHO quality
@pytest.mark.parametrize("mode", ["railway", "urban"])
def test_dhho_beats_fcfs(mode):
    wins = 0
    for seed in range(5):
        inst = gen(mode, "small", "medium", seed=10 + seed)
        prob = SchedulingProblem(inst)
        opt, p = registry.build("dhho", FAST)
        r = opt.run(prob, p, seed=seed)
        assert r.best_scalar <= prob.reference[0] + 1e-9  # FCFS is in the initial population
        wins += r.best_scalar < prob.reference[0] - 1e-9
    assert wins >= 3


def test_dhho_matches_milp_on_tiny():
    for seed in (2, 3):
        inst = gen("railway", "tiny", "high", seed=seed, n=6)
        res = solve_milp(inst, 60)
        assert res is not None
        sched, opt_val = res
        from app.safety.validator import ScheduleValidator
        assert ScheduleValidator(inst).validate(sched) == []
        opt, p = registry.build("dhho", {"max_evals": 1500})
        r = opt.run(SchedulingProblem(inst), p, seed=1)
        assert opt_val <= r.best_scalar + 1e-6
        assert r.best_scalar <= opt_val * 1.05 + 1e-6  # <= 5 % optimality gap


# ------------------------------------------------------------ Pareto & MOHHO
def test_dominance_and_mask():
    F = np.array([[1, 2], [2, 1], [2, 2], [0.5, 3]])
    assert dominates(F[0], F[2]) and not dominates(F[0], F[1])
    assert non_dominated_mask(F).tolist() == [True, True, False, True]


def test_crowding_extremes_infinite():
    cd = crowding_distance(np.array([[0, 3], [1, 2], [2, 1], [3, 0]], dtype=float))
    assert np.isinf(cd[0]) and np.isinf(cd[3]) and cd[1] == pytest.approx(cd[2])


def test_archive_never_dominated():
    rng = np.random.default_rng(0)
    arch = ParetoArchive(20)
    for _ in range(500):
        f = rng.random(2)
        arch.add(f, f)
    F = arch.front()
    assert len(F) <= 20 and non_dominated_mask(F).all()


def test_hypervolume_known():
    assert hypervolume(np.array([[0.5, 0.5]]), np.array([1, 1])) == pytest.approx(0.25)
    assert hypervolume(np.array([[0, 0.5], [0.5, 0]]), np.array([1, 1])) == pytest.approx(0.75)
    assert hypervolume(np.array([[0.5, 0.5, 0.5]]), np.array([1, 1, 1])) == pytest.approx(0.125)
    assert knee_point(np.array([[0, 1], [0.4, 0.4], [1, 0]])) == 1


@pytest.mark.parametrize("fixture", ["railway_small", "urban_small"])
def test_mohho_front_non_dominated(fixture, request):
    from app.safety.validator import ScheduleValidator
    inst = request.getfixturevalue(fixture)
    prob = SchedulingProblem(inst, MO)
    opt, p = registry.build("mohho", {**FAST, "max_evals": 1200})
    r = opt.run(prob, p, seed=4)
    F = np.array([f for _, f in r.archive])
    assert len(F) >= 5 and F.shape[1] == 3
    assert non_dominated_mask(F).all()
    assert r.hypervolume and r.hypervolume > 0
    for x, f in r.archive:
        s = prob.decode(x)
        assert ScheduleValidator(inst).validate(s) == []
        assert np.allclose(prob.evaluator.vector(s), f)


# ------------------------------------------------------------ reproducibility (AC-14)
@pytest.mark.parametrize("alg", ["hho", "dhho", "mohho", "ga", "fcfs"])
def test_seed_reproducibility(railway_small, alg):
    def once():
        prob = SchedulingProblem(railway_small, MO if alg == "mohho" else None)
        opt, p = registry.build(alg, {} if alg == "fcfs" else {"population": 10, "iterations": 15})
        r = opt.run(prob, p, seed=7)
        return r.best_f.tolist(), [h.best_scalar for h in r.history], [f.tolist() for _, f in r.archive]
    assert once() == once()


def test_registry_schemas():
    names = {a.name for a in registry.list_algorithms()}
    assert names == {"fcfs", "hho", "dhho", "mohho", "ga"}
    for n in names:
        assert "properties" in registry.params_schema(n)
    with pytest.raises(KeyError):
        registry.get("nope")
