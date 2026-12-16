from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.database import get_session
from app.models import ReviewItem, Room, Task, utc_now
from app.schemas import GuestRequestIn, GuestRequestParse
from app.services.parser import default_parser

router = APIRouter(prefix="/api/guest-requests", tags=["guest-requests"])


def _review_reason(parsed: GuestRequestParse) -> str:
    if not parsed.room_number:
        return "Missing or unrecognized room number"
    if not parsed.actions:
        return "No clear housekeeping action detected"
    if parsed.confidence == "low":
        return "Low confidence parse — please verify"
    return "Ambiguous guest request — needs staff review"


def _create_or_reuse_review_item(
    session: Session,
    raw_message: str,
    reason: str,
) -> ReviewItem:
    existing = session.exec(
        select(ReviewItem).where(
            ReviewItem.raw_message == raw_message,
            ReviewItem.status == "pending",
        )
    ).first()
    if existing:
        return existing

    item = ReviewItem(
        raw_message=raw_message,
        reason=reason[:200],
        status="pending",
    )
    session.add(item)
    session.commit()
    session.refresh(item)
    return item


@router.post("")
def submit_guest_request(
    payload: GuestRequestIn,
    session: Session = Depends(get_session),
) -> dict:
    # 1) Read valid room numbers WITHOUT holding any write lock during LLM call
    valid_rooms = list(session.exec(select(Room.number).order_by(Room.number)).all())

    # 2) Run waterfall parser (Gemini -> Groq -> OpenAI -> RuleFallback -> Fail-Closed)
    outcome = default_parser.parse(payload.message, valid_rooms)
    parsed = outcome.parsed

    # 3) Fail-closed routing to human review queue if uncertain / missing room / no actions
    if parsed.needs_review or not parsed.room_number or not parsed.actions:
        reason = _review_reason(parsed)
        review_item = _create_or_reuse_review_item(session, payload.message, reason)
        return {
            "routed_to_review": True,
            "needs_review": True,
            "review_item": review_item.model_dump(),
            "reason": reason,
            "room_number": parsed.room_number,
            "actions": [a.model_dump() for a in parsed.actions],
            "created_tasks": [],
            "skip_cleaning_today": False,
            "parser_provider": outcome.provider,
            "confidence": parsed.confidence,
            "message": "Routed to staff review queue.",
        }

    # 4) Acquire Room lock ONLY for the fast DB write transaction
    room = session.exec(
        select(Room).where(Room.number == parsed.room_number).with_for_update()
    ).first()
    if not room:
        reason = "Room no longer exists"
        review_item = _create_or_reuse_review_item(session, payload.message, reason)
        return {
            "routed_to_review": True,
            "needs_review": True,
            "review_item": review_item.model_dump(),
            "reason": reason,
            "room_number": None,
            "actions": [a.model_dump() for a in parsed.actions],
            "created_tasks": [],
            "skip_cleaning_today": False,
            "parser_provider": outcome.provider,
            "confidence": parsed.confidence,
            "message": "Routed to staff review queue.",
        }

    # 5) Domain guard: skip_cleaning ("DND") is only safe on an occupied room
    has_skip = any(a.kind == "skip_cleaning" for a in parsed.actions)
    if has_skip and room.status != "occupied":
        reason = f"Skip-cleaning requested for {room.status} room {room.number}"
        review_item = _create_or_reuse_review_item(session, payload.message, reason)
        return {
            "routed_to_review": True,
            "needs_review": True,
            "review_item": review_item.model_dump(),
            "reason": reason,
            "room_number": room.number,
            "actions": [a.model_dump() for a in parsed.actions],
            "created_tasks": [],
            "skip_cleaning_today": False,
            "parser_provider": outcome.provider,
            "confidence": parsed.confidence,
            "message": "Routed to staff review queue.",
        }

    # 6) Apply deterministic actions idempotently
    existing_open_tasks = list(
        session.exec(
            select(Task).where(
                Task.room_number == room.number,
                Task.kind == "guest_request",
                Task.status == "open",
            )
        ).all()
    )
    existing_titles = {t.title.strip().lower(): t for t in existing_open_tasks}

    created_tasks: list[Task] = []
    skip_applied = False

    for action in parsed.actions:
        if action.kind == "skip_cleaning":
            room.skip_cleaning_today = True
            room.updated_at = utc_now()
            skip_applied = True
        elif action.kind == "task":
            title_key = action.title.strip().lower()
            if title_key in existing_titles:
                # Idempotent: reuse existing open task; escalate priority if urgent
                existing_task = existing_titles[title_key]
                if action.priority == "urgent" and existing_task.priority != "urgent":
                    existing_task.priority = "urgent"
                    session.add(existing_task)
                created_tasks.append(existing_task)
            else:
                new_task = Task(
                    room_number=room.number,
                    title=action.title.strip()[:200],
                    kind="guest_request",
                    priority=action.priority,
                    status="open",
                    source_text=payload.message,
                )
                session.add(new_task)
                existing_titles[title_key] = new_task
                created_tasks.append(new_task)

    if skip_applied:
        session.add(room)

    session.commit()
    for task in created_tasks:
        session.refresh(task)

    return {
        "routed_to_review": False,
        "needs_review": False,
        "review_item": None,
        "reason": None,
        "room_number": room.number,
        "actions": [a.model_dump() for a in parsed.actions],
        "created_tasks": [t.model_dump() for t in created_tasks],
        "skip_cleaning_today": skip_applied,
        "parser_provider": outcome.provider,
        "confidence": parsed.confidence,
        "message": f"Routed request to room {room.number}.",
    }