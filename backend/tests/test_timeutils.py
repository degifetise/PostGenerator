from datetime import date, datetime, timezone

from app.services.timeutils import date_range_utc, day_start_utc, is_valid_timezone, local_to_utc

TZ = "Africa/Addis_Ababa"
NOW = datetime(2026, 12, 6, 10, 0, tzinfo=timezone.utc)


def test_today_range_is_local_day_in_utc():
    start, end = date_range_utc("today", TZ, now=NOW)
    assert start == datetime(2026, 12, 5, 21, 0, tzinfo=timezone.utc)  # 00:00 local = 21:00 UTC previous day
    assert end == datetime(2026, 12, 6, 21, 0, tzinfo=timezone.utc)


def test_7d_30d_month_ranges():
    assert date_range_utc("7d", TZ, now=NOW)[0] == day_start_utc(date(2026, 11, 30), TZ)
    assert date_range_utc("30d", TZ, now=NOW)[0] == day_start_utc(date(2026, 11, 7), TZ)
    assert date_range_utc("month", TZ, now=NOW)[0] == day_start_utc(date(2026, 12, 1), TZ)


def test_custom_range_is_inclusive_of_end_day():
    start, end = date_range_utc("custom", TZ, date(2026, 12, 1), date(2026, 12, 3), now=NOW)
    assert start == day_start_utc(date(2026, 12, 1), TZ)
    assert end == day_start_utc(date(2026, 12, 4), TZ)


def test_no_preset_means_no_filter():
    assert date_range_utc(None, TZ) == (None, None)


def test_local_to_utc_and_timezone_validation():
    from datetime import time

    assert local_to_utc(date(2026, 12, 6), time(12, 0), TZ) == datetime(2026, 12, 6, 9, 0, tzinfo=timezone.utc)
    assert is_valid_timezone("Africa/Addis_Ababa")
    assert not is_valid_timezone("Mars/Olympus")
