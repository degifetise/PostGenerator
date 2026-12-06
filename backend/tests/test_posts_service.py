from datetime import date

from app.services.posts import SORTS, build_list_params, safe_search_term

BASE = dict(
    q=None, university=None, country=None, language=None, scholarship_type=None,
    date_preset=None, date_from=None, date_to=None, sort="newest", page=1, page_size=12,
    tz_name="Africa/Addis_Ababa",
)


def params(**kw):
    return build_list_params(**{**BASE, **kw})


def test_search_term_is_sanitised():
    assert safe_search_term('MIT, (Boston) "x"*%') == "MIT Boston x"


def test_search_covers_all_required_fields():
    or_value = dict(params(q="oxford"))["or"]
    for field in ("title", "content", "university", "country", "scholarship_name", "program_name"):
        assert f"{field}.ilike.*oxford*" in or_value


def test_filters_combine_with_and():
    p = params(q="oxford", university="Oxford", country="UK", language="am", scholarship_type="Masters", date_preset="7d")
    keys = [k for k, _ in p]
    for key in ("or", "university", "country", "language", "scholarship_type"):
        assert key in keys
    assert keys.count("created_at") == 2  # gte + lt


def test_custom_date_range_and_paging():
    p = params(date_preset="custom", date_from=date(2026, 12, 1), date_to=date(2026, 12, 3), page=3, page_size=10)
    d = p
    assert ("limit", "10") in d and ("offset", "20") in d
    assert sum(1 for k, _ in d if k == "created_at") == 2


def test_sorting_options():
    assert dict(params(sort="oldest"))["order"] == SORTS["oldest"]
    assert dict(params(sort="updated"))["order"] == SORTS["updated"]
    assert "deadline_date.asc.nullslast" in dict(params(sort="deadline"))["order"]


def test_empty_search_adds_no_or_filter():
    assert "or" not in dict(params(q="   "))
