"""Small dependencies shared by several routes."""
from __future__ import annotations

from fastapi import Depends

from app.core.security import CurrentUser, get_current_user, get_db
from app.database.postgrest import UserDB
from app.models.defaults import DEFAULT_TIMEZONE
from app.services.settings_service import get_or_create_settings


async def get_timezone(user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)) -> str:
    """The user's saved time zone (every date calculation uses it)."""
    settings = await get_or_create_settings(db, user.id)
    return settings.get("timezone") or DEFAULT_TIMEZONE
