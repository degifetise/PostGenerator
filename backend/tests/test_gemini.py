"""Gemini client and upstream error handling tests."""
import asyncio
from types import SimpleNamespace

import httpx
import pytest

from app.core.errors import AppError
from app.services import gemini


class FakeModels:
    def __init__(self, response=None, error=None):
        self.response = response
        self.error = error
        self.request = None
        self.calls = 0

    async def generate_content(self, **kwargs):
        self.calls += 1
        self.request = kwargs
        if self.error:
            raise self.error
        return self.response


class FakeClient:
    def __init__(self, models):
        self.aio = SimpleNamespace(models=models)


def configure(monkeypatch, client, *, model="gemini-3.5-flash-lite", timeout=1):
    settings = SimpleNamespace(
        gemini_api_key="test-key",
        gemini_model=model,
        gemini_timeout_seconds=timeout,
    )
    monkeypatch.setattr(gemini, "get_settings", lambda: settings)
    monkeypatch.setattr(gemini, "_client", client)


def test_generate_text_uses_configured_model_and_current_sdk_call(monkeypatch):
    models = FakeModels(response=SimpleNamespace(text=" Generated post "))
    configure(monkeypatch, FakeClient(models))

    result = asyncio.run(gemini.generate_text("system prompt", "scholarship source"))

    assert result == "Generated post"
    assert models.request["model"] == "gemini-3.5-flash-lite"
    assert models.request["contents"] == "scholarship source"
    assert models.request["config"].system_instruction == "system prompt"


@pytest.mark.parametrize(
    ("error", "status_code"),
    [
        (RuntimeError("API key not valid"), 503),
        (RuntimeError("404 NOT_FOUND: model not found"), 503),
        (RuntimeError("429 RESOURCE_EXHAUSTED: quota exceeded"), 429),
        (RuntimeError("503 SERVICE UNAVAILABLE"), 503),
        (
            httpx.TimeoutException("request timed out", request=httpx.Request("POST", "https://example.test")),
            504,
        ),
        (
            httpx.ConnectError("connection failed", request=httpx.Request("POST", "https://example.test")),
            503,
        ),
    ],
)
def test_generate_text_maps_gemini_errors_to_safe_app_errors(monkeypatch, error, status_code):
    models = FakeModels(error=error)
    configure(monkeypatch, FakeClient(models))

    async def no_wait(_seconds):
        return None

    monkeypatch.setattr(gemini.asyncio, "sleep", no_wait)
    with pytest.raises(AppError) as raised:
        asyncio.run(gemini.generate_text("system prompt", "scholarship source"))

    assert raised.value.status_code == status_code
    assert "test-key" not in raised.value.message
    expected_calls = 3 if gemini._status_code(error) in gemini._RETRYABLE_STATUS_CODES else 1
    assert models.calls == expected_calls


def test_gemini_failure_log_includes_model_exception_and_status(monkeypatch, caplog):
    models = FakeModels(error=RuntimeError("503 SERVICE UNAVAILABLE: temporary outage"))
    configure(monkeypatch, FakeClient(models), model="gemini-3.5-flash-lite")

    async def no_wait(_seconds):
        return None

    monkeypatch.setattr(gemini.asyncio, "sleep", no_wait)
    with caplog.at_level("ERROR", logger="app.services.gemini"):
        with pytest.raises(AppError):
            asyncio.run(gemini.generate_text("system prompt", "scholarship source"))

    assert "model=gemini-3.5-flash-lite" in caplog.text
    assert "error_type=RuntimeError" in caplog.text
    assert "status_code=503" in caplog.text
    assert "temporary outage" in caplog.text
    assert models.calls == 3


def test_client_initialization_uses_server_configured_key(monkeypatch):
    from google import genai

    settings = SimpleNamespace(gemini_api_key="test-key")
    expected_client = object()

    def create_client(*, api_key):
        assert api_key == "test-key"
        return expected_client

    monkeypatch.setattr(gemini, "get_settings", lambda: settings)
    monkeypatch.setattr(gemini, "_client", None)
    monkeypatch.setattr(genai, "Client", create_client)

    assert gemini._get_client() is expected_client
