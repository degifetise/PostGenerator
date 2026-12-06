"""User settings, templates and profile."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.errors import AppError
from app.core.security import CurrentUser, get_current_user, get_db
from app.database.postgrest import UserDB
from app.schemas.settings import (
    ProfileOut,
    ProfileUpdate,
    SettingsOut,
    SettingsUpdate,
    TemplateIn,
    TemplateOut,
)
from app.services.settings_service import get_or_create_settings

router = APIRouter(tags=["settings"])


# ---------------- settings ----------------
@router.get("/settings", response_model=SettingsOut)
async def read_settings(user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)):
    return await get_or_create_settings(db, user.id)


@router.put("/settings", response_model=SettingsOut)
async def update_settings(
    body: SettingsUpdate, user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)
):
    await get_or_create_settings(db, user.id)  # make sure the row exists
    values = body.model_dump(exclude_unset=True, exclude_none=True)
    if not values:
        return await get_or_create_settings(db, user.id)
    rows = await db.update("user_settings", [("user_id", f"eq.{user.id}")], values)
    if not rows:
        raise AppError("Settings not found.", 404)
    return rows[0]


# ---------------- templates ----------------
@router.get("/templates", response_model=list[TemplateOut])
async def list_templates(db: UserDB = Depends(get_db)):
    rows, _ = await db.select(
        "templates", [("select", "*"), ("order", "is_default.desc,created_at.desc"), ("limit", "200")]
    )
    return rows


async def _clear_default(db: UserDB, except_id: UUID | None = None) -> None:
    params = [("is_default", "eq.true")]
    if except_id:
        params.append(("id", f"neq.{except_id}"))
    await db.update("templates", params, {"is_default": False})


@router.post("/templates", response_model=TemplateOut, status_code=201)
async def create_template(
    body: TemplateIn, user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)
):
    if body.is_default:
        await _clear_default(db)
    return await db.insert("templates", {"user_id": user.id, **body.model_dump()})


@router.put("/templates/{template_id}", response_model=TemplateOut)
async def update_template(template_id: UUID, body: TemplateIn, db: UserDB = Depends(get_db)):
    if body.is_default:
        await _clear_default(db, except_id=template_id)
    rows = await db.update("templates", [("id", f"eq.{template_id}")], body.model_dump())
    if not rows:
        raise AppError("Template not found.", 404)
    return rows[0]


@router.post("/templates/{template_id}/default", response_model=TemplateOut)
async def set_default_template(template_id: UUID, db: UserDB = Depends(get_db)):
    await _clear_default(db, except_id=template_id)
    rows = await db.update("templates", [("id", f"eq.{template_id}")], {"is_default": True})
    if not rows:
        raise AppError("Template not found.", 404)
    return rows[0]


@router.post("/templates-clear-default", status_code=204)
async def clear_default_template(db: UserDB = Depends(get_db)) -> None:
    await _clear_default(db)


@router.delete("/templates/{template_id}", status_code=204)
async def delete_template(template_id: UUID, db: UserDB = Depends(get_db)) -> None:
    rows = await db.delete("templates", [("id", f"eq.{template_id}")])
    if not rows:
        raise AppError("Template not found.", 404)


# ---------------- profile ----------------
@router.get("/profile", response_model=ProfileOut)
async def read_profile(user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)):
    row = await db.select_one("profiles", [("select", "*"), ("id", f"eq.{user.id}")])
    if not row:
        row = await db.insert("profiles", {"id": user.id, "email": user.email})
    return {**row, "email": row.get("email") or user.email}


@router.put("/profile", response_model=ProfileOut)
async def update_profile(
    body: ProfileUpdate, user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)
):
    name = (body.full_name or "").strip() or None
    rows = await db.update("profiles", [("id", f"eq.{user.id}")], {"full_name": name})
    if not rows:
        rows = [await db.insert("profiles", {"id": user.id, "email": user.email, "full_name": name})]
    return {**rows[0], "email": rows[0].get("email") or user.email}
