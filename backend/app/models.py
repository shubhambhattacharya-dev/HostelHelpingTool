from __future__ import annotations

from datetime import datetime, timezone
from sqlmodel import Field, SQLModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Room(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    number: str = Field(unique=True, index=True, max_length=20)
    status: str = Field(default="ready", max_length=20)  # "occupied" | "dirty" | "ready"
    assigned_cleaner: str | None = Field(default=None, max_length=60)
    skip_cleaning_today: bool = False
    arriving_today: bool = False
    updated_at: datetime = Field(default_factory=utc_now)


class Task(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    room_number: str = Field(foreign_key="room.number", index=True, max_length=20)
    title: str = Field(max_length=200)
    kind: str = Field(default="cleaning", max_length=30)  # "cleaning" | "guest_request"
    priority: str = Field(default="normal", max_length=20)  # "normal" | "urgent"
    status: str = Field(default="open", max_length=20)  # "open" | "done"
    source_text: str | None = Field(default=None, max_length=2000)
    created_at: datetime = Field(default_factory=utc_now)
    completed_at: datetime | None = None


class ReviewItem(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    raw_message: str = Field(max_length=2000)
    reason: str = Field(max_length=200)
    status: str = Field(default="pending", max_length=20)  # "pending" | "resolved" | "dismissed"
    resolved_room_number: str | None = Field(default=None, max_length=20)
    created_at: datetime = Field(default_factory=utc_now)


class BookingEvent(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    event_id: str = Field(unique=True, index=True, max_length=100)
    room_number: str = Field(index=True, max_length=20)
    event_type: str = Field(max_length=30)
    occurred_at: datetime
    processed_at: datetime = Field(default_factory=utc_now)
