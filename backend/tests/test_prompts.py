import copy
from datetime import date, time

from app.schemas.opportunity import OpportunityMeta
from app.services.deadlines import NO_DEADLINE, compute_countdown
from app.services.prompts import (
    build_generation_prompt,
    derive_title,
    detect_language,
    format_deadline,
    parse_extraction,
    strip_code_fences,
)

SETTINGS = {
    "writing_style": "SAVED-STYLE-MARKER",
    "post_structure": "SAVED-STRUCTURE-MARKER",
    "hashtag_instructions": "SAVED-HASHTAG-MARKER",
    "use_emojis": True,
    "emoji_preferences": "emoji pref",
    "brand_footer_enabled": True,
    "brand_footer": "BRAND-FOOTER-MARKER",
    "custom_instructions": "",
}


def build(**overrides):
    args = dict(
        settings=SETTINGS,
        template=None,
        temporary_instruction=None,
        language_setting="auto",
        style="standard",
        meta=OpportunityMeta(university="Uni X", country="Japan"),
        countdown=NO_DEADLINE,
        source_text="Some scholarship text that is long enough to count as real input.",
        today=date(2026, 12, 6),
        tz_name="Africa/Addis_Ababa",
    )
    args.update(overrides)
    return build_generation_prompt(**args)


def test_saved_defaults_are_applied():
    system, _ = build()
    for marker in ("SAVED-STYLE-MARKER", "SAVED-STRUCTURE-MARKER", "SAVED-HASHTAG-MARKER", "BRAND-FOOTER-MARKER"):
        assert marker in system


def test_temporary_instruction_is_included_and_does_not_change_settings():
    before = copy.deepcopy(SETTINGS)
    system, _ = build(temporary_instruction="Make this post shorter.")
    assert "Make this post shorter." in system
    assert SETTINGS == before  # nothing was modified


def test_next_generation_returns_to_defaults():
    build(temporary_instruction="Write in Amharic.")
    system, _ = build()
    assert "Write in Amharic." not in system
    assert "SAVED-STYLE-MARKER" in system


def test_language_rules():
    assert "Amharic" in build(language_setting="am")[0]
    assert "clear, professional English" in build(language_setting="en")[0]
    assert "Decide from the instructions" in build(language_setting="auto")[0]


def test_footer_can_be_disabled_and_emojis_off():
    system, _ = build(settings={**SETTINGS, "brand_footer_enabled": False, "use_emojis": False})
    assert "BRAND-FOOTER-MARKER" not in system
    assert "Do not use any emojis" in system


def test_template_overrides_saved_structure_but_not_accuracy_rules():
    template = {"name": "T1", "post_structure": "TEMPLATE-STRUCTURE", "instructions": "tpl-extra"}
    system, _ = build(template=template)
    assert "TEMPLATE-STRUCTURE" in system and "SAVED-STRUCTURE-MARKER" not in system
    assert "Never invent" in system


def test_user_message_contains_real_countdown_and_source():
    meta = OpportunityMeta(deadline_date=date(2026, 12, 13), deadline_time=time(23, 59))
    cd = compute_countdown(date(2026, 12, 13), None, False, "Africa/Addis_Ababa")
    _, user = build(meta=meta, countdown=cd)
    assert "LESS THAN 8 DAYS LEFT!" in user and "13 December 2026, 23:59" in user
    assert "Some scholarship text" in user


def test_no_deadline_message_does_not_invent_one():
    _, user = build()
    assert "DEADLINE: none provided" in user


def test_format_deadline():
    assert format_deadline(OpportunityMeta(), "UTC") is None


def test_parse_extraction_handles_fences_and_bad_values():
    raw = '```json\n{"university": "MIT", "deadline_date": "not-a-date", "missing_info": ["eligibility"], "extra": 1}\n```'
    result = parse_extraction(raw)
    assert result.university == "MIT"
    assert result.deadline_date is None
    assert "eligibility" in result.missing_info
    assert any("deadline date" in m for m in result.missing_info)


def test_parse_extraction_garbage_never_raises():
    assert parse_extraction("totally not json").has_any_value() is False
    assert parse_extraction("").has_any_value() is False


def test_parse_extraction_valid_deadline():
    result = parse_extraction('{"deadline_date": "2027-01-31", "deadline_time": "23:59"}')
    assert result.deadline_date == date(2027, 1, 31) and result.deadline_time == time(23, 59)


def test_detect_language():
    assert detect_language("ነፃ የትምህርት ዕድል! Apply at https://example.org") == "am"
    assert detect_language("Free scholarship for African students") == "en"
    assert detect_language("") == "en"


def test_strip_code_fences_and_title():
    assert strip_code_fences("```text\nHello\n```") == "Hello"
    assert derive_title(OpportunityMeta(scholarship_name="Global Scholars", university="Uni X"), "x") == "Global Scholars - Uni X"
    assert derive_title(OpportunityMeta(), "\n━━━━\nFirst line here\nmore") == "First line here"
