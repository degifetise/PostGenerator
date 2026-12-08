"""Google Gemini integration (official `google-genai` SDK).

The API key is read from the backend environment only and never leaves the server.
"""
from __future__ import annotations

import asyncio
import logging
import re
from typing import Any, NoReturn

import httpx

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)
_client = None
_MAX_REQUEST_ATTEMPTS = 3
_RETRYABLE_STATUS_CODES = {429, 503}


def _status_code(exc: Exception) -> int | None:
    for source in (exc, getattr(exc, "response", None)):
        if source is None:
            continue
        for attribute in ("code", "status_code", "status"):
            value = getattr(source, attribute, None)
            if isinstance(value, int):
                return value
            if isinstance(value, str) and value.isdigit():
                return int(value)
    match = re.search(r"\b([45]\d{2})\b", str(exc))
    if match:
        return int(match.group(1))
    message = str(exc).casefold()
    if any(phrase in message for phrase in ("resource_exhausted", "quota exceeded", "rate limit")):
        return 429
    if "service unavailable" in message:
        return 503
    return None


def _raise_request_error(exc: Exception, *, model_name: str) -> NoReturn:
    status_code = _status_code(exc)
    error_type = type(exc).__name__
    log.error(
        "Gemini request failed model=%s error_type=%s status_code=%s message=%s",
        model_name,
        error_type,
        status_code,
        str(exc),
    )

    message = str(exc).casefold()
    if status_code in (401, 403) or any(
        phrase in message
        for phrase in ("invalid api key", "api key not valid", "unauthenticated", "permission denied")
    ):
        raise AppError("Gemini authentication failed. Verify the configured GEMINI_API_KEY.", 503) from exc
    if status_code == 404 or "not_found" in message or "model not found" in message:
        raise AppError("The configured Gemini model is unavailable. Verify the GEMINI_MODEL setting.", 503) from exc
    if status_code == 429 or any(
        phrase in message for phrase in ("resource_exhausted", "quota", "rate limit")
    ):
        raise AppError("The Gemini usage limit was reached. Please wait and try again.", 429) from exc
    if status_code == 503 or "service unavailable" in message:
        raise AppError("Gemini is temporarily unavailable. Please try again shortly.", 503) from exc
    if isinstance(exc, httpx.TimeoutException):
        raise AppError("Gemini timed out while processing the request. Please try again.", 504) from exc
    if isinstance(exc, httpx.TransportError):
        raise AppError("Could not reach Gemini. Please try again shortly.", 503) from exc
    raise AppError("Gemini could not complete the request. Please try again.", 502) from exc


async def generate_content_with_retry(
    client: Any,
    *,
    model: str,
    contents: str,
    config: Any,
    timeout_seconds: int,
) -> Any:
    """Retry transient Gemini rate-limit and availability errors with backoff."""
    for attempt in range(1, _MAX_REQUEST_ATTEMPTS + 1):
        try:
            return await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                ),
                timeout=timeout_seconds,
            )
        except asyncio.TimeoutError:
            raise
        except Exception as exc:
            status_code = _status_code(exc)
            if status_code in _RETRYABLE_STATUS_CODES and attempt < _MAX_REQUEST_ATTEMPTS:
                delay = float(2 ** (attempt - 1))
                log.warning(
                    "Retrying Gemini request model=%s error_type=%s status_code=%s "
                    "message=%s attempt=%s/%s delay_seconds=%s",
                    model,
                    type(exc).__name__,
                    status_code,
                    str(exc),
                    attempt,
                    _MAX_REQUEST_ATTEMPTS,
                    delay,
                )
                await asyncio.sleep(delay)
                continue
            _raise_request_error(exc, model_name=model)

    raise AssertionError("Gemini retry loop ended without a response or exception.")


def _get_client():
    """Create the SDK client once (lazy so the app starts even without a key)."""
    global _client
    settings = get_settings()
    if not settings.gemini_api_key:
        raise AppError("The AI service is not configured: GEMINI_API_KEY is missing in backend/.env.", 503)
    if _client is None:
        try:
            from google import genai
        except ImportError as exc:  # pragma: no cover
            raise AppError("The google-genai package is not installed on the server.", 503) from exc
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


async def generate_text(
    system_instruction: str,
    user_content: str,
    *,
    json_mode: bool = False,
    temperature: float = 0.4,
) -> str:
    """Send one request to Gemini and return the text answer."""
    settings = get_settings()
    client = _get_client()
    from google.genai import types

    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
        max_output_tokens=8192,
        response_mime_type="application/json" if json_mode else None,
    )
    try:
        response = await generate_content_with_retry(
            client,
            model=settings.gemini_model,
            contents=user_content,
            config=config,
            timeout_seconds=settings.gemini_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        raise AppError("The AI took too long to answer. Please try again.", 504) from exc
    except AppError:
        raise
    except Exception as exc:  # the SDK raises several different error types
        _raise_request_error(exc, model_name=settings.gemini_model)

    text = (response.text or "").strip()
    if not text:
        raise AppError("The AI returned an empty answer. Please try again.", 502)
    return text
