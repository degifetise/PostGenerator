"""Routes for manual and scheduled scholarship discovery."""
from __future__ import annotations

import secrets
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, status

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import CurrentUser, get_current_user
from app.database.postgrest import ServiceDB
from app.services.discovery import run_discovery_for_all_users, run_discovery_for_user

router = APIRouter(prefix="/discovery", tags=["discovery"])
log = logging.getLogger(__name__)


async def _run_background_task(
    task: Callable[..., Awaitable[Any]],
    *args: Any,
    task_name: str,
) -> None:
    """Log background failures without letting them escape into the ASGI response."""
    try:
        await task(*args)
    except Exception:
        log.exception("Background task '%s' failed.", task_name)


@router.post("/run", status_code=status.HTTP_202_ACCEPTED)
async def run_scheduled_discovery(
    background_tasks: BackgroundTasks,
    cron_secret: str | None = Header(default=None, alias="X-Cron-Secret"),
) -> dict[str, str]:
    settings = get_settings()
    if not settings.cron_secret:
        raise AppError("CRON_SECRET is not configured on the server.", 503)
    if not cron_secret or not secrets.compare_digest(cron_secret, settings.cron_secret):
        raise AppError("Invalid cron secret.", 401)
    if not settings.supabase_admin_configured:
        raise AppError("SUPABASE_SERVICE_ROLE_KEY is not configured on the server.", 503)
    if not settings.gemini_configured:
        raise AppError("GEMINI_API_KEY is not configured on the server.", 503)

    background_tasks.add_task(
        _run_background_task,
        run_discovery_for_all_users,
        task_name="scheduled scholarship discovery",
    )
    return {"status": "scheduled"}


@router.post("/run-manual", status_code=status.HTTP_202_ACCEPTED)
async def run_manual_discovery(
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, str]:
    settings = get_settings()
    if not settings.gemini_configured:
        raise AppError("GEMINI_API_KEY is not configured on the server.", 503)
    if not settings.supabase_admin_configured:
        raise AppError("SUPABASE_SERVICE_ROLE_KEY is not configured on the server.", 503)
    background_tasks.add_task(
        _run_background_task,
        run_discovery_for_user,
        ServiceDB(),
        user.id,
        task_name=f"manual scholarship discovery for user {user.id}",
    )
    return {"status": "scheduled"}
