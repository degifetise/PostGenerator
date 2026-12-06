"""Schemas for user settings, templates and profile."""
from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.services.timeutils import is_valid_timezone


class SettingsOut(BaseModel):
    model_config = ConfigDict(extra="ignore")

    preferred_language: Literal["auto", "en", "am"]
    timezone: str
    default_post_style: Literal["compact", "standard", "detailed"]
    use_emojis: bool
    emoji_preferences: str
    brand_footer_enabled: bool
    brand_footer: str
    hashtag_instructions: str
    writing_style: str
    post_structure: str
    custom_instructions: str
    temperature: float
    auto_generate: bool
    updated_at: datetime | None = None


class SettingsUpdate(BaseModel):
    """Only the fields that are sent are changed."""

    preferred_language: Literal["auto", "en", "am"] | None = None
    timezone: str | None = Field(default=None, max_length=64)
    default_post_style: Literal["compact", "standard", "detailed"] | None = None
    use_emojis: bool | None = None
    emoji_preferences: str | None = Field(default=None, max_length=1000)
    brand_footer_enabled: bool | None = None
    brand_footer: str | None = Field(default=None, max_length=2000)
    hashtag_instructions: str | None = Field(default=None, max_length=1000)
    writing_style: str | None = Field(default=None, max_length=2000)
    post_structure: str | None = Field(default=None, max_length=4000)
    custom_instructions: str | None = Field(default=None, max_length=4000)
    temperature: float | None = Field(default=None, ge=0, le=1)
    auto_generate: bool | None = None

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str | None) -> str | None:
        if value is not None and not is_valid_timezone(value):
            raise ValueError("Unknown time zone")
        return value


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
    post_structure: str | None = Field(default=None, max_length=4000)
    writing_style: str | None = Field(default=None, max_length=2000)
    instructions: str | None = Field(default=None, max_length=4000)
    is_default: bool = False

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name is required")
        return value


class TemplateOut(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    name: str
    description: str | None = None
    post_structure: str | None = None
    writing_style: str | None = None
    instructions: str | None = None
    is_default: bool
    created_at: datetime
    updated_at: datetime


class ProfileOut(BaseModel):
    id: UUID
    email: str | None = None
    full_name: str | None = None
    created_at: datetime | None = None


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
