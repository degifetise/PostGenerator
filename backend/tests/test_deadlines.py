from datetime import date, datetime, timezone

from app.services.deadlines import (
    HEADLINE_15,
    HEADLINE_8,
    HEADLINE_NO_DEADLINE,
    HEADLINE_OPEN,
    HEADLINE_PASSED,
    HEADLINE_TODAY,
    compute_countdown,
)

TZ = "Africa/Addis_Ababa"  # UTC+3
NOW = datetime(2026, 12, 6, 10, 0, tzinfo=timezone.utc)  # 13:00 local, 6 Dec


def cd(day):
    return compute_countdown(day, None, False, TZ, NOW)


def test_no_deadline_is_never_invented():
    result = compute_countdown(None, None, False, TZ, NOW)
    assert result.status == "none" and result.headline == HEADLINE_NO_DEADLINE
    assert result.days_left is None


def test_open_far_future():
    assert cd(date(2026, 12, 21)).headline == HEADLINE_OPEN  # 15 days
    assert cd(date(2026, 12, 21)).days_left == 15


def test_less_than_15_days():
    assert cd(date(2026, 12, 20)).headline == HEADLINE_15  # 14 days
    assert cd(date(2026, 12, 14)).headline == HEADLINE_15  # 8 days


def test_less_than_8_days():
    assert cd(date(2026, 12, 13)).headline == HEADLINE_8  # 7 days
    assert cd(date(2026, 12, 7)).headline == HEADLINE_8  # 1 day


def test_date_only_deadline_today_is_still_open():
    result = cd(date(2026, 12, 6))
    assert result.headline == HEADLINE_TODAY and result.status == "due_today"


def test_date_only_deadline_yesterday_is_expired():
    result = cd(date(2026, 12, 5))
    assert result.headline == HEADLINE_PASSED and result.status == "expired"


def test_timed_deadline_later_today_vs_earlier_today():
    later = datetime(2026, 12, 6, 20, 59, tzinfo=timezone.utc)  # 23:59 local
    earlier = datetime(2026, 12, 6, 8, 0, tzinfo=timezone.utc)  # 11:00 local
    assert compute_countdown(date(2026, 12, 6), later, True, TZ, NOW).status == "due_today"
    assert compute_countdown(date(2026, 12, 6), earlier, True, TZ, NOW).status == "expired"


def test_user_timezone_decides_which_day_it_is():
    # 22:30 UTC on 6 Dec is already 7 Dec 01:30 in Addis Ababa.
    late = datetime(2026, 12, 6, 22, 30, tzinfo=timezone.utc)
    assert compute_countdown(date(2026, 12, 6), None, False, TZ, late).status == "expired"
    assert compute_countdown(date(2026, 12, 6), None, False, "UTC", late).status == "due_today"
