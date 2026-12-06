"""Schemas for generating, saving and listing posts."""
from __future__ import annotations

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.opportunity import CountdownOut, OpportunityMeta

MAX_SOURCE = 20_000
MAX_INSTRUCTION = 1_000
MIN_SOURCE = 30


class GenerateRequest(BaseModel):
    source_text: str = Field(max_length=MAX_SOURCE)
    # One-off instruction. It is used for this request only and is never saved.
    temporary_instruction: str | None = Field(default=None, max_length=MAX_INSTRUCTION)
    template_id: UUID | None = None
    # None = use the saved setting.
    language: Literal["auto", "en", "am"] | None = None
    style: Literal["compact", "standard", "detailed"] | None = None
    # When given, the AI does not re-extract the metadata (the user's edits win).
    metadata: OpportunityMeta | None = None
    post_id: UUID | None = None

    @field_validator("source_text")
    @classmethod
    def not_incomplete(cls, value: str) -> str:
        value = value.strip()
        if len(value) < MIN_SOURCE:
            raise ValueError(f"Please paste at least {MIN_SOURCE} characters of scholarship information.")
        return value

    @field_validator("temporary_instruction")
    @classmethod
    def blank_instruction(cls, value: str | None) -> str | None:
        return value.strip() or None if value else None


class RegenerateRequest(BaseModel):
    temporary_instruction: str | None = Field(default=None, max_length=MAX_INSTRUCTION)
    template_id: UUID | None = None
    language: Literal["auto", "en", "am"] | None = None
    style: Literal["compact", "standard", "detailed"] | None = None


class GenerateResponse(BaseModel):
    content: str
    title: str
    metadata: OpportunityMeta
    countdown: CountdownOut
    language: Literal["en", "am"]
    style: Literal["compact", "standard", "detailed"]
    ai_model: str
    template_id: UUID | None = None
    history_id: UUID | None = None
    missing_info: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class PostCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    content: str = Field(min_length=1, max_length=20_000)
    source_text: str | None = Field(default=None, max_length=MAX_SOURCE)
    language: Literal["en", "am"] = "en"
    style: Literal["compact", "standard", "detailed"] = "standard"
    template_id: UUID | None = None
    ai_model: str | None = Field(default=None, max_length=100)
    history_id: UUID | None = None
    metadata: OpportunityMeta = Field(default_factory=OpportunityMeta)


class PostUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    content: str | None = Field(default=None, min_length=1, max_length=20_000)
    language: Literal["en", "am"] | None = None
    style: Literal["compact", "standard", "detailed"] | None = None
    # When present, REPLACES the stored metadata (null fields clear values).
    metadata: OpportunityMeta | None = None


class FacetsOut(BaseModel):
    universities: list[str]
    countries: list[str]
    scholarship_types: list[str]


class HistoryOut(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    post_id: UUID | None = None
    source_text: str
    output_text: str
    instructions_used: dict = Field(default_factory=dict)
    language: str
    ai_model: str | None = None
    created_at: datetime


class HistoryListOut(BaseModel):
    items: list[HistoryOut]
    total: int
    page: int
    page_size: int


class DeadlineItem(BaseModel):
    opportunity_id: UUID
    university: str | None = None
    scholarship_name: str | None = None
    program_name: str | None = None
    country: str | None = None
    deadline_date: date | None = None
    deadline_at: datetime | None = None
    deadline_has_time: bool = False
    countdown: CountdownOut
    post_id: UUID | None = None
    post_title: str | None = None


class DeadlinesOut(BaseModel):
    items: list[DeadlineItem]
    counts: dict[str, int]


class ActivityItem(BaseModel):
    kind: Literal["generated", "saved", "updated"]
    title: str
    at: datetime
    post_id: UUID | None = None


class DashboardOut(BaseModel):
    total_posts: int
    posts_this_month: int
    upcoming_count: int
    expired_count: int
    recent_posts: list[dict]
    upcoming_deadlines: list[DeadlineItem]
    recent_activity: list[ActivityItem]
