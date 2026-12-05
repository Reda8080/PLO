from fastapi import APIRouter, Depends, File, Request, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.config import get_settings
from app.core.graph import to_networkx, validate_route
from app.datasets.generator import GeneratorParams, generate
from app.datasets.importers import load_json, load_zip, to_instance
from app.datasets.schemas_io import DatasetFile, NetworkIO
from app.db.models import DatasetRow, NetworkRow, RunRow
from app.exceptions import DatasetFormatError, NotFoundError, PayloadTooLargeError, ValidationError
from app.schemas.common import Page
from app.schemas.dataset import DatasetIn, DatasetOut, DatasetSummary, GenerateDatasetIn, ValidationOut
from app.services import dataset_service as svc

router = APIRouter(prefix="/datasets", tags=["datasets"])


def _n_runs(db: Session, did: int) -> int:
    return db.scalar(select(func.count()).select_from(RunRow).where(RunRow.dataset_id == did)) or 0


def _summary(db: Session, r: DatasetRow) -> dict:
    return {"id": r.id, "network_id": r.network_id, "name": r.name, "mode": r.mode, "source": r.source,
            "description": r.description, "synthetic": r.synthetic, "horizon_s": r.horizon_s,
            "n_vehicles": r.n_vehicles, "n_runs": _n_runs(db, r.id), "created_at": r.created_at}


def _out(db: Session, r: DatasetRow, include: bool = True, warnings: list[str] | None = None) -> dict:
    d = _summary(db, r) | {"rules": r.rules, "generator_params": r.generator_params, "warnings": warnings or []}
    if include:
        d |= {"vehicle_types": r.content["vehicle_types"], "vehicles": r.content["vehicles"],
              "time_of_day_factors": r.content.get("time_of_day_factors", [])}
    return d


def _settings(request: Request | None):
    st = getattr(getattr(request, "app", None), "state", None)
    return getattr(st, "settings", None) or get_settings()


def _check_size(ds: DatasetFile, request: Request | None = None) -> None:
    mx = _settings(request).max_vehicles
    if len(ds.vehicles) > mx:
        raise ValidationError(f"too many vehicles (max {mx})")


@router.get("", response_model=Page[DatasetSummary])
def list_datasets(mode: str | None = None, network_id: int | None = None, limit: int = 100, offset: int = 0,
                  db: Session = Depends(get_db)):
    q = select(DatasetRow).order_by(DatasetRow.id.desc())
    if mode:
        q = q.where(DatasetRow.mode == mode)
    if network_id:
        q = q.where(DatasetRow.network_id == network_id)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    return {"items": [_summary(db, r) for r in db.scalars(q.limit(limit).offset(offset))], "total": total}


@router.post("", response_model=DatasetOut, status_code=201)
def create_dataset(payload: DatasetIn, db: Session = Depends(get_db)):
    net = db.get(NetworkRow, payload.network_id)
    if net is None:
        raise NotFoundError(f"network {payload.network_id} not found")
    ds = DatasetFile(name=payload.name, mode=net.mode, description=payload.description, horizon_s=payload.horizon_s,
                     rules=payload.rules, time_of_day_factors=payload.time_of_day_factors,
                     network=NetworkIO.model_validate(net.content), vehicle_types=payload.vehicle_types,
                     vehicles=payload.vehicles)
    _check_size(ds)
    row, warnings = svc.save_dataset_file(db, ds, "manual", network_id=net.id)
    return _out(db, row, warnings=warnings)


@router.post("/generate", response_model=DatasetOut, status_code=201)
def generate_dataset(payload: GenerateDatasetIn, db: Session = Depends(get_db)):
    ds = generate(GeneratorParams(**payload.model_dump()))
    _check_size(ds)
    row, warnings = svc.save_dataset_file(db, ds, "generated")
    return _out(db, row, include=False, warnings=warnings)


@router.post("/import", response_model=DatasetOut, status_code=201)
async def import_dataset(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)):
    max_mb = _settings(request).max_upload_mb
    limit = int(max_mb * 1024 * 1024)
    content = await file.read(limit + 1)
    if len(content) > limit:
        raise PayloadTooLargeError(f"upload exceeds {max_mb} MB")
    name = (file.filename or "").lower()
    if name.endswith(".zip"):
        ds = load_zip(content)
    elif name.endswith(".json") or file.content_type == "application/json":
        ds = load_json(content)
    else:
        raise DatasetFormatError("upload a .json dataset or a .zip CSV bundle")
    _check_size(ds, request)
    row, warnings = svc.save_dataset_file(db, ds, "imported")
    return _out(db, row, include=False, warnings=warnings)


@router.get("/{did}", response_model=DatasetOut)
def get_dataset(did: int, include: str | None = "vehicles", db: Session = Depends(get_db)):
    r = db.get(DatasetRow, did)
    if r is None:
        raise NotFoundError(f"dataset {did} not found")
    return _out(db, r, include=include == "vehicles")


@router.get("/{did}/file")
def download_dataset(did: int, db: Session = Depends(get_db)):
    from app.datasets.exporters import dump_json
    ds = svc.dataset_file(db, did)
    return Response(dump_json(ds), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="dataset_{did}.json"'})


@router.delete("/{did}", status_code=204)
def delete_dataset(did: int, db: Session = Depends(get_db)):
    svc.delete_dataset(db, did)
    return Response(status_code=204)


@router.get("/{did}/validate", response_model=ValidationOut)
def validate_dataset(did: int, db: Session = Depends(get_db)):
    ds = svc.dataset_file(db, did)
    errors: list[str] = []
    warnings: list[str] = []
    try:
        inst, warnings = to_instance(ds)
        g = to_networkx(inst.network)
        for v in inst.vehicles:
            errors += [f"{v.id}: {e}" for e in validate_route(g, v.route) if "no link" in e or "unknown" in e]
    except DatasetFormatError as exc:
        errors.append(exc.message)
    return {"valid": not errors, "errors": errors, "warnings": warnings}


_ = load_json  # re-exported for tests
