"""Deadline countdown, calculated from REAL dates (never guessed by the AI)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime

from app.services.timeutils import get_zone, local_today, now_utc

HEADLINE_OPEN = "APPLICATIONS OPEN!"
HEADLINE_15 = "LESS THAN 15 DAYS LEFT!"
HEADLINE_8 = "LESS THAN 8 DAYS LEFT!"
HEADLINE_TODAY = "DEADLINE TODAY!"
HEADLINE_PASSED = "APPLICATION DEADLINE HAS PASSED!"
HEADLINE_NO_DEADLINE = "NEW SCHOLARSHIP OPPORTUNITY!"


@dataclass(frozen=True)
class Countdown:
    status: str  # none | upcoming | due_today | expired
    urgency: str  # none | open | soon15 | soon8 | today | passed
    days_left: int | None
    headline: str


NO_DEADLINE = Countdown("none", "none", None, HEADLINE_NO_DEADLINE)


def compute_countdown(
    deadline_date: date | None,
    deadline_at: datetime | None,
    has_time: bool,
    tz_name: str | None,
    now: datetime | None = None,
) -> Countdown:
    """Work out how much time is left.

    * Date-only deadline: open until the end of that day in the user's time zone.
    * Deadline with time: an exact UTC moment; the calendar day is read in the
      user's time zone.
    """
    now = now or now_utc()
    today = local_today(tz_name, now)

    if has_time and deadline_at is not None:
        day = deadline_at.astimezone(get_zone(tz_name)).date()
        passed = now > deadline_at
    elif deadline_date is not None:
        day = deadline_date
        passed = today > day
    else:
        return NO_DEADLINE

    days_left = (day - today).days
    if passed:
        return Countdown("expired", "passed", min(days_left, 0), HEADLINE_PASSED)
    if days_left <= 0:
        return Countdown("due_today", "today", 0, HEADLINE_TODAY)
    if days_left < 8:
        return Countdown("upcoming", "soon8", days_left, HEADLINE_8)
    if days_left < 15:
        return Countdown("upcoming", "soon15", days_left, HEADLINE_15)
    return Countdown("upcoming", "open", days_left, HEADLINE_OPEN)
