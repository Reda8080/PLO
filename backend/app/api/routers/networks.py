from fastapi import APIRouter, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.datasets.schemas_io import NetworkIO
from app.db.models import DatasetRow, NetworkRow
from app.exceptions import ConflictError, DatasetFormatError, NotFoundError
from app.schemas.common import Page
from app.schemas.network import GraphOut, NetworkIn, NetworkOut, NetworkSummary

router = APIRouter(prefix="/networks", tags=["networks"])


def _summary(row: NetworkRow, n_ds: int) -> dict:
    c = row.content
    return {"id": row.id, "name": row.name, "mode": row.mode, "description": row.description,
            "n_nodes": len(c["nodes"]), "n_links": len(c["links"]), "n_datasets": n_ds, "created_at": row.created_at}


def _get(db: Session, nid: int) -> NetworkRow:
    row = db.get(NetworkRow, nid)
    if row is None:
        raise NotFoundError(f"network {nid} not found")
    return row


def _validate(payload: NetworkIn) -> NetworkIO:
    from app.core.network import Link, Network, Node, Resource
    net = NetworkIO(nodes=payload.nodes, links=payload.links, resources=payload.resources)
    try:
        Network(payload.mode, tuple(Node(n.code, n.name, n.kind) for n in net.nodes),
                tuple(Link(l.code, l.from_node, l.to_node, l.length_m) for l in net.links),
                tuple(Resource(r.code, r.kind, r.node) for r in net.resources))
    except (ValueError, KeyError) as exc:
        raise DatasetFormatError(str(exc)) from exc
    return net


def _n_ds(db: Session, nid: int) -> int:
    return db.scalar(select(func.count()).select_from(DatasetRow).where(DatasetRow.network_id == nid)) or 0


@router.get("", response_model=Page[NetworkSummary])
def list_networks(mode: str | None = None, limit: int = 50, offset: int = 0, db: Session = Depends(get_db)):
    q = select(NetworkRow).order_by(NetworkRow.id.desc())
    if mode:
        q = q.where(NetworkRow.mode == mode)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.limit(limit).offset(offset)).all()
    return {"items": [_summary(r, _n_ds(db, r.id)) for r in rows], "total": total}


@router.post("", response_model=NetworkOut, status_code=201)
def create_network(payload: NetworkIn, db: Session = Depends(get_db)):
    net = _validate(payload)
    row = NetworkRow(name=payload.name, mode=str(payload.mode), description=payload.description,
                     content=net.model_dump(mode="json"))
    db.add(row)
    db.commit()
    db.refresh(row)
    return {**_summary(row, 0), **row.content}


@router.get("/{nid}", response_model=NetworkOut)
def get_network(nid: int, db: Session = Depends(get_db)):
    row = _get(db, nid)
    return {**_summary(row, _n_ds(db, nid)), **row.content}


@router.put("/{nid}", response_model=NetworkOut)
def replace_network(nid: int, payload: NetworkIn, db: Session = Depends(get_db)):
    row = _get(db, nid)
    if _n_ds(db, nid):
        raise ConflictError("network is used by datasets; create a new network instead")
    net = _validate(payload)
    row.name, row.mode, row.description, row.content = payload.name, str(payload.mode), payload.description, net.model_dump(mode="json")
    db.commit()
    return {**_summary(row, 0), **row.content}


@router.delete("/{nid}", status_code=204)
def delete_network(nid: int, db: Session = Depends(get_db)):
    row = _get(db, nid)
    if _n_ds(db, nid):
        raise ConflictError("network is used by datasets")
    db.delete(row)
    db.commit()
    return Response(status_code=204)


@router.get("/{nid}/graph", response_model=GraphOut)
def network_graph(nid: int, db: Session = Depends(get_db)):
    row = _get(db, nid)
    c = row.content
    res: dict[str, list[str]] = {}
    for r in c.get("resources", []):
        res.setdefault(r["node"], []).append(r["code"])
    return {"network_id": nid, "mode": row.mode,
            "nodes": [{"id": n["code"], "label": n.get("name") or n["code"], "kind": n["kind"], "x": n["x"], "y": n["y"],
                       "lat": n.get("lat"), "lon": n.get("lon"),
                       "security_risk": n.get("security_risk", 0.0), "resources": res.get(n["code"], [])} for n in c["nodes"]],
            "edges": [{"id": l["code"], "source": l["from_node"], "target": l["to_node"], "single_track": l["single_track"],
                       "length_m": l["length_m"], "capacity": l["capacity"], "headway_s": l["headway_s"],
                       "safety_risk": l["safety_risk"], "security_risk": l["security_risk"]} for l in c["links"]]}
