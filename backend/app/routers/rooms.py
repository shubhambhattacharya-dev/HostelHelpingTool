from __future__ import annotations

from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.database import get_session
from app.models import Room, Task, utc_now
from app.schemas import AssignIn

router = APIRouter(prefix="/api/rooms", tags=["rooms"])

RoomNumberParam = Path(
    ...,
    min_length=1,
    max_length=20,
    pattern=r"^[A-Za-z0-9_-]+$",
    description="Alphanumeric room identifier",
)


def _room_with_tasks(room: Room, tasks: list[Task]) -> dict:
    return {
        **room.model_dump(),
        "tasks": [t.model_dump() for t in tasks],
    }


def _get_room_or_404(
    session: Session,
    room_number: str,
    *,
    for_update: bool = False,
) -> Room:
    stmt = select(Room).where(Room.number == room_number)
    if for_update:
        # Enforces row-level lock on Postgres; safely ignored on SQLite
        stmt = stmt.with_for_update()
    room = session.exec(stmt).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


def _get_room_tasks(session: Session, room_number: str) -> list[Task]:
    return list(
        session.exec(
            select(Task)
            .where(Task.room_number == room_number)
            .order_by(Task.created_at, Task.id)
        ).all()
    )


@router.get("")
def list_rooms(session: Session = Depends(get_session)) -> list[dict]:
    rooms = list(session.exec(select(Room).order_by(Room.number)).all())
    all_tasks = list(
        session.exec(select(Task).order_by(Task.created_at, Task.id)).all()
    )

    tasks_by_room: dict[str, list[Task]] = defaultdict(list)
    for task in all_tasks:
        tasks_by_room[task.room_number].append(task)

    return [_room_with_tasks(room, tasks_by_room[room.number]) for room in rooms]


@router.post("/{room_number}/checkout")
def checkout_room(
    room_number: str = RoomNumberParam,
    session: Session = Depends(get_session),
) -> dict:
    room = _get_room_or_404(session, room_number, for_update=True)

    # Guard invalid state transition: cannot check out an already ready/vacant room
    if room.status == "ready":
        raise HTTPException(
            status_code=409,
            detail="Cannot check out a room that is already ready",
        )

    room.status = "dirty"
    room.skip_cleaning_today = False
    room.updated_at = utc_now()

    existing_open_cleaning = session.exec(
        select(Task).where(
            Task.room_number == room_number,
            Task.kind == "cleaning",
            Task.status == "open",
        )
    ).first()

    if not existing_open_cleaning:
        session.add(
            Task(
                room_number=room_number,
                title=f"Clean room {room_number}",
                kind="cleaning",
            )
        )

    session.add(room)
    try:
        session.commit()
    except IntegrityError:
        # Concurrent checkout won the partial unique index race — treat as idempotent
        session.rollback()
        room = _get_room_or_404(session, room_number)

    session.refresh(room)
    return _room_with_tasks(room, _get_room_tasks(session, room_number))


@router.post("/{room_number}/assign")
def assign_cleaner(
    payload: AssignIn,
    room_number: str = RoomNumberParam,
    session: Session = Depends(get_session),
) -> dict:
    room = _get_room_or_404(session, room_number, for_update=True)
    room.assigned_cleaner = payload.cleaner
    room.updated_at = utc_now()

    session.add(room)
    session.commit()
    session.refresh(room)

    return _room_with_tasks(room, _get_room_tasks(session, room_number))
