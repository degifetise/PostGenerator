"""Structured scholarship metadata and the shapes returned for posts."""
from __future__ import annotations

from datetime import date, datetime, time
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class OpportunityMeta(BaseModel):
    """Facts about one opportunity. Every field is optional (None = unknown)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    university: str | None = Field(default=None, max_length=200)
    organization: str | None = Field(default=None, max_length=200)
    country: str | None = Field(default=None, max_length=100)
    scholarship_name: str | None = Field(default=None, max_length=300)
    program_name: str | None = Field(default=None, max_length=300)
    scholarship_type: str | None = Field(default=None, max_length=100)
    duration: str | None = Field(default=None, max_length=100)
    application_link: str | None = Field(default=None, max_length=1000)
    # Deadline as the USER'S LOCAL calendar date / wall-clock time.
    deadline_date: date | None = None
    deadline_time: time | None = None

    @field_validator("*", mode="before")
    @classmethod
    def blank_to_none(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value

    def has_any_value(self) -> bool:
        return any(getattr(self, name) is not None for name in OpportunityMeta.model_fields)


class Extraction(OpportunityMeta):
    """What the AI extracted from the pasted text."""

    missing_info: list[str] = Field(default_factory=list)

    @field_validator("missing_info", mode="before")
    @classmethod
    def none_to_list(cls, value):
        return [] if value is None else value


class CountdownOut(BaseModel):
    status: str  # none | upcoming | due_today | expired
    urgency: str  # none | open | soon15 | soon8 | today | passed
    days_left: int | None = None
    headline: str


class PostOut(BaseModel):
    """A post flattened together with its opportunity metadata."""

    model_config = ConfigDict(extra="ignore")

    id: UUID
    title: str
    content: str
    language: str
    style: str
    template_id: UUID | None = None
    ai_model: str | None = None
    created_at: datetime
    updated_at: datetime
    opportunity_id: UUID | None = None
    university: str | None = None
    organization: str | None = None
    country: str | None = None
    scholarship_name: str | None = None
    program_name: str | None = None
    scholarship_type: str | None = None
    duration: str | None = None
    application_link: str | None = None
    deadline_date: date | None = None
    deadline_at: datetime | None = None
    deadline_has_time: bool | None = False
    source_text: str | None = None
    countdown: CountdownOut | None = None


class PostListOut(BaseModel):
    items: list[PostOut]
    total: int
    page: int
    page_size: int
