from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlmodel import Session, select

from app.database import get_session
from app.models import Room, Task, utc_now

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

TaskIdParam = Path(..., ge=1, le=2_147_483_647, description="Positive 32-bit task ID")


def _get_room_tasks(session: Session, room_number: str) -> list[Task]:
    return list(
        session.exec(
            select(Task)
            .where(Task.room_number == room_number)
            .order_by(Task.created_at, Task.id)
        ).all()
    )


def _room_with_tasks(room: Room, tasks: list[Task]) -> dict:
    return {
        **room.model_dump(),
        "tasks": [t.model_dump() for t in tasks],
    }


@router.post("/{task_id}/complete")
def complete_task(
    task_id: int = TaskIdParam,
    session: Session = Depends(get_session),
) -> dict:
    task = session.get(Task, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Canonical lock order (Room -> Task) matches rooms.py to prevent deadlocks on Postgres
    room = session.exec(
        select(Room).where(Room.number == task.room_number).with_for_update()
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    task = session.exec(
        select(Task).where(Task.id == task_id).with_for_update()
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Strict idempotency: replaying an already-done task is a pure no-op
    if task.status != "done":
        if task.kind == "cleaning" and room.status == "dirty":
            unresolved_urgent_task = session.exec(
                select(Task).where(
                    Task.room_number == room.number,
                    Task.kind == "guest_request",
                    Task.priority == "urgent",
                    Task.status == "open",
                )
            ).first()
            if unresolved_urgent_task:
                raise HTTPException(
                    status_code=409,
                    detail="Resolve urgent guest tasks before marking the room ready",
                )

        task.status = "done"
        task.completed_at = utc_now()
        session.add(task)
        session.flush()

        if task.kind == "cleaning" and room.status == "dirty":
            remaining_open_cleaning = session.exec(
                select(Task).where(
                    Task.room_number == room.number,
                    Task.kind == "cleaning",
                    Task.status == "open",
                )
            ).first()
            if not remaining_open_cleaning:
                room.status = "ready"
                room.updated_at = utc_now()
                session.add(room)

        session.commit()
        session.refresh(task)
        session.refresh(room)

    return {
        "task": task.model_dump(),
        "room": _room_with_tasks(room, _get_room_tasks(session, room.number)),
    }
