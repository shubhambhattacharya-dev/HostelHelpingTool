from __future__ import annotations

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class _CleanInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class AssignIn(_CleanInput):
    cleaner: str = Field(min_length=1, max_length=60)


class GuestRequestIn(_CleanInput):
    message: str = Field(min_length=1, max_length=1000)


class GuestAction(BaseModel):
    kind: Literal["task", "skip_cleaning"]
    title: str = Field(min_length=1, max_length=120)
    priority: Literal["normal", "urgent"] = "normal"


class GuestRequestParse(BaseModel):
    room_number: str | None = None
    confidence: Literal["high", "medium", "low"] = "low"
    needs_review: bool = True
    actions: list[GuestAction] = Field(default_factory=list, max_length=10)


class ResolveReviewIn(_CleanInput):
    room_number: str = Field(min_length=1, max_length=20)
    title: str | None = Field(default=None, min_length=1, max_length=120)


class BookingEventIn(_CleanInput):
    event_id: str = Field(min_length=1, max_length=100)
    room_number: str = Field(min_length=1, max_length=20)
    event_type: Literal["checked_out", "checked_in"]
    occurred_at: datetime

