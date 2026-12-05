"""FastAPI application factory."""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import __version__
from app.api import ws
from app.api.errors import install_error_handlers
from app.api.routers import (
    algorithms,
    benchmarks,
    compare,
    dashboard,
    datasets,
    export,
    health,
    networks,
    results,
    runs,
    safety,
    simulations,
)
from app.config import Settings, get_settings
from app.db.base import Base
from app.db.session import get_engine, init_engine, session_factory
from app.logging_config import configure_logging
from app.services.progress_bus import ProgressBus
from app.services.run_manager import RunManager, mark_stale_runs

log = logging.getLogger("app")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level, settings.log_json)
    init_engine(settings.database_url)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Base.metadata.create_all(get_engine())
        n = mark_stale_runs()
        if n:
            log.warning("marked %d stale jobs as failed", n)
        if settings.seed_samples:
            from app.services.dataset_service import seed_samples
            with session_factory()() as db:
                seed_samples(db, settings.samples_dir)
        app.state.bus.bind(asyncio.get_running_loop())
        yield
        app.state.manager.shutdown()

    app = FastAPI(title="HawkFlow — Safety-Aware Multi-Objective HHO Scheduling API", version=__version__,
                  lifespan=lifespan, description="Urban & railway transportation scheduling with Harris Hawks Optimization. "
                  "Safety/security indicators are model-based, not certified assessments.")
    app.state.settings = settings
    app.state.bus = ProgressBus(settings.progress_throttle_ms)
    app.state.manager = RunManager(app.state.bus, settings.max_concurrent_runs, settings.max_queued_runs)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=False,
                       allow_methods=["*"], allow_headers=["*"], expose_headers=["Content-Disposition", "X-Request-ID"])

    @app.middleware("http")
    async def request_id(request: Request, call_next):
        rid = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = rid
        t0 = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = rid
        if request.url.path.startswith("/api"):
            log.info("%s %s %s %.1fms", request.method, request.url.path, response.status_code,
                     (time.perf_counter() - t0) * 1000, extra={"request_id": rid})
        return response

    install_error_handlers(app)
    api = APIRouter(prefix="/api/v1")
    for r in (health, networks, datasets, algorithms, runs, results, safety, simulations, benchmarks, compare, export, dashboard):
        api.include_router(r.router)
    app.include_router(api)
    app.include_router(ws.router)

    dist = Path(settings.frontend_dist)
    if settings.serve_frontend and dist.exists():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            f = dist / path
            if path and f.is_file() and dist in f.resolve().parents:
                return FileResponse(f)
            return FileResponse(dist / "index.html")

    return app


app = create_app()
