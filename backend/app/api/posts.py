"""Generation and saved-post routes."""
from __future__ import annotations

from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_timezone
from app.core.config import get_settings
from app.core.security import CurrentUser, get_current_user, get_db
from app.database.postgrest import UserDB
from app.schemas.opportunity import PostListOut, PostOut
from app.schemas.posts import (
    FacetsOut,
    GenerateRequest,
    GenerateResponse,
    PostCreate,
    PostUpdate,
    RegenerateRequest,
)
from app.services import generation
from app.services import posts as post_service

router = APIRouter(tags=["posts"])


@router.post("/generate", response_model=GenerateResponse)
async def generate(
    body: GenerateRequest, user: CurrentUser = Depends(get_current_user), db: UserDB = Depends(get_db)
):
    """Generate a Telegram post. The temporary instruction is used once and NOT saved."""
    return await generation.generate_post(
        db, user.id, body, model_name=get_settings().gemini_model, post_id=body.post_id
    )


@router.get("/posts/facets", response_model=FacetsOut)
async def facets(db: UserDB = Depends(get_db)):
    """Distinct values for the filter drop-downs."""
    rows, _ = await db.select(
        "opportunities", [("select", "university,country,scholarship_type"), ("limit", "5000")]
    )

    def distinct(key: str) -> list[str]:
        return sorted({r[key] for r in rows if r.get(key)}, key=str.casefold)

    return FacetsOut(
        universities=distinct("university"),
        countries=distinct("country"),
        scholarship_types=distinct("scholarship_type"),
    )


@router.get("/posts", response_model=PostListOut)
async def list_posts(
    q: str | None = Query(default=None, max_length=100),
    university: str | None = Query(default=None, max_length=200),
    country: str | None = Query(default=None, max_length=100),
    language: Literal["en", "am"] | None = None,
    scholarship_type: str | None = Query(default=None, max_length=100),
    date_preset: Literal["today", "7d", "30d", "month", "custom"] | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sort: Literal["newest", "oldest", "updated", "deadline"] = "newest",
    page: int = Query(default=1, ge=1, le=10_000),
    page_size: int = Query(default=12, ge=1, le=50),
    db: UserDB = Depends(get_db),
    tz: str = Depends(get_timezone),
):
    return await post_service.list_posts(
        db,
        tz,
        page,
        page_size,
        q=q,
        university=university,
        country=country,
        language=language,
        scholarship_type=scholarship_type,
        date_preset=date_preset,
        date_from=date_from,
        date_to=date_to,
        sort=sort,
    )


@router.post("/posts", response_model=PostOut, status_code=201)
async def create_post(
    body: PostCreate,
    user: CurrentUser = Depends(get_current_user),
    db: UserDB = Depends(get_db),
    tz: str = Depends(get_timezone),
):
    return await post_service.create_post(db, user.id, tz, body)


@router.get("/posts/{post_id}", response_model=PostOut)
async def get_post(post_id: UUID, db: UserDB = Depends(get_db), tz: str = Depends(get_timezone)):
    return await post_service.get_post(db, post_id, tz)


@router.put("/posts/{post_id}", response_model=PostOut)
async def update_post(
    post_id: UUID,
    body: PostUpdate,
    user: CurrentUser = Depends(get_current_user),
    db: UserDB = Depends(get_db),
    tz: str = Depends(get_timezone),
):
    return await post_service.update_post(db, user.id, tz, post_id, body)


@router.delete("/posts/{post_id}", status_code=204)
async def delete_post(post_id: UUID, db: UserDB = Depends(get_db)) -> None:
    await post_service.delete_post(db, post_id)


@router.post("/posts/{post_id}/duplicate", response_model=PostOut, status_code=201)
async def duplicate_post(
    post_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: UserDB = Depends(get_db),
    tz: str = Depends(get_timezone),
):
    return await post_service.duplicate_post(db, user.id, tz, post_id)


@router.post("/posts/{post_id}/regenerate", response_model=GenerateResponse)
async def regenerate_post(
    post_id: UUID,
    body: RegenerateRequest,
    user: CurrentUser = Depends(get_current_user),
    db: UserDB = Depends(get_db),
    tz: str = Depends(get_timezone),
):
    """Re-write a saved post with Gemini. The result is returned for review - not saved yet."""
    post = await post_service.get_post(db, post_id, tz)
    if not post.source_text or len(post.source_text.strip()) < 30:
        from app.core.errors import AppError

        raise AppError("This post has no saved source text to regenerate from.", 400)
    request = GenerateRequest(
        source_text=post.source_text,
        temporary_instruction=body.temporary_instruction,
        template_id=body.template_id,
        language=body.language,
        style=body.style,
        metadata=post_service.post_meta(post, tz),
        post_id=post_id,
    )
    return await generation.generate_post(
        db, user.id, request, model_name=get_settings().gemini_model, post_id=post_id
    )
