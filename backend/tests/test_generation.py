"""Generation workflow tests using a fake database and a fake Gemini."""
import asyncio

from app.schemas.posts import GenerateRequest
from app.services import generation, gemini

SOURCE = "Fully funded Masters scholarship at Uni X in Japan. Deadline 31 December 2026. Apply at https://uni.example/apply"

SETTINGS_ROW = {
    "user_id": "u1", "preferred_language": "en", "timezone": "Africa/Addis_Ababa",
    "default_post_style": "standard", "use_emojis": True, "emoji_preferences": "x",
    "brand_footer_enabled": True, "brand_footer": "FOOTER", "hashtag_instructions": "tags",
    "writing_style": "SAVED-DEFAULT-STYLE", "post_structure": "structure", "custom_instructions": "",
    "temperature": 0.4, "auto_generate": True,
}


class FakeDB:
    def __init__(self):
        self.writes = []

    async def select_one(self, table, params=None):
        if table == "user_settings":
            return dict(SETTINGS_ROW)
        return None

    async def insert(self, table, row):
        self.writes.append((table, row))
        return {"id": "11111111-1111-1111-1111-111111111111", **row}

    async def update(self, table, params, values):  # must never be used for settings
        self.writes.append((table + ":update", values))
        return []


class FakeGemini:
    def __init__(self):
        self.calls = []

    async def __call__(self, system, user, *, json_mode=False, temperature=0.4):
        self.calls.append({"system": system, "user": user, "json": json_mode})
        if json_mode:
            return '{"university": "Uni X", "country": "Japan", "scholarship_type": "Fully Funded", "deadline_date": "2027-01-31", "application_link": "https://uni.example/apply"}'
        return "🎓 Great scholarship post\nhttps://uni.example/apply"


def run(db, fake, **kw):
    req = GenerateRequest(source_text=SOURCE, **kw)
    return asyncio.run(generation.generate_post(db, "u1", req, model_name="test-model"))


def test_temporary_instruction_is_not_saved_and_next_run_uses_defaults(monkeypatch):
    fake = FakeGemini()
    monkeypatch.setattr(gemini, "generate_text", fake)
    db = FakeDB()

    first = run(db, fake, temporary_instruction="Write in Amharic and make it shorter.")
    writer_prompt = fake.calls[-1]["system"]
    assert "Write in Amharic and make it shorter." in writer_prompt
    assert "SAVED-DEFAULT-STYLE" in writer_prompt  # saved defaults still applied

    second = run(db, fake)
    assert "Write in Amharic and make it shorter." not in fake.calls[-1]["system"]

    # Only generation_history rows were written - the settings were never touched.
    assert {t for t, _ in db.writes} == {"generation_history"}
    assert first.history_id and second.ai_model == "test-model"


def test_countdown_comes_from_python_not_from_gemini(monkeypatch):
    fake = FakeGemini()
    monkeypatch.setattr(gemini, "generate_text", fake)
    result = run(FakeDB(), fake)
    assert result.metadata.deadline_date.isoformat() == "2027-01-31"
    assert result.countdown.headline in {"APPLICATIONS OPEN!", "LESS THAN 15 DAYS LEFT!", "LESS THAN 8 DAYS LEFT!", "DEADLINE TODAY!", "APPLICATION DEADLINE HAS PASSED!"}
    assert result.countdown.headline in fake.calls[-1]["user"]


def test_supplied_metadata_skips_extraction(monkeypatch):
    from app.schemas.opportunity import OpportunityMeta

    fake = FakeGemini()
    monkeypatch.setattr(gemini, "generate_text", fake)
    run(FakeDB(), fake, metadata=OpportunityMeta(university="Edited Uni"))
    assert [c["json"] for c in fake.calls] == [False]  # only the writing call
    assert "Edited Uni" in fake.calls[0]["user"]


def test_short_input_is_rejected_before_calling_ai():
    import pytest
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        GenerateRequest(source_text="too short")
