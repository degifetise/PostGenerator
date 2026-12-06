"""Authentication: verify the Supabase access token on every protected route.

How it works: the browser sends "Authorization: Bearer <token>". We ask
Supabase Auth (GET /auth/v1/user) whether that token is valid and who owns it.
This works with every Supabase signing-key setup and means the user id always
comes from a verified token - never from the request body or URL.
"""
from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass

import httpx
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.errors import AppError
from app.database.http import get_http_client
from app.database.postgrest import UserDB

_bearer = HTTPBearer(auto_error=False)
_CACHE_SECONDS = 30
_cache: dict[str, tuple[float, "CurrentUser"]] = {}


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str | None
    token: str


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser:
    if creds is None or not creds.credentials:
        raise AppError("You are not signed in.", 401)
    settings = get_settings()
    if not settings.supabase_configured:
        raise AppError("The server is missing SUPABASE_URL / SUPABASE_ANON_KEY in backend/.env.", 503)

    token = creds.credentials
    key = hashlib.sha256(token.encode()).hexdigest()
    now = time.monotonic()
    hit = _cache.get(key)
    if hit and now - hit[0] < _CACHE_SECONDS:
        return hit[1]

    try:
        resp = await get_http_client().get(
            f"{settings.supabase_url}/auth/v1/user",
            headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"},
        )
    except httpx.HTTPError as exc:
        raise AppError("Could not reach the authentication service.", 503) from exc
    if resp.status_code != 200:
        raise AppError("Your session is invalid or has expired. Please sign in again.", 401)

    data = resp.json()
    user_id = data.get("id")
    if not user_id:
        raise AppError("Your session is invalid. Please sign in again.", 401)
    user = CurrentUser(id=user_id, email=data.get("email"), token=token)
    if len(_cache) > 500:
        _cache.clear()
    _cache[key] = (now, user)
    return user


async def get_db(user: CurrentUser = Depends(get_current_user)) -> UserDB:
    """A database handle that acts as the verified user (Row Level Security applies)."""
    return UserDB(user.token)
