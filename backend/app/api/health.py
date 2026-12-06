from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict:
    """Open this in the browser (http://localhost:8000/api/health) to check your setup."""
    s = get_settings()
    return {
        "status": "ok",
        "supabase_configured": s.supabase_configured,
        "gemini_configured": s.gemini_configured,
        "gemini_model": s.gemini_model,
    }
