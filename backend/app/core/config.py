"""Application configuration, read from environment variables / .env files."""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _strip_wrapping_quotes(value: str) -> str:
    value = value.strip()
    while len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
        value = value[1:-1].strip()
    return value


# load_dotenv never overwrites variables that already exist, so the first file
# loaded wins: backend/.env, then a root-level .env as a fallback.
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(BACKEND_DIR.parent / ".env")


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    gemini_api_key: str
    gemini_model: str
    cron_secret: str
    resend_api_key: str
    admin_email: str
    resend_from_email: str
    cors_origins: list[str]
    max_source_chars: int = 20_000
    max_instruction_chars: int = 1_000
    min_source_chars: int = 30
    gemini_timeout_seconds: int = 90

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key)

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def supabase_admin_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key)


@lru_cache
def get_settings() -> Settings:
    origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return Settings(
        supabase_url=os.getenv("SUPABASE_URL", "").strip().rstrip("/"),
        supabase_anon_key=os.getenv("SUPABASE_ANON_KEY", "").strip(),
        supabase_service_role_key=_strip_wrapping_quotes(
            os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
        ),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "").strip() or "gemini-3.5-flash-lite",
        cron_secret=os.getenv("CRON_SECRET", "").strip(),
        resend_api_key=os.getenv("RESEND_API_KEY", "").strip(),
        admin_email=os.getenv("ADMIN_EMAIL", "").strip(),
        resend_from_email=os.getenv("RESEND_FROM_EMAIL", "").strip()
        or "Eagle AI Post Studio <onboarding@resend.dev>",
        cors_origins=[o.strip() for o in origins.split(",") if o.strip()],
    )
