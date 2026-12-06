"""API smoke tests. They need fastapi + httpx (installed by requirements.txt)."""
import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402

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
