import asyncio
import logging
from types import SimpleNamespace

import httpx
import pytest

from app.database import postgrest
from app.core.errors import AppError
from app.core.config import get_settings


def _settings(*, anon_key: str, service_key: str):
    return SimpleNamespace(
        supabase_url="https://project.supabase.co",
        supabase_anon_key=anon_key,
        supabase_service_role_key=service_key,
        supabase_admin_configured=True,
    )


def test_service_db_does_not_send_secret_key_as_bearer(monkeypatch):
    monkeypatch.setattr(
        postgrest,
        "get_settings",
        lambda: _settings(anon_key="sb_publishable_public", service_key="sb_secret_private"),
    )

    db = postgrest.ServiceDB()

    assert db._headers == {"apikey": "sb_secret_private"}


def test_user_db_keeps_explicit_user_token_as_bearer(monkeypatch):
    monkeypatch.setattr(
        postgrest,
        "get_settings",
        lambda: _settings(anon_key="sb_publishable_public", service_key="sb_secret_private"),
    )

    db = postgrest.UserDB("user.jwt.token")

    assert db._headers == {
        "apikey": "sb_publishable_public",
        "Authorization": "Bearer user.jwt.token",
    }


def test_service_db_keeps_bearer_header_for_legacy_jwt_key(monkeypatch):
    legacy_service_jwt = "eyJ.header.signature"
    monkeypatch.setattr(
        postgrest,
        "get_settings",
        lambda: _settings(anon_key="sb_publishable_public", service_key=legacy_service_jwt),
    )

    db = postgrest.ServiceDB()

    assert db._headers == {
        "apikey": legacy_service_jwt,
        "Authorization": f"Bearer {legacy_service_jwt}",
    }


def test_postgrest_error_log_includes_safe_request_context_and_response(caplog):
    secret = "sb_secret_do_not_log"
    response = httpx.Response(
        403,
        json={"code": "42501", "message": "row-level security violation"},
        request=httpx.Request(
            "GET",
            f"https://project.supabase.co/rest/v1/profiles?apikey={secret}",
        ),
    )

    with caplog.at_level(logging.ERROR, logger="app.database.postgrest"):
        error = postgrest._error_from_response(
            response,
            method="GET",
            endpoint="/rest/v1/profiles",
        )

    assert error.status_code == 403
    assert "status=403" in caplog.text
    assert "method=GET" in caplog.text
    assert "endpoint=/rest/v1/profiles" in caplog.text
    assert "row-level security violation" in caplog.text
    assert secret not in caplog.text


def test_service_db_select_logs_service_key_source_and_table(monkeypatch, caplog):
    settings = _settings(anon_key="sb_publishable_public", service_key="sb_secret_private")
    monkeypatch.setattr(postgrest, "get_settings", lambda: settings)
    captured = {}

    class ForbiddenClient:
        async def request(self, method, url, **kwargs):
            captured.update(method=method, url=url, headers=kwargs.get("headers"))
            return httpx.Response(
                403,
                json={"code": "42501", "message": "permission denied"},
                request=httpx.Request(method, url),
            )

    monkeypatch.setattr(postgrest, "get_http_client", lambda: ForbiddenClient())
    db = postgrest.ServiceDB()

    with caplog.at_level(logging.ERROR, logger="app.database.postgrest"):
        with pytest.raises(AppError, match="not allowed"):
            asyncio.run(db.select("profiles", [("select", "id")]))

    assert captured["method"] == "GET"
    assert captured["url"].endswith("/rest/v1/profiles")
    assert captured["headers"] == {"apikey": "sb_secret_private"}
    assert "endpoint=/rest/v1/profiles" in caplog.text
    assert "credential_source=SUPABASE_SERVICE_ROLE_KEY" in caplog.text
    assert "sb_secret_private" not in caplog.text


@pytest.mark.parametrize(
    "configured_key",
    [' \t"sb_secret_private"\n', " \t'sb_secret_private'\n", " \tsb_secret_private \n"],
)
def test_service_role_key_strips_whitespace_and_wrapping_quotes(monkeypatch, configured_key):
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "sb_publishable_public")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", configured_key)
    get_settings.cache_clear()
    try:
        assert get_settings().supabase_service_role_key == "sb_secret_private"
        assert postgrest.ServiceDB()._headers == {"apikey": "sb_secret_private"}
    finally:
        get_settings.cache_clear()
