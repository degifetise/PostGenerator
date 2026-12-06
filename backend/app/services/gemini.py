"""Google Gemini integration (official `google-genai` SDK).

The API key is read from the backend environment only and never leaves the server.
"""
from __future__ import annotations

import asyncio
import logging

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)
_client = None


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
        response = await asyncio.wait_for(
            client.aio.models.generate_content(
                model=settings.gemini_model, contents=user_content, config=config
            ),
            timeout=settings.gemini_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        raise AppError("The AI took too long to answer. Please try again.", 504) from exc
    except AppError:
        raise
    except Exception as exc:  # the SDK raises several different error types
        log.exception("Gemini request failed")
        message = str(exc).lower()
        if "api key" in message or "permission" in message or "401" in message or "403" in message:
            raise AppError("The AI service rejected the server's API key. Check GEMINI_API_KEY.", 502) from exc
        if "429" in message or "quota" in message or "resource_exhausted" in message:
            raise AppError("The AI usage limit was reached. Please wait a moment and try again.", 429) from exc
        raise AppError("The AI service returned an error. Please try again.", 502) from exc

    text = (response.text or "").strip()
    if not text:
        raise AppError("The AI returned an empty answer. Please try again.", 502)
    return text
