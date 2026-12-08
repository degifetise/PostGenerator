import asyncio
from datetime import date, datetime, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest
from pydantic import ValidationError

from app.schemas.opportunity import OpportunityMeta
from app.services import discovery
from app.services.settings_service import load_template

EAT = ZoneInfo("Africa/Nairobi")


@pytest.mark.parametrize(
    ("hour", "expected"),
    [
        (9, "Major government and bilateral"),
        (10, "University-specific merit"),
        (15, "University-specific merit"),
        (16, "Regional Africa mobility"),
    ],
)
def test_time_slot_focus_uses_east_africa_hour(hour, expected):
    assert expected in discovery.get_time_slot_focus(datetime(2026, 12, 8, hour, tzinfo=EAT))


def test_time_slot_focus_converts_utc_to_eat():
    utc_ten_eat = datetime.fromisoformat("2026-12-08T07:00:00+00:00")
    assert "University-specific merit" in discovery.get_time_slot_focus(utc_ten_eat)


def test_candidate_rejects_non_iso_or_invalid_deadline():
    with pytest.raises(ValidationError):
        discovery.ScholarshipCandidate(
            title="Scholarship",
            source_url="https://university.example/apply",
            deadline="December 31, 2026",
            details="Official scholarship details and eligibility information.",
        )
    with pytest.raises(ValidationError):
        discovery.ScholarshipCandidate(
            title="Scholarship",
            source_url="https://university.example/apply",
            deadline="2026-02-30",
            details="Official scholarship details and eligibility information.",
        )


def test_link_check_falls_back_to_get_for_forbidden_head(monkeypatch):
    class Response:
        def __init__(self, status_code):
            self.status_code = status_code

    class Client:
        def __init__(self, **kwargs):
            assert kwargs == {"follow_redirects": True, "timeout": 10.0}
            self.get_called = False

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            return None

        async def head(self, _url, *, follow_redirects):
            assert follow_redirects is False
            return Response(403)

        async def get(self, _url, *, follow_redirects):
            assert follow_redirects is False
            self.get_called = True
            return Response(200)

    monkeypatch.setattr(discovery.httpx, "AsyncClient", Client)
    monkeypatch.setattr(discovery, "_is_public_http_url", lambda _url: asyncio.sleep(0, result=True))
    assert asyncio.run(discovery.verify_direct_link("https://university.example/apply"))


def test_default_template_lookup_is_scoped_to_discovery_user():
    class FakeDB:
        params = None

        async def select_one(self, _table, params):
            self.params = params
            return None

    db = FakeDB()
    asyncio.run(load_template(db, None, "user-123"))
    assert ("user_id", "eq.user-123") in db.params


def test_discovery_search_uses_configured_gemini_model(monkeypatch):
    settings = SimpleNamespace(
        gemini_configured=True,
        gemini_model="gemini-3.5-flash-lite",
        gemini_timeout_seconds=12,
    )
    captured = {}

    async def fake_generate_content(_client, **kwargs):
        captured.update(kwargs)
        return SimpleNamespace(
            parsed=discovery.DiscoveryResponse(opportunities=[]),
            text="{}",
        )

    monkeypatch.setattr(discovery, "get_settings", lambda: settings)
    monkeypatch.setattr(discovery.gemini, "_get_client", lambda: object())
    monkeypatch.setattr(discovery.gemini, "generate_content_with_retry", fake_generate_content)

    result = asyncio.run(discovery._find_scholarships([]))

    assert result.opportunities == []
    assert captured["model"] == settings.gemini_model
    assert captured["timeout_seconds"] == settings.gemini_timeout_seconds


def test_discovery_deadline_maps_to_existing_opportunity_schema():
    meta = OpportunityMeta(deadline_date="2026-12-31", application_link="https://university.example/apply")
    assert meta.deadline_date.isoformat() == "2026-12-31"


def test_pipeline_saves_verified_candidate_and_emails_after_insert(monkeypatch):
    class FakeDB:
        def __init__(self):
            self.rows = []

        async def select(self, _table, _params):
            return [], None

        async def select_one(self, _table, _params):
            return None

        async def insert(self, _table, row):
            self.rows.append(row)
            return {"id": "discovery-id", **row}

    candidate = discovery.ScholarshipCandidate(
        title="Example Future Scholarship",
        source_url="https://university.example/scholarship",
        organization="Example University",
        country="Kenya",
        study_level="Masters",
        funding_type="Fully funded",
        deadline=(date.today() + timedelta(days=30)).isoformat(),
        details="Official details state the award covers tuition for eligible applicants.",
    )
    alerts = []

    async def find_scholarships(_excluded):
        return discovery.DiscoveryResponse(opportunities=[candidate])

    async def generate_post(_db, _user_id, request, *, model_name):
        assert request.metadata.application_link == candidate.source_url
        assert request.metadata.deadline_date == date.fromisoformat(candidate.deadline)
        assert model_name == "test-model"
        return SimpleNamespace(content="Generated post text")

    async def send_alert(items):
        alerts.extend(items)

    monkeypatch.setattr(discovery, "_find_scholarships", find_scholarships)
    monkeypatch.setattr(discovery, "verify_direct_link", lambda _url: asyncio.sleep(0, result=True))
    monkeypatch.setattr(discovery.generation, "generate_post", generate_post)
    monkeypatch.setattr(discovery, "_send_email_alert", send_alert)
    monkeypatch.setattr(discovery, "get_settings", lambda: SimpleNamespace(gemini_model="test-model"))
    db = FakeDB()

    saved = asyncio.run(discovery.run_discovery_for_user(db, "user-123"))

    assert saved == 1
    assert db.rows[0]["status"] == "pending" and db.rows[0]["is_read"] is False
    assert db.rows[0]["draft_content"] == "Generated post text"
    assert len(alerts) == 1 and alerts[0]["source_url"] == candidate.source_url
