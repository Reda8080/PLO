from fastapi import APIRouter

from app.exceptions import NotFoundError
from app.optimization import registry
from app.schemas.run import AlgorithmOut

router = APIRouter(prefix="/algorithms", tags=["algorithms"])


@router.get("", response_model=list[AlgorithmOut])
def list_algorithms():
    return [{"name": a.name, "label": a.label, "kind": a.kind, "description": a.description}
            for a in registry.list_algorithms()]


@router.get("/{name}/schema")
def algorithm_schema(name: str) -> dict:
    try:
        return registry.params_schema(name)
    except KeyError as exc:
        raise NotFoundError(f"unknown algorithm {name}") from exc
