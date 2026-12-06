"""A small client for Supabase's REST API (PostgREST).

IMPORTANT FOR SECURITY: every request is sent with the signed-in user's own
access token. The database therefore applies Row Level Security as that user,
so even a bug in this backend cannot read another user's rows. No service-role
key is used anywhere.

Filters are passed as (name, value) pairs, for example:
    ("user_id", "eq.123"), ("created_at", "gte.2026-01-01T00:00:00+00:00")
"""
from __future__ import annotations

import logging
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import AppError
from app.database.http import get_http_client

log = logging.getLogger(__name__)
Params = list[tuple[str, str]]


def _error_from_response(resp: httpx.Response) -> AppError:
    try:
        body = resp.json()
    except ValueError:
        body = {}
    code = str(body.get("code", "")) if isinstance(body, dict) else ""
    log.warning("Supabase error %s: %s", resp.status_code, body)

    if resp.status_code == 401 or code == "PGRST301" or code == "PGRST303":
        return AppError("Your session has expired. Please sign in again.", 401)
    if resp.status_code == 409 or code == "23505":
        return AppError("That item already exists.", 409)
    if resp.status_code in (403,) or code == "42501":
        return AppError("You are not allowed to do that.", 403)
    if resp.status_code in (404, 406):
        return AppError("Not found.", 404)
    if code in ("PGRST205", "42P01", "PGRST200", "PGRST204"):
        return AppError(
            "The database is not set up correctly. Did you run all three SQL migration files?", 500
        )
    if 400 <= resp.status_code < 500:
        return AppError("The database rejected that data. Please check the values and try again.", 400)
    return AppError("The database returned an error. Please try again.", 502)


class UserDB:
    """Database access on behalf of ONE signed-in user."""

    def __init__(self, token: str) -> None:
        settings = get_settings()
        self._base = f"{settings.supabase_url}/rest/v1"
        self._headers = {"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"}

    async def _request(
        self,
        method: str,
        table: str,
        *,
        params: Params | None = None,
        body: Any = None,
        returning: bool = False,
        count: bool = False,
    ) -> tuple[Any, int | None]:
        headers = dict(self._headers)
        prefer: list[str] = []
        if returning:
            prefer.append("return=representation")
        if count:
            prefer.append("count=exact")
        if prefer:
            headers["Prefer"] = ",".join(prefer)
        if body is not None:
            headers["Content-Type"] = "application/json"
        try:
            resp = await get_http_client().request(
                method, f"{self._base}/{table}", params=params, json=body, headers=headers
            )
        except httpx.HTTPError as exc:
            log.error("Could not reach Supabase: %s", exc)
            raise AppError("Could not reach the database. Check your internet connection and SUPABASE_URL.", 503) from exc
        if resp.status_code >= 400:
            raise _error_from_response(resp)

        total: int | None = None
        content_range = resp.headers.get("content-range", "")
        if count and "/" in content_range:
            tail = content_range.rsplit("/", 1)[1]
            total = int(tail) if tail.isdigit() else None
        data = resp.json() if resp.content else None
        return data, total

    async def select(self, table: str, params: Params | None = None, *, count: bool = False) -> tuple[list[dict], int | None]:
        data, total = await self._request("GET", table, params=params, count=count)
        return (data or []), total

    async def select_one(self, table: str, params: Params | None = None) -> dict | None:
        rows, _ = await self.select(table, [*(params or []), ("limit", "1")])
        return rows[0] if rows else None

    async def insert(self, table: str, row: dict[str, Any]) -> dict:
        data, _ = await self._request("POST", table, body=row, returning=True)
        if not data:
            raise AppError("The database did not return the saved row.", 502)
        return data[0]

    async def update(self, table: str, params: Params, values: dict[str, Any]) -> list[dict]:
        data, _ = await self._request("PATCH", table, params=params, body=values, returning=True)
        return data or []

    async def delete(self, table: str, params: Params) -> list[dict]:
        data, _ = await self._request("DELETE", table, params=params, returning=True)
        return data or []
