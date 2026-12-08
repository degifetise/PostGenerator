"""Time-rotated scholarship discovery and draft generation."""
from __future__ import annotations

import asyncio
import html
import ipaddress
import logging
import re
import socket
from datetime import date, datetime, timezone
from typing import Any
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

import httpx
from pydantic import BaseModel, Field, ValidationError, field_validator

from app.core.config import get_settings
from app.core.errors import AppError
from app.database.postgrest import ServiceDB
from app.schemas.opportunity import OpportunityMeta
from app.schemas.posts import GenerateRequest
from app.services import generation, gemini

log = logging.getLogger(__name__)
EAT = ZoneInfo("Africa/Nairobi")


class ScholarshipCandidate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    source_url: str = Field(min_length=1, max_length=2000)
    organization: str | None = Field(default=None, max_length=200)
    country: str | None = Field(default=None, max_length=100)
    study_level: str | None = Field(default=None, max_length=200)
    funding_type: str | None = Field(default=None, max_length=200)
    deadline: str
    details: str = Field(min_length=30, max_length=12000)

    @field_validator("deadline")
    @classmethod
    def require_iso_deadline(cls, value: str) -> str:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError("deadline must use YYYY-MM-DD")
        date.fromisoformat(value)
        return value

    @field_validator("source_url")
    @classmethod
    def require_official_http_url(cls, value: str) -> str:
        parsed = urlsplit(value)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("source_url must be a direct HTTP(S) URL")
        return value


class DiscoveryResponse(BaseModel):
    opportunities: list[ScholarshipCandidate] = Field(default_factory=list)


def get_time_slot_focus(now: datetime | None = None) -> str:
    """Return the scholarship focus for the current six-hour EAT discovery slot."""
    current = now or datetime.now(EAT)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    hour = current.astimezone(EAT).hour
    if hour < 10:
        return (
            "Major government and bilateral full scholarships: Chevening, DAAD, Erasmus Mundus, "
            "MEXT, Fulbright, Commonwealth, and Mastercard Foundation programs."
        )
    if hour < 16:
        return (
            "University-specific merit scholarships, tuition waivers, and postgraduate grants "
            "published by universities and their official admissions offices."
        )
    return (
        "Regional Africa mobility programs, STEM/AI/Climate fellowships, and specialized awards "
        "with an official application page."
    )


async def _is_public_http_url(url: str) -> bool:
    parsed = urlsplit(url)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
    ):
        return False
    hostname = parsed.hostname.rstrip(".").casefold()
    if hostname == "localhost" or hostname.endswith((".localhost", ".local")):
        return False
    try:
        addresses = [ipaddress.ip_address(hostname)]
    except ValueError:
        try:
            loop = asyncio.get_running_loop()
            results = await asyncio.wait_for(
                loop.getaddrinfo(hostname, None, type=socket.SOCK_STREAM),
                timeout=10.0,
            )
        except (OSError, asyncio.TimeoutError):
            return False
        addresses = [ipaddress.ip_address(result[4][0]) for result in results]
    return bool(addresses) and all(address.is_global for address in addresses)


async def verify_direct_link(url: str) -> bool:
    """Check a public official page, validating each redirect and retrying HEAD with GET."""
    current_url = url
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=10.0) as client:
            for _ in range(6):
                if not await _is_public_http_url(current_url):
                    return False
                # Redirects are followed manually so each destination can be validated first.
                response = await client.head(current_url, follow_redirects=False)
                if response.status_code in {403, 405}:
                    response = await client.get(current_url, follow_redirects=False)
                if response.status_code in {301, 302, 303, 307, 308}:
                    location = response.headers.get("location")
                    if not location:
                        return False
                    current_url = urljoin(str(response.url), location)
                    continue
                return response.status_code in {200, 201, 202, 403}
    except httpx.HTTPError as exc:
        log.info("Scholarship link could not be reached: %s", type(exc).__name__)
        return False
    return False


async def _find_scholarships(excluded_urls: list[str]) -> DiscoveryResponse:
    settings = get_settings()
    if not settings.gemini_configured:
        raise AppError("GEMINI_API_KEY is not configured on the server.", 503)

    from google.genai import types

    client = gemini._get_client()
    exclusion_text = "\n".join(f"- {url}" for url in excluded_urls) or "- None"
    prompt = (
        "Find currently open scholarship opportunities using Google Search grounding. "
        "Return only opportunities with an explicitly published future application deadline, "
        "a direct official application or scholarship page, and enough factual detail to draft "
        "a post. Do not invent dates, eligibility, benefits, or URLs. Exclude every URL below "
        "and exclude duplicates by canonical official page.\n\n"
        f"TIME-SLOT FOCUS: {get_time_slot_focus()}\n"
        f"Today: {date.today().isoformat()}\n"
        f"EXCLUDED URLS (at most 40):\n{exclusion_text}"
    )
    config = types.GenerateContentConfig(
        tools=[types.Tool(google_search=types.GoogleSearch())],
        response_mime_type="application/json",
        response_schema=DiscoveryResponse,
        temperature=0.1,
        max_output_tokens=8192,
    )
    try:
        response = await gemini.generate_content_with_retry(
            client,
            model=settings.gemini_model,
            contents=prompt,
            config=config,
            timeout_seconds=settings.gemini_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        raise AppError("Scholarship discovery timed out. Please try again later.", 504) from exc
    except AppError:
        raise
    except Exception as exc:
        gemini._raise_request_error(exc, model_name=settings.gemini_model)
        raise

    parsed = getattr(response, "parsed", None)
    try:
        if isinstance(parsed, DiscoveryResponse):
            return parsed
        if parsed is not None:
            return DiscoveryResponse.model_validate(parsed)
        return DiscoveryResponse.model_validate_json(response.text or "")
    except (ValidationError, ValueError) as exc:
        raise AppError("Scholarship discovery returned invalid structured data.", 502) from exc


async def _already_known(db: Any, user_id: str, source_url: str) -> bool:
    discovery = await db.select_one(
        "discovered_opportunities",
        [("select", "id"), ("user_id", f"eq.{user_id}"), ("source_url", f"eq.{source_url}")],
    )
    if discovery:
        return True
    saved_opportunity = await db.select_one(
        "opportunities",
        [("select", "id"), ("user_id", f"eq.{user_id}"), ("application_link", f"eq.{source_url}")],
    )
    return saved_opportunity is not None


async def _known_urls(db: Any, user_id: str) -> list[str]:
    discovered, _ = await db.select(
        "discovered_opportunities",
        [
            ("select", "source_url"),
            ("user_id", f"eq.{user_id}"),
            ("order", "created_at.desc"),
            ("limit", "40"),
        ],
    )
    saved, _ = await db.select(
        "opportunities",
        [
            ("select", "application_link"),
            ("user_id", f"eq.{user_id}"),
            ("order", "created_at.desc"),
            ("limit", "40"),
        ],
    )
    urls = dict.fromkeys(
        row.get("source_url") or row.get("application_link")
        for row in [*saved, *discovered]
        if row.get("source_url") or row.get("application_link")
    )
    return list(urls)[:40]


def _candidate_source(candidate: ScholarshipCandidate) -> str:
    lines = [
        candidate.title,
        f"Organization: {candidate.organization}" if candidate.organization else "",
        f"Country: {candidate.country}" if candidate.country else "",
        f"Study level: {candidate.study_level}" if candidate.study_level else "",
        f"Funding: {candidate.funding_type}" if candidate.funding_type else "",
        f"Application deadline: {candidate.deadline}",
        candidate.details,
        f"Official application page: {candidate.source_url}",
    ]
    return "\n".join(line for line in lines if line)


async def _send_email_alert(items: list[dict[str, Any]]) -> None:
    settings = get_settings()
    if not settings.resend_api_key or not settings.admin_email:
        log.warning("Discovery saved %s item(s), but email alert was skipped: configure RESEND_API_KEY and ADMIN_EMAIL.", len(items))
        return
    rows = "".join(
        "<li><a href=\"{}\">{}</a> — deadline {}</li>".format(
            html.escape(item["source_url"], quote=True),
            html.escape(item["title"]),
            html.escape(item["deadline"]),
        )
        for item in items
    )
    payload = {
        "from": settings.resend_from_email,
        "to": [settings.admin_email],
        "subject": f"Eagle AI Post Studio found {len(items)} new scholarship "
        f"{'opportunities' if len(items) != 1 else 'opportunity'}",
        "html": f"<p>New scholarship opportunities were added to the discovery inbox:</p><ul>{rows}</ul>",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise AppError("Resend could not be reached to send the discovery alert.", 502) from exc
    if response.status_code >= 400:
        log.error("Resend rejected the discovery alert (HTTP %s).", response.status_code)
        raise AppError("Resend rejected the discovery alert.", 502)
    log.info("Sent discovery email alert for %s saved item(s).", len(items))


async def run_discovery_for_user(db: Any, user_id: str) -> int:
    """Find, verify, draft, and save new opportunities for one user."""
    known_urls = await _known_urls(db, user_id)
    response = await _find_scholarships(known_urls)
    today = date.today()
    saved: list[dict[str, Any]] = []

    for candidate in response.opportunities:
        deadline = date.fromisoformat(candidate.deadline)
        if deadline < today:
            log.info("Skipping expired scholarship candidate: %s", candidate.title)
            continue
        if await _already_known(db, user_id, candidate.source_url):
            continue
        if not await verify_direct_link(candidate.source_url):
            log.info("Skipping unreachable scholarship URL: %s", candidate.source_url)
            continue

        metadata = OpportunityMeta(
            organization=candidate.organization,
            country=candidate.country,
            scholarship_name=candidate.title,
            program_name=candidate.study_level,
            scholarship_type=candidate.funding_type,
            application_link=candidate.source_url,
            deadline_date=deadline,
        )
        generated = await generation.generate_post(
            db,
            user_id,
            GenerateRequest(source_text=_candidate_source(candidate), metadata=metadata),
            model_name=get_settings().gemini_model,
        )
        row = {
            "user_id": user_id,
            "title": candidate.title,
            "source_url": candidate.source_url,
            "organization": candidate.organization,
            "country": candidate.country,
            "study_level": candidate.study_level,
            "funding_type": candidate.funding_type,
            "deadline": candidate.deadline,
            "draft_content": generated.content,
            "status": "pending",
            "is_read": False,
        }
        try:
            await db.insert("discovered_opportunities", row)
        except AppError as exc:
            if exc.status_code == 409:
                log.info("A concurrent discovery already inserted %s.", candidate.source_url)
                continue
            raise
        saved.append(
            {
                "title": candidate.title,
                "source_url": candidate.source_url,
                "deadline": candidate.deadline,
            }
        )

    if saved:
        await _send_email_alert(saved)
        log.info("Saved %s discovery item(s) for user %s.", len(saved), user_id)
    return len(saved)


async def run_discovery_for_all_users() -> None:
    """Run scheduled discovery for every profile, isolating expected per-user failures."""
    db = ServiceDB()
    offset = 0
    page_size = 500
    while True:
        profiles, _ = await db.select(
            "profiles",
            [
                ("select", "id"),
                ("order", "id.asc"),
                ("limit", str(page_size)),
                ("offset", str(offset)),
            ],
        )
        if not profiles:
            break
        for profile in profiles:
            user_id = str(profile["id"])
            try:
                await run_discovery_for_user(db, user_id)
            except AppError as exc:
                log.exception("Discovery failed for user %s: %s", user_id, exc.message)
            except Exception:
                log.exception("Unexpected discovery failure for user %s.", user_id)
        if len(profiles) < page_size:
            break
        offset += page_size
