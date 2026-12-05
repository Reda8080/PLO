from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_manager
from app.db.models import SimulationRow
from app.exceptions import NotFoundError
from app.schemas.results import SimulationIn, SimulationOut
from app.services.run_manager import RunManager

router = APIRouter(prefix="/simulations", tags=["simulation"])


@router.post("", response_model=SimulationOut, status_code=202)
def create_simulation(payload: SimulationIn, db: Session = Depends(get_db), manager: RunManager = Depends(get_manager)):
    sid = manager.create_simulation(payload)
    db.expire_all()
    return db.get(SimulationRow, sid)


@router.get("", response_model=list[SimulationOut])
def list_simulations(solution_id: int | None = None, db: Session = Depends(get_db)):
    q = select(SimulationRow).order_by(SimulationRow.created_at.desc())
    if solution_id:
        q = q.where(SimulationRow.solution_id == solution_id)
    return [{**{c.name: getattr(s, c.name) for c in SimulationRow.__table__.columns}, "trace": None}
            for s in db.scalars(q.limit(50))]


@router.get("/{sid}", response_model=SimulationOut)
def get_simulation(sid: str, db: Session = Depends(get_db)):
    s = db.get(SimulationRow, sid)
    if s is None:
        raise NotFoundError(f"simulation {sid} not found")
    return s
