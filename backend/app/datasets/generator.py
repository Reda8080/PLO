"""Reproducible synthetic railway and urban scenarios (Phase 5).

The planned timetable is produced by decoding the unperturbed scenario (FCFS), so the plan is
conflict-free; perturbations then delay the release of a share of vehicles, creating the
conflicts the optimizer must resolve. Risk scores are synthetic (`synthetic: true`).
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.core.rng import make_rng
from app.datasets.schemas_io import DatasetFile

Size = Literal["tiny", "small", "medium", "large"]
Perturbation = Literal["none", "low", "medium", "high"]

PERTURBATION = {"none": (0.0, 0, 0), "low": (0.10, 60, 300), "medium": (0.25, 120, 600), "high": (0.40, 300, 1200)}


class GeneratorParams(BaseModel):
    mode: Literal["railway", "urban"]
    size: Size = "small"
    n_vehicles: int | None = Field(None, ge=2, le=500)
    perturbation: Perturbation = "low"
    seed: int = Field(42, ge=0)
    name: str | None = None


def generate(params: GeneratorParams) -> DatasetFile:
    return generate_railway(params) if params.mode == "railway" else generate_urban(params)


def _plan_and_perturb(data: dict, params: GeneratorParams, rng) -> DatasetFile:
    from app.datasets.importers import to_instance
    from app.scheduling.decoder import SerialScheduleDecoder, fcfs_permutation

    ds = DatasetFile.model_validate(data)
    inst, _ = to_instance(ds, "plan")
    sched = SerialScheduleDecoder(inst).decode(fcfs_permutation(inst))
    by_v = sched.by_vehicle()
    for v in data["vehicles"]:
        ents = by_v[v["code"]]
        for k, s in enumerate(v["route"]):
            e = ents[k]
            if k == 0:
                s["planned_departure_s"] = round(e.departure_s)
            elif s["commercial"]:
                s["planned_arrival_s"] = round(e.arrival_s)
                if k < len(v["route"]) - 1:
                    s["planned_departure_s"] = round(e.departure_s)
        v["release_s"] = v["route"][0]["planned_departure_s"]
    share, lo, hi = PERTURBATION[params.perturbation]
    if share > 0:
        n = len(data["vehicles"])
        k = max(1, round(share * n))
        for i in rng.choice(n, k, replace=False):
            data["vehicles"][int(i)]["release_s"] += int(rng.integers(lo, hi + 1))
    data["generator"] = params.model_dump()
    return DatasetFile.model_validate(data)


# ---------------------------------------------------------------- railway
def generate_railway(params: GeneratorParams) -> DatasetFile:
    rng = make_rng(params.seed)
    n_st = {"tiny": 3, "small": 6, "medium": 10, "large": 16}[params.size]
    n_veh = params.n_vehicles or {"tiny": 5, "small": 16, "medium": 36, "large": 80}[params.size]
    branch = params.size in ("medium", "large")
    nodes, links, resources = [], [], []
    x = 0.0
    names = ["Alder", "Birch", "Cedar", "Dover", "Elm", "Fenwick", "Garrow", "Hollin", "Ivel", "Juniper",
             "Kestrel", "Linden", "Marsh", "Norbury", "Oakham", "Pelling"]
    for i in range(n_st):
        code = f"S{i}"
        nodes.append({"code": code, "name": names[i % len(names)], "kind": "station", "x": x, "y": 0.0,
                      "security_risk": round(float(rng.uniform(0.05, 0.35)) if rng.random() > 0.2 else float(rng.uniform(0.5, 0.8)), 2),
                      "crowd_threshold": 2})
        n_pf = 3 if i in (0, n_st - 1) or (branch and i == 4) else (1 if params.size == "tiny" else 2)
        for p in range(n_pf):
            resources.append({"code": f"{code}.P{p + 1}", "kind": "platform", "node": code, "separation_s": 60,
                              "safety_risk": round(float(rng.uniform(0.1, 0.5)), 2), "security_risk": 0.0})
        if i < n_st - 1:
            length = float(rng.integers(12, 25) * 500)
            single = (params.size == "tiny") or (i in (2, 3) if params.size != "small" else i == 2)
            links.append({"code": f"S{i}-S{i + 1}", "from_node": code, "to_node": f"S{i + 1}", "length_m": length,
                          "single_track": single, "capacity": max(2, int(length // 3000)), "headway_s": 180,
                          "clearance_s": 60, "safety_risk": round(float(rng.uniform(0.2, 0.8)), 2),
                          "security_risk": round(float(rng.uniform(0.0, 0.2)), 2)})
            x += length
    if branch:
        bx = nodes[4]["x"]
        for j in range(2):
            code = f"B{j + 1}"
            nodes.append({"code": code, "name": f"Branch {j + 1}", "kind": "station", "x": bx + 6000 * (j + 1),
                          "y": 6000.0 * (j + 1), "security_risk": round(float(rng.uniform(0.1, 0.6)), 2), "crowd_threshold": 2})
            for p in range(2):
                resources.append({"code": f"{code}.P{p + 1}", "kind": "platform", "node": code, "separation_s": 60,
                                  "safety_risk": 0.3, "security_risk": 0.0})
            prev = "S4" if j == 0 else "B1"
            links.append({"code": f"{prev}-{code}", "from_node": prev, "to_node": code, "length_m": 8500.0,
                          "single_track": True, "capacity": 2, "headway_s": 180, "clearance_s": 90,
                          "safety_risk": 0.6, "security_risk": 0.1})
    types = [
        {"code": "IC", "name": "Intercity", "speed_mps": 44.0, "priority_weight": 3.0, "capacity": 600},
        {"code": "RE", "name": "Regional", "speed_mps": 30.0, "priority_weight": 2.0, "capacity": 300},
        {"code": "FR", "name": "Freight", "speed_mps": 22.0, "priority_weight": 1.0, "capacity": 0},
    ]
    main = [f"S{i}" for i in range(n_st)]
    branch_route = [f"S{i}" for i in range(5)] + ["B1", "B2"] if branch else None
    pattern = ["IC", "RE", "FR", "RE"] if params.size != "tiny" else ["IC", "RE"]
    horizon = 4 * 3600 if params.size != "large" else 6 * 3600
    vehicles = []
    spacing = horizon * 0.55 / n_veh
    for k in range(n_veh):
        t = pattern[k % len(pattern)]
        forward = (k // len(pattern)) % 2 == 0 if params.size != "tiny" else k % 2 == 0
        use_branch = branch_route is not None and t == "RE" and k % 3 == 0
        route = list(branch_route if use_branch else main)
        if not forward:
            route.reverse()
        stops = []
        for j, n in enumerate(route):
            terminal = j in (0, len(route) - 1)
            if t == "FR":
                commercial, dwell = terminal, 60.0 if terminal else 0.0
            elif t == "IC":
                commercial = terminal or j % 2 == 0
                dwell = 60.0 if terminal else (90.0 if commercial else 0.0)
            else:
                commercial, dwell = True, 60.0 if terminal else 45.0
            stops.append({"node": n, "min_dwell_s": dwell, "commercial": commercial,
                          "planned_departure_s": None, "planned_arrival_s": None})
        dep = int(600 + k * spacing + rng.integers(0, 120))
        stops[0]["planned_departure_s"] = dep
        occ = {"IC": int(rng.integers(250, 550)), "RE": int(rng.integers(80, 280)), "FR": 0}[t]
        vehicles.append({"code": f"{t}{100 + k}", "type": t, "release_s": dep, "occupancy": occ, "route": stops})
    data = {
        "name": params.name or f"Railway {params.size} ({params.perturbation} perturbation, seed {params.seed})",
        "mode": "railway", "synthetic": True, "horizon_s": horizon,
        "description": "Synthetic railway line with single-track section(s); risk scores are synthetic.",
        "rules": {"punctuality_threshold_s": 180, "max_buffer_s": 300},
        "time_of_day_factors": [[0, 1800, 1.3], [horizon - 3600, horizon * 3, 1.5]],
        "network": {"nodes": nodes, "links": links, "resources": resources},
        "vehicle_types": types, "vehicles": vehicles,
    }
    return _plan_and_perturb(data, params, rng)


# ---------------------------------------------------------------- urban
def generate_urban(params: GeneratorParams) -> DatasetFile:
    rng = make_rng(params.seed)
    k = {"tiny": 2, "small": 3, "medium": 4, "large": 6}[params.size]
    n_veh = params.n_vehicles or {"tiny": 6, "small": 24, "medium": 48, "large": 120}[params.size]
    spacing = 500.0
    nodes, links, resources = [], [], []
    for r in range(k):
        for c in range(k):
            code = f"I{r}{c}"
            nodes.append({"code": code, "name": f"Junction {r}-{c}", "kind": "intersection", "x": c * spacing,
                          "y": r * spacing, "security_risk": 0.0})
            resources.append({"code": f"{code}.CZ", "kind": "conflict_zone", "node": code, "separation_s": 5,
                              "safety_risk": round(float(rng.uniform(0.3, 0.9)), 2), "security_risk": 0.0})

    def add_stop(a: str, b: str, x: float, y: float) -> str:
        code = f"T{a[1:]}{b[1:]}"
        high = rng.random() < 0.25
        nodes.append({"code": code, "name": f"Stop {a[1:]}/{b[1:]}", "kind": "stop", "x": x, "y": y,
                      "security_risk": round(float(rng.uniform(0.5, 0.85) if high else rng.uniform(0.02, 0.3)), 2),
                      "crowd_threshold": 1})
        for bay in range(2 if rng.random() < 0.4 else 1):
            resources.append({"code": f"{code}.B{bay + 1}", "kind": "bay", "node": code, "separation_s": 10,
                              "safety_risk": round(float(rng.uniform(0.1, 0.5)), 2), "security_risk": 0.0})
        for u in (a, b):
            links.append({"code": f"{u}-{code}", "from_node": u, "to_node": code, "length_m": spacing / 2,
                          "single_track": False, "capacity": 2, "headway_s": 30, "clearance_s": 0,
                          "safety_risk": round(float(rng.uniform(0.2, 0.7)), 2),
                          "security_risk": round(float(rng.uniform(0.0, 0.3)), 2)})
        return code

    stop_between: dict[tuple[str, str], str] = {}

    def seg(a: str, b: str, x: float, y: float) -> str:
        key = tuple(sorted((a, b)))
        if key not in stop_between:
            stop_between[key] = add_stop(*key, x, y)  # type: ignore[misc]
        return stop_between[key]

    lines = []
    rows = list(range(0, k, 2)) if k > 2 else [0]
    cols = list(range(1, k, 2)) if k > 2 else [1]
    for r in rows:
        path = []
        for c in range(k):
            path.append(f"I{r}{c}")
            if c < k - 1:
                path.append(seg(f"I{r}{c}", f"I{r}{c + 1}", (c + 0.5) * spacing, r * spacing))
        lines.append((f"H{r}", path))
    for c in cols:
        path = []
        for r in range(k):
            path.append(f"I{r}{c}")
            if r < k - 1:
                path.append(seg(f"I{r}{c}", f"I{r + 1}{c}", c * spacing, (r + 0.5) * spacing))
        lines.append((f"V{c}", path))
    types = [{"code": "BUS", "name": "Bus", "speed_mps": 8.0, "priority_weight": 1.0, "capacity": 90},
             {"code": "BRT", "name": "Rapid bus", "speed_mps": 10.0, "priority_weight": 2.0, "capacity": 140}]
    services = [(name, path, d) for name, path in lines for d in (1, -1)]
    horizon = 2 * 3600
    per = max(1, n_veh // len(services))
    headway = int(min(600, horizon * 0.6 / per))
    vehicles = []
    count = 0
    for j in range(per + 1):
        for s_idx, (name, path, d) in enumerate(services):
            if count >= n_veh:
                break
            route_nodes = path if d == 1 else path[::-1]
            brt = name.startswith("V")
            stops = []
            for q, n in enumerate(route_nodes):
                terminal = q in (0, len(route_nodes) - 1)
                is_stop = n.startswith("T")
                stops.append({"node": n, "commercial": is_stop or terminal,
                              "min_dwell_s": 20.0 if is_stop else (5.0 if not terminal else 10.0),
                              "planned_departure_s": None, "planned_arrival_s": None})
            dep = int(300 + j * headway + s_idx * 17 + rng.integers(0, 30))
            stops[0]["planned_departure_s"] = dep
            vehicles.append({"code": f"{name}{'A' if d == 1 else 'B'}{j + 1:02d}", "type": "BRT" if brt else "BUS",
                             "release_s": dep, "occupancy": int(rng.integers(15, 80)), "route": stops})
            count += 1
    data = {
        "name": params.name or f"Urban {params.size} ({params.perturbation} perturbation, seed {params.seed})",
        "mode": "urban", "synthetic": True, "horizon_s": horizon,
        "description": "Synthetic urban bus grid with signalised intersections; risk scores are synthetic.",
        "rules": {"punctuality_threshold_s": 120, "max_buffer_s": 120, "intergreen_s": 5,
                  "default_platform_separation_s": 10},
        "time_of_day_factors": [[horizon * 0.66, horizon * 3, 1.5]],
        "network": {"nodes": nodes, "links": links, "resources": resources},
        "vehicle_types": types, "vehicles": vehicles,
    }
    return _plan_and_perturb(data, params, rng)
