"""EAGLE AI POST STUDIO - FastAPI application entry point.

Start it (from the backend folder) with:
    python -m uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import health, overview, posts, settings
from app.core.config import get_settings
from app.core.errors import AppError
from app.database.http import close_http_client
from app.routers import discovery

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("eagle")


@asynccontextmanager
async def lifespan(_: FastAPI):
    cfg = get_settings()
    if not cfg.supabase_configured:
        log.warning("SUPABASE_URL / SUPABASE_ANON_KEY are not set in backend/.env")
    if not cfg.gemini_configured:
        log.warning("GEMINI_API_KEY is not set in backend/.env - post generation will not work")
    if not cfg.supabase_admin_configured:
        log.warning("SUPABASE_SERVICE_ROLE_KEY is not set - scheduled scholarship discovery will not work")
    if not cfg.cron_secret:
        log.warning("CRON_SECRET is not set - scheduled scholarship discovery cannot be triggered")
    try:
        yield
    finally:
        try:
            await close_http_client()
        except Exception:
            log.exception("Failed to close the shared HTTP client during shutdown.")


app = FastAPI(title="Eagle AI Post Studio API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=False,  # we use Authorization headers, not cookies
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(AppError)
async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server."})


for router in (health.router, settings.router, posts.router, overview.router):
    app.include_router(router, prefix="/api")
app.include_router(discovery.router, prefix="/api")
