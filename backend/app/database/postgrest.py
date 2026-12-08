"""A small client for Supabase's REST API (PostgREST).

`UserDB` sends the signed-in user's access token so Row Level Security applies.
`ServiceDB` is reserved for scheduled discovery jobs and must always scope work
to an explicit user id; its service-role key bypasses Row Level Security.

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


def _headers_for_key(api_key: str, bearer_token: str | None = None) -> dict[str, str]:
    headers = {"apikey": api_key}
    token = bearer_token
    if token is None and api_key.startswith("eyJ") and api_key.count(".") == 2:
        token = api_key
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _error_from_response(
    resp: httpx.Response,
    *,
    method: str,
    endpoint: str,
    credential_source: str = "unknown",
) -> AppError:
    try:
        body = resp.json()
    except ValueError:
        body = {}
    code = str(body.get("code", "")) if isinstance(body, dict) else ""
    log.error(
        "Supabase PostgREST error status=%s method=%s endpoint=%s credential_source=%s response=%s",
        resp.status_code,
        method,
        endpoint,
        credential_source,
        resp.text,
    )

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
        self._headers = _headers_for_key(settings.supabase_anon_key, bearer_token=token)
        self._credential_source = "SUPABASE_ANON_KEY with user bearer token"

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
            raise _error_from_response(
                resp,
                method=method,
                endpoint=f"/rest/v1/{table}",
                credential_source=self._credential_source,
            )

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


class ServiceDB(UserDB):
    """Privileged DB access for background discovery after the user scope is selected."""

    def __init__(self) -> None:
        settings = get_settings()
        if not settings.supabase_admin_configured:
            raise AppError("SUPABASE_SERVICE_ROLE_KEY is required for scheduled discovery.", 503)
        self._base = f"{settings.supabase_url}/rest/v1"
        self._headers = _headers_for_key(settings.supabase_service_role_key)
        self._credential_source = "SUPABASE_SERVICE_ROLE_KEY"
