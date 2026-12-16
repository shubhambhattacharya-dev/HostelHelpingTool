from __future__ import annotations

from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlmodel import Session, select

from app.database import get_session
from app.models import ReviewItem, Room, Task
from app.schemas import ResolveReviewIn

router = APIRouter(prefix="/api/review-items", tags=["review-items"])

ItemIdParam = Path(..., ge=1, le=2_147_483_647, description="Positive 32-bit review item ID")


@router.get("")
def list_review_items(
    status: Literal["pending", "resolved", "dismissed", "all"] = Query(default="pending"),
    session: Session = Depends(get_session),
) -> list[dict]:
    stmt = select(ReviewItem)
    if status != "all":
        stmt = stmt.where(ReviewItem.status == status)
    items = list(
        session.exec(stmt.order_by(ReviewItem.created_at, ReviewItem.id)).all()
    )
    return [item.model_dump() for item in items]


@router.post("/{item_id}/resolve")
def resolve_review_item(
    payload: ResolveReviewIn,
    item_id: int = ItemIdParam,
    session: Session = Depends(get_session),
) -> dict:
    # 1) Canonical lock order: lock Room first to match rooms/tasks/guest_requests
    room = session.exec(
        select(Room).where(Room.number == payload.room_number).with_for_update()
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    # 2) Lock ReviewItem second
    item = session.exec(
        select(ReviewItem).where(ReviewItem.id == item_id).with_for_update()
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Review item not found")

    if item.status != "pending":
        raise HTTPException(
            status_code=409,
            detail=f"Cannot resolve review item with status '{item.status}'",
        )

    # 3) Clean fallback title if staff did not override it
    task_title = (
        payload.title.strip()[:120]
        if payload.title
        else " ".join(item.raw_message.split())[:120]
    )

    # 4) Avoid duplicate open guest_request task with identical title on the same room
    existing_open = session.exec(
        select(Task).where(
            Task.room_number == room.number,
            Task.kind == "guest_request",
            Task.status == "open",
        )
    ).all()
    already_exists = any(
        t.title.strip().lower() == task_title.lower() for t in existing_open
    )

    if not already_exists:
        session.add(
            Task(
                room_number=room.number,
                title=task_title,
                kind="guest_request",
                priority="normal",
                status="open",
                source_text=item.raw_message,
            )
        )

    item.status = "resolved"
    item.resolved_room_number = room.number
    session.add(item)
    session.commit()
    session.refresh(item)

    return item.model_dump()


@router.post("/{item_id}/dismiss")
def dismiss_review_item(
    item_id: int = ItemIdParam,
    session: Session = Depends(get_session),
) -> dict:
    item = session.exec(
        select(ReviewItem).where(ReviewItem.id == item_id).with_for_update()
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Review item not found")

    if item.status == "resolved":
        raise HTTPException(
            status_code=409,
            detail="Cannot dismiss an already resolved review item",
        )

    # Idempotent: dismissing an already dismissed item is a safe no-op
    if item.status != "dismissed":
        item.status = "dismissed"
        session.add(item)
        session.commit()
        session.refresh(item)

    return item.model_dump()