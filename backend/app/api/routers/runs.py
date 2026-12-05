import asyncio
import json

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_manager
from app.db.models import RunRow
from app.exceptions import ConflictError
from app.schemas.common import Page
from app.schemas.run import RunCreate, RunOut
from app.services.result_service import get_run
from app.services.run_manager import RunManager

router = APIRouter(prefix="/runs", tags=["runs"])

TERMINAL = ("completed", "cancelled", "failed")


def run_out(run: RunRow, request: Request | None = None) -> dict:
    d = {c: getattr(run, c) for c in ("id", "dataset_id", "algorithm", "params", "objectives", "seed", "infeasible_policy",
                                      "status", "progress", "label", "created_at", "started_at", "finished_at", "runtime_s",
                                      "evals", "iterations", "error", "engine_version", "objective_names",
                                      "reference_objectives", "hypervolume", "summary")}
    d["dataset_name"] = run.dataset.name if run.dataset else None
    d["mode"] = run.dataset.mode if run.dataset else None
    if request is not None and run.status in ("queued", "running"):
        ev = request.app.state.bus.last(run.id)
        d["last_event"] = ev
        if ev and ev.get("progress") is not None:
            d["progress"] = ev["progress"]
    return d


@router.post("", response_model=RunOut, status_code=202)
def create_run(payload: RunCreate, request: Request, db: Session = Depends(get_db),
               manager: RunManager = Depends(get_manager)):
    run_id = manager.create_run(payload)
    db.expire_all()
    return run_out(get_run(db, run_id), request)


@router.get("", response_model=Page[RunOut])
def list_runs(request: Request, dataset_id: int | None = None, algorithm: str | None = None, status: str | None = None,
              mode: str | None = None, limit: int = 50, offset: int = 0, db: Session = Depends(get_db)):
    from app.db.models import DatasetRow
    q = select(RunRow).order_by(RunRow.created_at.desc())
    if dataset_id:
        q = q.where(RunRow.dataset_id == dataset_id)
    if algorithm:
        q = q.where(RunRow.algorithm == algorithm)
    if status:
        q = q.where(RunRow.status == status)
    if mode:
        q = q.join(DatasetRow).where(DatasetRow.mode == mode)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    return {"items": [run_out(r, request) for r in db.scalars(q.limit(limit).offset(offset))], "total": total}


@router.get("/{run_id}", response_model=RunOut)
def read_run(run_id: str, request: Request, db: Session = Depends(get_db)):
    return run_out(get_run(db, run_id), request)


@router.post("/{run_id}/cancel", response_model=RunOut, status_code=202)
def cancel_run(run_id: str, request: Request, db: Session = Depends(get_db), manager: RunManager = Depends(get_manager)):
    manager.cancel(run_id)
    db.expire_all()
    return run_out(get_run(db, run_id), request)


@router.delete("/{run_id}", status_code=204)
def delete_run(run_id: str, db: Session = Depends(get_db)):
    run = get_run(db, run_id)
    if run.status in ("queued", "running"):
        raise ConflictError("cancel the run before deleting it")
    db.delete(run)
    db.commit()
    return Response(status_code=204)


@router.get("/{run_id}/events")
async def run_events(run_id: str, request: Request, db: Session = Depends(get_db)):
    """Server-sent events fallback for progress monitoring."""
    run = get_run(db, run_id)
    bus = request.app.state.bus
    status = run.status
    db.close()

    async def gen():
        if status in TERMINAL:
            yield f"data: {json.dumps({'type': status, 'run_id': run_id})}\n\n"
            return
        q = bus.subscribe(run_id)
        try:
            last = bus.last(run_id)
            if last:
                yield f"data: {json.dumps(last, default=str)}\n\n"
                if last.get("type") in TERMINAL:
                    return
            while True:
                if await request.is_disconnected():
                    break
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=15)
                except TimeoutError:
                    yield ": keep-alive\n\n"
                    continue
                yield f"data: {json.dumps(ev, default=str)}\n\n"
                if ev.get("type") in TERMINAL:
                    break
        finally:
            bus.unsubscribe(run_id, q)

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
