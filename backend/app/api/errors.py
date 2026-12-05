from __future__ import annotations

import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError as PydanticValidationError

from app.exceptions import HawkflowError

log = logging.getLogger("app.api")


def _rid(request: Request) -> str:
    return getattr(request.state, "request_id", None) or str(uuid.uuid4())


def _envelope(code: str, message: str, status: int, details: list, request: Request) -> JSONResponse:
    rid = _rid(request)
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message,
                                                                "details": details, "request_id": rid}},
                        headers={"X-Request-ID": rid})


def _clean(errors: list) -> list:
    out = []
    for e in errors:
        e = dict(e)
        e.pop("ctx", None)
        e.pop("url", None)
        if "input" in e and not isinstance(e["input"], (str, int, float, bool, type(None))):
            e.pop("input")
        out.append(e)
    return out


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(HawkflowError)
    async def _hf(request: Request, exc: HawkflowError):
        return _envelope(exc.code, exc.message, exc.status, exc.details, request)

    @app.exception_handler(RequestValidationError)
    async def _rv(request: Request, exc: RequestValidationError):
        return _envelope("validation_error", "request validation failed", 422, _clean(exc.errors()), request)

    @app.exception_handler(PydanticValidationError)
    async def _pv(request: Request, exc: PydanticValidationError):
        return _envelope("validation_error", "parameter validation failed", 422, _clean(exc.errors()), request)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        log.exception("unhandled error on %s %s", request.method, request.url.path)
        return _envelope("internal_error", "internal server error", 500, [], request)
