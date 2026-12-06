"""History, deadline tracker and dashboard routes."""
from __future__ import annotations

from dataclasses import asdict
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_timezone
from app.core.errors import AppError
from app.core.security import get_db
from app.database.postgrest import UserDB
from app.schemas.opportunity import CountdownOut
from app.schemas.posts import (
    ActivityItem,
    DashboardOut,
    DeadlineItem,
    DeadlinesOut,
    HistoryListOut,
    HistoryOut,
)
from app.services.deadlines import compute_countdown
from app.services.posts import LIST_COLUMNS
from app.services.timeutils import month_start_utc

router = APIRouter(tags=["overview"])

OPP_COLUMNS = (
    "id,university,scholarship_name,program_name,country,deadline_date,deadline_at,deadline_has_time,"
    "posts(id,title)"
)


# ---------------- history ----------------
@router.get("/history", response_model=HistoryListOut)
async def list_history(
    page: int = Query(default=1, ge=1, le=10_000),
    page_size: int = Query(default=15, ge=1, le=50),
    db: UserDB = Depends(get_db),
):
    rows, total = await db.select(
        "generation_history",
        [
            ("select", "*"),
            ("order", "created_at.desc"),
            ("limit", str(page_size)),
            ("offset", str((page - 1) * page_size)),
        ],
        count=True,
    )
    return HistoryListOut(
        items=[HistoryOut(**r) for r in rows],
        total=total if total is not None else len(rows),
        page=page,
        page_size=page_size,
    )


@router.delete("/history/{history_id}", status_code=204)
async def delete_history(history_id: UUID, db: UserDB = Depends(get_db)) -> None:
    rows = await db.delete("generation_history", [("id", f"eq.{history_id}")])
    if not rows:
        raise AppError("History item not found.", 404)


# ---------------- deadlines ----------------
def _to_item(row: dict[str, Any], tz: str) -> DeadlineItem:
    deadline_at = datetime.fromisoformat(row["deadline_at"].replace("Z", "+00:00")) if row.get("deadline_at") else None
    deadline_date = row.get("deadline_date")
    from datetime import date as _date

    d = _date.fromisoformat(deadline_date) if deadline_date else None
    has_time = bool(row.get("deadline_has_time"))
    cd = compute_countdown(d, deadline_at, has_time, tz)
    related = (row.get("posts") or [None])[0]
    return DeadlineItem(
        opportunity_id=row["id"],
        university=row.get("university"),
        scholarship_name=row.get("scholarship_name"),
        program_name=row.get("program_name"),
        country=row.get("country"),
        deadline_date=d,
        deadline_at=deadline_at,
        deadline_has_time=has_time,
        countdown=CountdownOut(**asdict(cd)),
        post_id=related["id"] if related else None,
        post_title=related["title"] if related else None,
    )


async def _all_deadlines(db: UserDB, tz: str) -> list[DeadlineItem]:
    rows, _ = await db.select(
        "opportunities",
        [
            ("select", OPP_COLUMNS),
            ("deadline_date", "not.is.null"),
            ("order", "deadline_date.asc"),
            ("limit", "2000"),
        ],
    )
    return [_to_item(r, tz) for r in rows]


@router.get("/deadlines", response_model=DeadlinesOut)
async def deadlines(
    filter: Literal["all", "upcoming", "due_today", "expired"] = "all",
    db: UserDB = Depends(get_db),
    tz: str = Depends(get_timezone),
):
    items = await _all_deadlines(db, tz)
    counts = {
        "all": len(items),
        "upcoming": sum(1 for i in items if i.countdown.status == "upcoming"),
        "due_today": sum(1 for i in items if i.countdown.status == "due_today"),
        "expired": sum(1 for i in items if i.countdown.status == "expired"),
    }
    if filter != "all":
        items = [i for i in items if i.countdown.status == filter]
    # Soonest first for open deadlines; most recently expired first for expired ones.
    items.sort(key=lambda i: (i.deadline_date or datetime.max.date()), reverse=(filter == "expired"))
    return DeadlinesOut(items=items, counts=counts)


# ---------------- dashboard ----------------
@router.get("/dashboard", response_model=DashboardOut)
async def dashboard(db: UserDB = Depends(get_db), tz: str = Depends(get_timezone)):
    _, total_posts = await db.select("posts", [("select", "id"), ("limit", "1")], count=True)
    _, month_posts = await db.select(
        "posts",
        [("select", "id"), ("created_at", f"gte.{month_start_utc(tz).isoformat()}"), ("limit", "1")],
        count=True,
    )
    recent_posts, _ = await db.select(
        "post_search", [("select", LIST_COLUMNS), ("order", "updated_at.desc"), ("limit", "5")]
    )

    items = await _all_deadlines(db, tz)
    upcoming = [i for i in items if i.countdown.status in ("upcoming", "due_today")]
    upcoming.sort(key=lambda i: i.deadline_date or datetime.max.date())
    expired_count = sum(1 for i in items if i.countdown.status == "expired")

    generated, _ = await db.select(
        "generation_history",
        [("select", "id,post_id,language,created_at"), ("order", "created_at.desc"), ("limit", "6")],
    )
    saved, _ = await db.select(
        "posts",
        [("select", "id,title,created_at,updated_at"), ("order", "updated_at.desc"), ("limit", "6")],
    )

    def ts(value: str) -> datetime:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))

    activity: list[ActivityItem] = []
    for g in generated:
        label = "Amharic" if g.get("language") == "am" else "English"
        activity.append(ActivityItem(kind="generated", title=f"Generated a {label} post", at=ts(g["created_at"]), post_id=g.get("post_id")))
    for p in saved:
        created, updated = ts(p["created_at"]), ts(p["updated_at"])
        edited = (updated - created).total_seconds() > 5
        activity.append(
            ActivityItem(
                kind="updated" if edited else "saved",
                title=p["title"],
                at=updated if edited else created,
                post_id=p["id"],
            )
        )
    activity.sort(key=lambda a: a.at, reverse=True)

    return DashboardOut(
        total_posts=total_posts or 0,
        posts_this_month=month_posts or 0,
        upcoming_count=len(upcoming),
        expired_count=expired_count,
        recent_posts=recent_posts,
        upcoming_deadlines=upcoming[:5],
        recent_activity=activity[:8],
    )
