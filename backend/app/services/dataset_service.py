"""Datasets & networks: persistence of the dataset file format, instance building, sample seeding."""

from __future__ import annotations

import logging
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.instance import Instance
from app.datasets.importers import load_json, to_instance
from app.datasets.schemas_io import DatasetFile, NetworkIO
from app.db.models import DatasetRow, NetworkRow, RunRow
from app.exceptions import ConflictError, DatasetFormatError, NotFoundError

log = logging.getLogger(__name__)


def save_network(db: Session, name: str, mode: str, net: NetworkIO, description: str = "") -> NetworkRow:
    row = NetworkRow(name=name, mode=str(mode), description=description, content=net.model_dump(mode="json"))
    db.add(row)
    db.flush()
    return row


def save_dataset_file(db: Session, ds: DatasetFile, source: str, network_id: int | None = None) -> tuple[DatasetRow, list[str]]:
    """Validate (builds an Instance) and persist. Creates the network unless network_id is given."""
    if network_id is not None:
        net_row = db.get(NetworkRow, network_id)
        if net_row is None:
            raise NotFoundError(f"network {network_id} not found")
        if net_row.mode != str(ds.mode):
            raise DatasetFormatError(f"dataset mode {ds.mode} differs from network mode {net_row.mode}")
        ds = ds.model_copy(update={"network": NetworkIO.model_validate(net_row.content)})
    _, warnings = to_instance(ds, "validation")
    if network_id is None:
        net_row = save_network(db, ds.name, ds.mode, ds.network, ds.description)
    row = DatasetRow(
        network_id=net_row.id, name=ds.name, mode=str(ds.mode), source=source, description=ds.description,
        synthetic=ds.synthetic, horizon_s=ds.horizon_s, rules=ds.rules.model_dump(mode="json"),
        content={"vehicle_types": [t.model_dump(mode="json") for t in ds.vehicle_types],
                 "vehicles": [v.model_dump(mode="json") for v in ds.vehicles],
                 "time_of_day_factors": [list(x) for x in ds.time_of_day_factors]},
        generator_params=ds.generator, n_vehicles=len(ds.vehicles),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, warnings


def dataset_file(db: Session, dataset_id: int) -> DatasetFile:
    row = db.get(DatasetRow, dataset_id)
    if row is None:
        raise NotFoundError(f"dataset {dataset_id} not found")
    return row_to_file(row)


def row_to_file(row: DatasetRow) -> DatasetFile:
    return DatasetFile.model_validate({
        "name": row.name, "mode": row.mode, "description": row.description, "synthetic": row.synthetic,
        "horizon_s": row.horizon_s, "rules": row.rules, "network": row.network.content,
        "vehicle_types": row.content["vehicle_types"], "vehicles": row.content["vehicles"],
        "time_of_day_factors": row.content.get("time_of_day_factors", []), "generator": row.generator_params,
    })


_instance_cache: dict[tuple[int, str], Instance] = {}


def build_instance(db: Session, dataset_id: int) -> Instance:
    row = db.get(DatasetRow, dataset_id)
    if row is None:
        raise NotFoundError(f"dataset {dataset_id} not found")
    key = (dataset_id, row.created_at.isoformat())
    if key not in _instance_cache:
        _instance_cache[key] = to_instance(row_to_file(row), f"dataset-{dataset_id}")[0]
    return _instance_cache[key]


def delete_dataset(db: Session, dataset_id: int) -> None:
    row = db.get(DatasetRow, dataset_id)
    if row is None:
        raise NotFoundError(f"dataset {dataset_id} not found")
    if db.scalar(select(func.count()).select_from(RunRow).where(RunRow.dataset_id == dataset_id)):
        raise ConflictError("dataset has runs; delete them first")
    db.delete(row)
    db.commit()


def seed_samples(db: Session, samples_dir: str) -> int:
    if db.scalar(select(func.count()).select_from(DatasetRow)):
        return 0
    n = 0
    for p in sorted(Path(samples_dir).glob("*.json")):
        try:
            save_dataset_file(db, load_json(p), "sample")
            n += 1
        except Exception as exc:  # noqa: BLE001
            log.warning("could not load sample %s: %s", p.name, exc)
    log.info("seeded %d sample datasets", n)
    return n
