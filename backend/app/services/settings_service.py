"""Loading the user's saved settings and templates.

`db` is any object with the async methods select / select_one / insert (the real
one is app.database.postgrest.UserDB; tests use a fake).
"""
from __future__ import annotations

from typing import Any
from uuid import UUID

from app.core.errors import AppError


async def get_or_create_settings(db: Any, user_id: str) -> dict[str, Any]:
    """Return the user's settings row, creating it with defaults if needed."""
    row = await db.select_one("user_settings", [("select", "*"), ("user_id", f"eq.{user_id}")])
    if row:
        return row
    try:
        return await db.insert("user_settings", {"user_id": user_id})
    except AppError as exc:
        if exc.status_code != 409:  # created at the same moment by the signup trigger
            raise
    row = await db.select_one("user_settings", [("select", "*"), ("user_id", f"eq.{user_id}")])
    if not row:
        raise AppError("Could not load your settings.", 500)
    return row


async def load_template(db: Any, template_id: UUID | None, user_id: str) -> dict[str, Any] | None:
    """The chosen template, or the user's default template, or None."""
    if template_id is not None:
        row = await db.select_one(
            "templates",
            [("select", "*"), ("id", f"eq.{template_id}"), ("user_id", f"eq.{user_id}")],
        )
        if not row:
            raise AppError("That template no longer exists.", 404)
        return row
    return await db.select_one(
        "templates",
        [("select", "*"), ("user_id", f"eq.{user_id}"), ("is_default", "eq.true")],
    )
