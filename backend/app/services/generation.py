"""The main workflow: source text -> metadata -> countdown -> Telegram post.

Steps
  1. Load the user's SAVED settings and template (read-only here).
  2. Extract structured metadata with Gemini (unless the caller supplied it).
  3. Calculate the countdown headline in PYTHON from the real deadline.
  4. Ask Gemini to write the post using saved settings + this request's
     temporary instruction. Nothing is written back to the settings.
  5. Record the generation in generation_history.
"""
from __future__ import annotations

import logging
from dataclasses import asdict
from typing import Any

from app.core.errors import AppError
from app.models.defaults import DEFAULT_TIMEZONE
from app.schemas.opportunity import CountdownOut, OpportunityMeta
from app.schemas.posts import GenerateRequest, GenerateResponse
from app.services import gemini
from app.services.opportunities import countdown_for_meta
from app.services.prompts import (
    build_extraction_prompt,
    build_generation_prompt,
    derive_title,
    detect_language,
    parse_extraction,
    strip_code_fences,
)
from app.services.settings_service import get_or_create_settings, load_template
from app.services.timeutils import local_today

log = logging.getLogger(__name__)


async def extract_metadata(source_text: str, today) -> tuple[OpportunityMeta, list[str]]:
    system, user = build_extraction_prompt(source_text, today)
    raw = await gemini.generate_text(system, user, json_mode=True, temperature=0.0)
    extraction = parse_extraction(raw)
    missing = list(extraction.missing_info)
    meta = OpportunityMeta(**extraction.model_dump(exclude={"missing_info"}))
    return meta, missing


async def generate_post(
    db: Any,
    user_id: str,
    req: GenerateRequest,
    *,
    model_name: str,
    post_id=None,
) -> GenerateResponse:
    settings = await get_or_create_settings(db, user_id)  # read-only: never modified below
    template = await load_template(db, req.template_id, user_id)
    tz_name = settings.get("timezone") or DEFAULT_TIMEZONE
    today = local_today(tz_name)
    warnings: list[str] = []
    missing: list[str] = []

    if req.metadata is not None:
        meta = req.metadata
    else:
        try:
            meta, missing = await extract_metadata(req.source_text, today)
        except AppError:
            raise
        if meta.deadline_date is None:
            warnings.append("No deadline was found, so no countdown headline was used. You can add one below.")

    countdown = countdown_for_meta(meta, tz_name)
    language_setting = req.language or settings.get("preferred_language") or "auto"
    style = req.style or settings.get("default_post_style") or "standard"

    system, user = build_generation_prompt(
        settings=settings,
        template=template,
        temporary_instruction=req.temporary_instruction,
        language_setting=language_setting,
        style=style,
        meta=meta,
        countdown=countdown,
        source_text=req.source_text,
        today=today,
        tz_name=tz_name,
    )
    temperature = float(settings.get("temperature") if settings.get("temperature") is not None else 0.4)
    raw = await gemini.generate_text(system, user, temperature=temperature)
    content = strip_code_fences(raw)
    if not content:
        raise AppError("The AI returned an empty post. Please try again.", 502)

    language = detect_language(content)
    title = derive_title(meta, content)
    if len(content) > 4096:
        warnings.append("This post is longer than Telegram's 4096-character limit. Try the Compact style.")

    history_id = None
    try:
        row = await db.insert(
            "generation_history",
            {
                "user_id": user_id,
                "post_id": str(post_id) if post_id else None,
                "source_text": req.source_text,
                "output_text": content,
                "language": language,
                "ai_model": model_name,
                "instructions_used": {
                    "temporary_instruction": req.temporary_instruction,
                    "template": template.get("name") if template else None,
                    "language_setting": language_setting,
                    "style": style,
                    "saved_defaults": {
                        "writing_style": settings.get("writing_style"),
                        "hashtag_instructions": settings.get("hashtag_instructions"),
                        "brand_footer_enabled": settings.get("brand_footer_enabled"),
                        "use_emojis": settings.get("use_emojis"),
                        "custom_instructions": settings.get("custom_instructions"),
                    },
                },
            },
        )
        history_id = row.get("id")
    except AppError:
        log.exception("Could not write generation history")  # never block the post itself

    return GenerateResponse(
        content=content,
        title=title,
        metadata=meta,
        countdown=CountdownOut(**asdict(countdown)),
        language=language,
        style=style,
        ai_model=model_name,
        template_id=template.get("id") if template else None,
        history_id=history_id,
        missing_info=missing,
        warnings=warnings,
    )
