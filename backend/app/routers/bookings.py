from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.database import get_session
from app.models import BookingEvent, Room, Task, utc_now
from app.schemas import BookingEventIn

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@router.post("/events")
def ingest_booking_event(
    payload: BookingEventIn,
    session: Session = Depends(get_session),
) -> dict:
    # 1) Fast idempotency check by event_id
    existing_event = session.exec(
        select(BookingEvent).where(BookingEvent.event_id == payload.event_id)
    ).first()
    if existing_event:
        return {
            "status": "duplicate",
            "event_id": existing_event.event_id,
            "room_number": existing_event.room_number,
        }

    # 2) Canonical lock order: lock Room first
    room = session.exec(
        select(Room).where(Room.number == payload.room_number).with_for_update()
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    incoming_ts = _as_utc(payload.occurred_at)

    # 3) Out-of-order guard: compare against latest processed event for this room
    latest_event = session.exec(
        select(BookingEvent)
        .where(BookingEvent.room_number == room.number)
        .order_by(BookingEvent.occurred_at.desc(), BookingEvent.id.desc())
    ).first()

    event_row = BookingEvent(
        event_id=payload.event_id,
        room_number=room.number,
        event_type=payload.event_type,
        occurred_at=incoming_ts,
    )
    session.add(event_row)

    if latest_event and incoming_ts < _as_utc(latest_event.occurred_at):
        try:
            session.commit()
        except IntegrityError:
            session.rollback()
            return {
                "status": "duplicate",
                "event_id": payload.event_id,
                "room_number": room.number,
            }
        return {
            "status": "ignored_stale",
            "event_id": payload.event_id,
            "room_number": room.number,
            "room_status": room.status,
        }

    # 4) Apply deterministic state transition
    if payload.event_type == "checked_out":
        room.status = "dirty"
        room.skip_cleaning_today = False
        room.updated_at = utc_now()

        existing_open_cleaning = session.exec(
            select(Task).where(
                Task.room_number == room.number,
                Task.kind == "cleaning",
                Task.status == "open",
            )
        ).first()
        if not existing_open_cleaning:
            session.add(
                Task(
                    room_number=room.number,
                    title=f"Clean room {room.number}",
                    kind="cleaning",
                )
            )
    elif payload.event_type == "checked_in":
        room.status = "occupied"
        room.arriving_today = False
        room.skip_cleaning_today = False
        room.updated_at = utc_now()

    session.add(room)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        return {
            "status": "duplicate",
            "event_id": payload.event_id,
            "room_number": room.number,
        }

    session.refresh(room)
    return {
        "status": "processed",
        "event_id": payload.event_id,
        "room_number": room.number,
        "room_status": room.status,
    }