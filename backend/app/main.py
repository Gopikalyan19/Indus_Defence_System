"""FastAPI entrypoint.

Run from the project root:
    uvicorn app.main:app --reload --app-dir backend
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import chat, health
from app.core.config import get_settings
from app.services.model_service import ModelError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("dslm")

settings = get_settings()
app = FastAPI(title="Defence Training DSLM API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


@app.exception_handler(ModelError)
async def model_error_handler(_: Request, exc: ModelError) -> JSONResponse:
    log.warning("Model error: %s", exc.code)
    return _error(exc.status_code, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", []) if p != "body")
    msg = f"Invalid value for '{field}': {first.get('msg', 'invalid request')}" if field else "Invalid request."
    return _error(422, "invalid_request", msg)


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error")
    return _error(500, "internal_error", "An unexpected server error occurred.")


app.include_router(health.router, prefix="/api/v1")
app.include_router(chat.router, prefix="/api/v1")
