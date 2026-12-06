"""Saved-post logic: list/search/filter, create, update, duplicate, delete."""
from __future__ import annotations

import re
from datetime import date
from typing import Any
from uuid import UUID

from app.core.errors import AppError
from app.schemas.opportunity import OpportunityMeta, PostListOut, PostOut
from app.schemas.posts import PostCreate, PostUpdate
from app.services.opportunities import meta_to_row, row_to_post
from app.services.timeutils import date_range_utc

# Everything except source_text (lists stay light). Detail view asks for "*".
LIST_COLUMNS = (
    "id,title,content,language,style,template_id,ai_model,created_at,updated_at,opportunity_id,"
    "university,organization,country,scholarship_name,program_name,scholarship_type,duration,"
    "application_link,deadline_date,deadline_at,deadline_has_time"
)

SORTS = {
    "newest": "created_at.desc",
    "oldest": "created_at.asc",
    "updated": "updated_at.desc",
    "deadline": "deadline_date.asc.nullslast,created_at.desc",
}

SEARCH_FIELDS = (
    "title",
    "content",
    "university",
    "organization",
    "country",
    "scholarship_name",
    "program_name",
)


def safe_search_term(term: str) -> str:
    """Remove characters that have a special meaning in PostgREST filters."""
    cleaned = re.sub(r"[,()\"'\\*%:]", " ", term)
    return re.sub(r"\s+", " ", cleaned).strip()


def build_list_params(
    *,
    q: str | None,
    university: str | None,
    country: str | None,
    language: str | None,
    scholarship_type: str | None,
    date_preset: str | None,
    date_from: date | None,
    date_to: date | None,
    sort: str,
    page: int,
    page_size: int,
    tz_name: str,
) -> list[tuple[str, str]]:
    """Turn the Saved Posts filters into PostgREST query parameters.

    ALL filters are combined with AND, so they work together.
    """
    params: list[tuple[str, str]] = [("select", LIST_COLUMNS)]
    term = safe_search_term(q) if q else ""
    if term:
        ors = ",".join(f"{field}.ilike.*{term}*" for field in SEARCH_FIELDS)
        params.append(("or", f"({ors})"))
    if university:
        params.append(("university", f"eq.{university}"))
    if country:
        params.append(("country", f"eq.{country}"))
    if language:
        params.append(("language", f"eq.{language}"))
    if scholarship_type:
        params.append(("scholarship_type", f"eq.{scholarship_type}"))

    start, end = date_range_utc(date_preset, tz_name, date_from, date_to)
    if start:
        params.append(("created_at", f"gte.{start.isoformat()}"))
    if end:
        params.append(("created_at", f"lt.{end.isoformat()}"))

    params.append(("order", SORTS.get(sort, SORTS["newest"])))
    params.append(("limit", str(page_size)))
    params.append(("offset", str((page - 1) * page_size)))
    return params


async def list_posts(db: Any, tz_name: str, page: int, page_size: int, **filters: Any) -> PostListOut:
    params = build_list_params(page=page, page_size=page_size, tz_name=tz_name, **filters)
    rows, total = await db.select("post_search", params, count=True)
    items = [row_to_post(r, tz_name) for r in rows]
    return PostListOut(items=items, total=total if total is not None else len(items), page=page, page_size=page_size)


async def get_post(db: Any, post_id: UUID, tz_name: str) -> PostOut:
    row = await db.select_one("post_search", [("select", "*"), ("id", f"eq.{post_id}")])
    if not row:
        raise AppError("Post not found.", 404)
    return row_to_post(row, tz_name)


async def create_post(db: Any, user_id: str, tz_name: str, body: PostCreate) -> PostOut:
    opportunity_id = None
    if body.metadata.has_any_value():
        opp = await db.insert("opportunities", {"user_id": user_id, **meta_to_row(body.metadata, tz_name)})
        opportunity_id = opp["id"]
    try:
        post = await db.insert(
            "posts",
            {
                "user_id": user_id,
                "opportunity_id": opportunity_id,
                "template_id": str(body.template_id) if body.template_id else None,
                "title": body.title,
                "content": body.content,
                "source_text": body.source_text,
                "language": body.language,
                "style": body.style,
                "ai_model": body.ai_model,
            },
        )
    except AppError:
        if opportunity_id:  # do not leave an orphan opportunity behind
            await db.delete("opportunities", [("id", f"eq.{opportunity_id}")])
        raise
    if body.history_id:
        await db.update("generation_history", [("id", f"eq.{body.history_id}")], {"post_id": post["id"]})
    return await get_post(db, UUID(post["id"]), tz_name)


async def update_post(db: Any, user_id: str, tz_name: str, post_id: UUID, body: PostUpdate) -> PostOut:
    current = await get_post(db, post_id, tz_name)

    if body.metadata is not None:
        if current.opportunity_id:
            await db.update(
                "opportunities", [("id", f"eq.{current.opportunity_id}")], meta_to_row(body.metadata, tz_name)
            )
        elif body.metadata.has_any_value():
            opp = await db.insert("opportunities", {"user_id": user_id, **meta_to_row(body.metadata, tz_name)})
            await db.update("posts", [("id", f"eq.{post_id}")], {"opportunity_id": opp["id"]})

    values = body.model_dump(exclude={"metadata"}, exclude_none=True)
    if values:
        await db.update("posts", [("id", f"eq.{post_id}")], values)
    return await get_post(db, post_id, tz_name)


async def delete_post(db: Any, post_id: UUID) -> None:
    row = await db.select_one("posts", [("select", "id,opportunity_id"), ("id", f"eq.{post_id}")])
    if not row:
        raise AppError("Post not found.", 404)
    await db.delete("posts", [("id", f"eq.{post_id}")])
    opp_id = row.get("opportunity_id")
    if opp_id:
        still_used = await db.select_one("posts", [("select", "id"), ("opportunity_id", f"eq.{opp_id}")])
        if not still_used:
            await db.delete("opportunities", [("id", f"eq.{opp_id}")])


async def duplicate_post(db: Any, user_id: str, tz_name: str, post_id: UUID) -> PostOut:
    original = await get_post(db, post_id, tz_name)
    opportunity_id = None
    if original.opportunity_id:
        opp = await db.insert(
            "opportunities",
            {
                "user_id": user_id,
                **{
                    f: getattr(original, f)
                    for f in (
                        "university",
                        "organization",
                        "country",
                        "scholarship_name",
                        "program_name",
                        "scholarship_type",
                        "duration",
                        "application_link",
                    )
                },
                "deadline_date": original.deadline_date.isoformat() if original.deadline_date else None,
                "deadline_at": original.deadline_at.isoformat() if original.deadline_at else None,
                "deadline_has_time": bool(original.deadline_has_time),
            },
        )
        opportunity_id = opp["id"]
    copy_title = f"{original.title} (copy)"[:300]
    new_row = await db.insert(
        "posts",
        {
            "user_id": user_id,
            "opportunity_id": opportunity_id,
            "template_id": str(original.template_id) if original.template_id else None,
            "title": copy_title,
            "content": original.content,
            "source_text": original.source_text,
            "language": original.language,
            "style": original.style,
            "ai_model": original.ai_model,
        },
    )
    return await get_post(db, UUID(new_row["id"]), tz_name)


def post_meta(post: PostOut, tz_name: str) -> OpportunityMeta:
    """The metadata of a stored post as editable local values (for regenerate)."""
    from app.services.timeutils import get_zone

    local_time = None
    if post.deadline_has_time and post.deadline_at is not None:
        local = post.deadline_at.astimezone(get_zone(tz_name))
        local_time = local.time().replace(second=0, microsecond=0)
    return OpportunityMeta(
        university=post.university,
        organization=post.organization,
        country=post.country,
        scholarship_name=post.scholarship_name,
        program_name=post.program_name,
        scholarship_type=post.scholarship_type,
        duration=post.duration,
        application_link=post.application_link,
        deadline_date=post.deadline_date,
        deadline_time=local_time,
    )
