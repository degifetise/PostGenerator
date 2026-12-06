"""Time zone helpers.

TIMEZONE STRATEGY (documented in README too)
  * Exact moments are stored in UTC.
  * Every "what day is it for this user" question is answered in the user's
    own time zone (a setting, default Africa/Addis_Ababa).
  * Date-only deadlines last until the END of that calendar day in the user's
    time zone. Deadlines with a time are exact moments.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

UTC = timezone.utc


def get_zone(name: str | None) -> tzinfo:
    """Return the time zone for `name`, falling back to UTC if it is invalid."""
    if not name:
        return UTC
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, KeyError, OSError):
        return UTC


def is_valid_timezone(name: str) -> bool:
    try:
        ZoneInfo(name)
        return True
    except (ZoneInfoNotFoundError, ValueError, KeyError, OSError):
        return False


def now_utc() -> datetime:
    return datetime.now(UTC)


def local_today(tz_name: str | None, now: datetime | None = None) -> date:
    return (now or now_utc()).astimezone(get_zone(tz_name)).date()


def day_start_utc(day: date, tz_name: str | None) -> datetime:
    """The UTC moment at which `day` begins in the user's time zone."""
    return datetime.combine(day, time.min, tzinfo=get_zone(tz_name)).astimezone(UTC)


def month_start_utc(tz_name: str | None, now: datetime | None = None) -> datetime:
    today = local_today(tz_name, now)
    return day_start_utc(today.replace(day=1), tz_name)


def local_to_utc(day: date, at: time, tz_name: str | None) -> datetime:
    """Convert a local wall-clock date + time into a UTC datetime."""
    return datetime.combine(day, at, tzinfo=get_zone(tz_name)).astimezone(UTC)


def date_range_utc(
    preset: str | None,
    tz_name: str | None,
    date_from: date | None = None,
    date_to: date | None = None,
    now: datetime | None = None,
) -> tuple[datetime | None, datetime | None]:
    """Turn a creation-date filter into a [start, end) range in UTC.

    Presets: today | 7d | 30d | month | custom. Returns (None, None) for no filter.
    """
    if not preset:
        return None, None
    today = local_today(tz_name, now)
    tomorrow_start = day_start_utc(today + timedelta(days=1), tz_name)
    if preset == "today":
        return day_start_utc(today, tz_name), tomorrow_start
    if preset == "7d":
        return day_start_utc(today - timedelta(days=6), tz_name), tomorrow_start
    if preset == "30d":
        return day_start_utc(today - timedelta(days=29), tz_name), tomorrow_start
    if preset == "month":
        return day_start_utc(today.replace(day=1), tz_name), tomorrow_start
    if preset == "custom":
        start = day_start_utc(date_from, tz_name) if date_from else None
        end = day_start_utc(date_to + timedelta(days=1), tz_name) if date_to else None
        return start, end
    return None, None
