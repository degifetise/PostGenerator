"""API smoke tests. They need fastapi + httpx (installed by requirements.txt)."""
import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402

from app.api import posts as posts_api  # noqa: E402
from app.core.security import CurrentUser, get_current_user, get_db  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)


def test_health_is_public():
    response = client.get("/api/health")
    assert response.status_code == 200 and response.json()["status"] == "ok"


@pytest.mark.parametrize(
    "path",
    ["/api/settings", "/api/templates", "/api/posts", "/api/history", "/api/deadlines", "/api/dashboard", "/api/profile"],
)
def test_protected_routes_require_a_token(path):
    assert client.get(path).status_code == 401


def test_generate_requires_a_token():
    assert client.post("/api/generate", json={"source_text": "x" * 50}).status_code == 401


def test_manual_discovery_requires_a_token():
    assert client.post("/api/discovery/run-manual").status_code == 401


def test_scheduled_discovery_rejects_invalid_cron_secret(monkeypatch):
    from types import SimpleNamespace

    from app.routers import discovery as discovery_api

    monkeypatch.setattr(
        discovery_api,
        "get_settings",
        lambda: SimpleNamespace(
            cron_secret="expected-secret",
            supabase_admin_configured=True,
            gemini_configured=True,
        ),
    )
    response = client.post("/api/discovery/run", headers={"X-Cron-Secret": "wrong-secret"})
    assert response.status_code == 401


def test_scheduled_discovery_background_error_does_not_replace_started_response(monkeypatch, caplog):
    from types import SimpleNamespace

    from app.core.errors import AppError
    from app.routers import discovery as discovery_api

    monkeypatch.setattr(
        discovery_api,
        "get_settings",
        lambda: SimpleNamespace(
            cron_secret="expected-secret",
            supabase_admin_configured=True,
            gemini_configured=True,
        ),
    )

    async def fail_background_task():
        raise AppError("simulated underlying discovery failure")

    monkeypatch.setattr(discovery_api, "run_discovery_for_all_users", fail_background_task)
    response = client.post("/api/discovery/run", headers={"X-Cron-Secret": "expected-secret"})

    assert response.status_code == 202
    assert "Background task 'scheduled scholarship discovery' failed." in caplog.text
    assert "simulated underlying discovery failure" in caplog.text


def test_generate_endpoint_returns_existing_response_shape(monkeypatch):
    from types import SimpleNamespace

    from app.schemas.opportunity import CountdownOut, OpportunityMeta
    from app.schemas.posts import GenerateResponse

    output = "🎓 FULLY FUNDED SCHOLARSHIP\n\n━━━━━━━━━━━━\n• Apply: https://uni.example/apply"
    captured = {}

    async def fake_generate_post(db, user_id, body, *, model_name, post_id=None):
        captured.update(user_id=user_id, body=body, model_name=model_name, post_id=post_id)
        return GenerateResponse(
            content=output,
            title="Fully funded scholarship",
            metadata=OpportunityMeta(university="Uni X"),
            countdown=CountdownOut(status="none", urgency="none", headline="NEW SCHOLARSHIP OPPORTUNITY!"),
            language="en",
            style="standard",
            ai_model=model_name,
        )

    async def fake_user():
        return CurrentUser(id="user-1", email=None, token="test-token")

    async def fake_db():
        return object()

    monkeypatch.setitem(app.dependency_overrides, get_current_user, fake_user)
    monkeypatch.setitem(app.dependency_overrides, get_db, fake_db)
    monkeypatch.setattr(posts_api, "get_settings", lambda: SimpleNamespace(gemini_model="gemini-3.5-flash-lite"))
    monkeypatch.setattr(posts_api.generation, "generate_post", fake_generate_post)

    response = client.post(
        "/api/generate",
        json={"source_text": "Fully funded Masters scholarship at Uni X. Apply at https://uni.example/apply"},
    )

    assert response.status_code == 200
    assert response.json()["content"] == output
    assert response.json()["ai_model"] == "gemini-3.5-flash-lite"
    assert captured["user_id"] == "user-1"
    assert captured["model_name"] == "gemini-3.5-flash-lite"
