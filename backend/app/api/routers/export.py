from typing import Literal

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.services import export_service

router = APIRouter(prefix="/export", tags=["export"])


def _file(data: bytes, media: str, name: str) -> Response:
    return Response(data, media_type=media, headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/runs/{run_id}")
def export_run(run_id: str, format: Literal["json", "csv"] = "csv", solution_id: int | None = None,
               db: Session = Depends(get_db)):
    return _file(*export_service.run_bundle(db, run_id, format, solution_id))


@router.get("/benchmarks/{bid}")
def export_benchmark(bid: str, format: Literal["json", "csv"] = "csv", db: Session = Depends(get_db)):
    return _file(*export_service.benchmark_bundle(db, bid, format))
