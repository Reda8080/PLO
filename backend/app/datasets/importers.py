"""JSON / CSV-bundle import → DatasetFile → Instance."""

from __future__ import annotations

import io
import json
import zipfile
from pathlib import Path

import pandas as pd

from app.core.instance import Instance, SafetyRules
from app.core.network import Link, Network, Node, Resource
from app.core.vehicle import RouteStop, Vehicle, VehicleType
from app.datasets.schemas_io import DatasetFile
from app.exceptions import DatasetFormatError

MAX_UNCOMPRESSED = 50 * 1024 * 1024
CSV_FILES = ("nodes", "links", "resources", "vehicle_types", "vehicles", "route_stops")


def load_json(source: str | Path | bytes | dict) -> DatasetFile:
    try:
        if isinstance(source, dict):
            data = source
        elif isinstance(source, bytes):
            data = json.loads(source.decode("utf-8"))
        elif isinstance(source, str) and source.lstrip().startswith("{"):
            data = json.loads(source)
        else:
            data = json.loads(Path(source).read_text(encoding="utf-8"))
        return DatasetFile.model_validate(data)
    except DatasetFormatError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise DatasetFormatError(f"invalid dataset JSON: {exc}") from exc


def _records(df: pd.DataFrame) -> list[dict]:
    df = df.astype(object).where(pd.notna(df), None)
    return df.to_dict(orient="records")


def load_csv_bundle(frames: dict[str, pd.DataFrame], meta: dict) -> DatasetFile:
    missing = [f for f in CSV_FILES if f not in frames and f != "resources"]
    if missing:
        raise DatasetFormatError(f"CSV bundle missing files: {', '.join(m + '.csv' for m in missing)}")
    by_vehicle: dict[str, list[dict]] = {}
    for s in _records(frames["route_stops"]):
        if "vehicle" not in s or "seq" not in s:
            raise DatasetFormatError("route_stops.csv needs 'vehicle' and 'seq' columns")
        by_vehicle.setdefault(str(s["vehicle"]), []).append(s)
    vehicles = []
    for v in _records(frames["vehicles"]):
        route = sorted(by_vehicle.get(str(v["code"]), []), key=lambda s: int(s["seq"]))
        for s in route:
            s.pop("vehicle", None)
            s.pop("seq", None)
            if s.get("commercial") is not None:
                s["commercial"] = str(s["commercial"]).lower() in ("1", "true", "yes")
        v["route"] = route
        vehicles.append(v)
    links = _records(frames["links"])
    for l in links:
        if l.get("single_track") is not None:
            l["single_track"] = str(l["single_track"]).lower() in ("1", "true", "yes")
    data = {
        **meta,
        "network": {"nodes": _records(frames["nodes"]), "links": links,
                    "resources": _records(frames["resources"]) if "resources" in frames else []},
        "vehicle_types": _records(frames["vehicle_types"]),
        "vehicles": vehicles,
    }
    return load_json(data)


def load_zip(content: bytes) -> DatasetFile:
    try:
        zf = zipfile.ZipFile(io.BytesIO(content))
    except zipfile.BadZipFile as exc:
        raise DatasetFormatError("not a valid ZIP file") from exc
    total = 0
    frames: dict[str, pd.DataFrame] = {}
    meta: dict = {}
    for info in zf.infolist():
        name = Path(info.filename).name
        if info.is_dir() or ".." in Path(info.filename).parts or info.filename.startswith("/"):
            continue
        total += info.file_size
        if total > MAX_UNCOMPRESSED:
            raise DatasetFormatError("ZIP content too large")
        stem = Path(name).stem
        if name.endswith(".csv") and stem in CSV_FILES:
            frames[stem] = pd.read_csv(io.BytesIO(zf.read(info)))
        elif name == "meta.json":
            meta = json.loads(zf.read(info).decode("utf-8"))
        elif name.endswith(".json") and not frames and len(zf.infolist()) == 1:
            return load_json(zf.read(info))
    if not meta:
        raise DatasetFormatError("CSV bundle requires meta.json with at least name and mode")
    return load_csv_bundle(frames, meta)


def to_instance(ds: DatasetFile, instance_id: str = "dataset") -> tuple[Instance, list[str]]:
    warnings: list[str] = []
    net = ds.network
    node_codes = {n.code for n in net.nodes}
    resources = []
    for r in net.resources:
        if r.node not in node_codes:
            raise DatasetFormatError(f"resource {r.code}: unknown node {r.node}")
        resources.append(Resource(r.code, r.kind, r.node, r.capacity, r.separation_s, r.safety_risk, r.security_risk))
    with_res = {r.node for r in net.resources}
    for n in net.nodes:
        if n.code not in with_res:
            warnings.append(f"node {n.code}: no platform/bay defined, a default resource was created")
    try:
        network = Network(
            ds.mode,
            tuple(Node(n.code, n.name or n.code, n.kind, n.x, n.y, n.security_risk, n.crowd_threshold) for n in net.nodes),
            tuple(Link(l.code, l.from_node, l.to_node, l.length_m, l.single_track, l.capacity, l.headway_s,
                       l.clearance_s, l.safety_risk, l.security_risk) for l in net.links),
            tuple(resources),
        )
        vtypes = tuple(VehicleType(t.code, t.name or t.code, t.speed_mps, t.priority_weight, t.capacity)
                       for t in ds.vehicle_types)
        vehicles = tuple(
            Vehicle(v.code, v.type, tuple(RouteStop(s.node, s.planned_arrival_s, s.planned_departure_s, s.min_dwell_s,
                                                    s.commercial) for s in v.route), v.release_s, v.occupancy)
            for v in ds.vehicles)
        inst = Instance(instance_id, ds.name, ds.mode, network, vtypes, vehicles,
                        SafetyRules(**ds.rules.model_dump()), ds.horizon_s,
                        tuple(tuple(x) for x in ds.time_of_day_factors))  # type: ignore[misc]
    except DatasetFormatError:
        raise
    except (ValueError, KeyError) as exc:
        raise DatasetFormatError(str(exc)) from exc
    from app.core.graph import to_networkx, validate_route
    g = to_networkx(network)
    for v in vehicles:
        for err in validate_route(g, v.route):
            if "no link" in err or "unknown node" in err:
                raise DatasetFormatError(f"vehicle {v.id}: {err}")
            warnings.append(f"vehicle {v.id}: {err}")
    return inst, warnings
