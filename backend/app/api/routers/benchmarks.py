from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_manager
from app.db.models import BenchmarkRow
from app.exceptions import ConflictError, NotFoundError
from app.schemas.results import BenchmarkIn, BenchmarkOut
from app.services.run_manager import RunManager

router = APIRouter(prefix="/benchmarks", tags=["benchmarks"])


def _out(b: BenchmarkRow, request: Request, results: bool = True) -> dict:
    d = {c.name: getattr(b, c.name) for c in BenchmarkRow.__table__.columns}
    if not results:
        d["results"] = None
    if b.status in ("queued", "running"):
        ev = request.app.state.bus.last(b.id)
        if ev and ev.get("progress") is not None:
            d["progress"] = ev["progress"]
    return d


@router.post("", response_model=BenchmarkOut, status_code=202)
def create_benchmark(payload: BenchmarkIn, request: Request, db: Session = Depends(get_db),
                     manager: RunManager = Depends(get_manager)):
    bid = manager.create_benchmark(payload)
    db.expire_all()
    return _out(db.get(BenchmarkRow, bid), request)


@router.get("", response_model=list[BenchmarkOut])
def list_benchmarks(request: Request, db: Session = Depends(get_db)):
    return [_out(b, request, results=False) for b in db.scalars(select(BenchmarkRow).order_by(BenchmarkRow.created_at.desc()))]


@router.get("/{bid}", response_model=BenchmarkOut)
def get_benchmark(bid: str, request: Request, db: Session = Depends(get_db)):
    b = db.get(BenchmarkRow, bid)
    if b is None:
        raise NotFoundError(f"benchmark {bid} not found")
    return _out(b, request)


@router.post("/{bid}/cancel", response_model=BenchmarkOut, status_code=202)
def cancel_benchmark(bid: str, request: Request, db: Session = Depends(get_db), manager: RunManager = Depends(get_manager)):
    b = db.get(BenchmarkRow, bid)
    if b is None:
        raise NotFoundError(f"benchmark {bid} not found")
    if b.status not in ("queued", "running"):
        raise ConflictError(f"benchmark is already {b.status}")
    tok = manager.tokens.get(bid)
    if tok:
        tok.cancel()
    return _out(b, request)
