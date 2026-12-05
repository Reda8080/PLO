from fastapi import Request

from app.db.session import get_db  # noqa: F401  (re-export)
from app.services.run_manager import RunManager


def get_manager(request: Request) -> RunManager:
    return request.app.state.manager
