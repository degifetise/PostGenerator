"""Default values and allowed choices.

The SQL column defaults in supabase/migrations/..._core_tables.sql mirror these
texts. They are also used as fallbacks when a saved setting is empty.
"""
from __future__ import annotations

LANGUAGES = ("en", "am")  # languages a finished post can have
LANGUAGE_SETTINGS = ("auto", "en", "am")  # what the user can choose in settings
POST_STYLES = ("compact", "standard", "detailed")

DEFAULT_TIMEZONE = "Africa/Addis_Ababa"

DEFAULT_POST_STRUCTURE = (
    "1. Attention-grabbing headline\n"
    "2. University or organization\n"
    "3. Scholarship or program name\n"
    "4. Duration\n"
    "5. Eligibility\n"
    "6. Funding benefits\n"
    "7. Academic requirements\n"
    "8. Important application information\n"
    "9. Deadline\n"
    "10. Official application link\n"
    "11. FREE SCHOLARSHIP UPDATES promotional section\n"
    "12. EAGLE PATHWAY GLOBAL – Dream Big. We Guide You There.\n"
    "13. Relevant hashtags"
)
DEFAULT_WRITING_STYLE = (
    "Professional, warm and motivating. Short sentences that are easy to scan on a phone."
)
DEFAULT_BRAND_FOOTER = (
    "📢 FREE SCHOLARSHIP UPDATES\n"
    "Follow our channel for new scholarships and opportunities.\n\n"
    "🦅 EAGLE PATHWAY GLOBAL – Dream Big. We Guide You There."
)
DEFAULT_HASHTAG_INSTRUCTIONS = (
    "Add 4-8 relevant hashtags at the end (country, university, study level, "
    "#Scholarship, #EaglePathwayGlobal)."
)
DEFAULT_EMOJI_PREFERENCES = (
    "Use relevant emojis for section headings and bullets, at most one per line."
)

# Telegram refuses messages longer than 4096 characters.
TELEGRAM_LIMIT = 4096
