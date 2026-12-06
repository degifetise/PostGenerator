"""Convert opportunity metadata to/from database rows."""
from __future__ import annotations

from dataclasses import asdict
from datetime import date, datetime
from typing import Any

from app.schemas.opportunity import CountdownOut, OpportunityMeta, PostOut
from app.services.deadlines import Countdown, compute_countdown
from app.services.timeutils import local_to_utc

TEXT_FIELDS = (
    "university",
    "organization",
    "country",
    "scholarship_name",
    "program_name",
    "scholarship_type",
    "duration",
    "application_link",
)


def storage_fields(meta: OpportunityMeta, tz_name: str) -> tuple[date | None, datetime | None, bool]:
    """(deadline_date, deadline_at in UTC, deadline_has_time) for storage."""
    if meta.deadline_date is None:
        return None, None, False
    if meta.deadline_time is None:
        return meta.deadline_date, None, False
    return meta.deadline_date, local_to_utc(meta.deadline_date, meta.deadline_time, tz_name), True


def meta_to_row(meta: OpportunityMeta, tz_name: str) -> dict[str, Any]:
    """JSON-ready column values for the opportunities table."""
    d, at, has_time = storage_fields(meta, tz_name)
    row: dict[str, Any] = {f: getattr(meta, f) for f in TEXT_FIELDS}
    row["deadline_date"] = d.isoformat() if d else None
    row["deadline_at"] = at.isoformat() if at else None
    row["deadline_has_time"] = has_time
    return row


def countdown_for_meta(meta: OpportunityMeta, tz_name: str, now: datetime | None = None) -> Countdown:
    d, at, has_time = storage_fields(meta, tz_name)
    return compute_countdown(d, at, has_time, tz_name, now)


def row_to_post(row: dict[str, Any], tz_name: str) -> PostOut:
    """Build the API shape for a post row (from the post_search view)."""
    post = PostOut(**row)
    cd = compute_countdown(
        post.deadline_date, post.deadline_at, bool(post.deadline_has_time), tz_name
    )
    post.countdown = CountdownOut(**asdict(cd))
    return post
