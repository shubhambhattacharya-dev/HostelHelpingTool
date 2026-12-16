import os
from sqlalchemy import event, text
from sqlmodel import Session, SQLModel, create_engine, select

from app.models import Room, Task

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./butler.db")
_is_sqlite = DATABASE_URL.startswith("sqlite")
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
)


if _is_sqlite:
    @event.listens_for(engine, "connect")
    def _enable_sqlite_fks(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()


def init_db() -> None:
    SQLModel.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_open_cleaning_per_room "
                "ON task (room_number) WHERE kind = 'cleaning' AND status = 'open'"
            )
        )


def get_session():
    with Session(engine) as session:
        yield session


def seed_rooms(session: Session) -> None:
    if session.exec(select(Room)).first():
        return
    initial = [
        Room(number="101", status="occupied", arriving_today=False),
        Room(number="102", status="occupied", arriving_today=False),
        Room(number="103", status="dirty", arriving_today=True),
        Room(number="104", status="dirty", arriving_today=False),
        Room(number="105", status="occupied", arriving_today=False),
        Room(number="106", status="ready", arriving_today=True),
        Room(number="107", status="ready", arriving_today=False),
        Room(number="108", status="occupied", arriving_today=False),
        Room(number="109", status="dirty", arriving_today=True),
        Room(number="110", status="ready", arriving_today=False),
    ]
    session.add_all(initial)
    session.flush()
    dirty_tasks = [
        Task(room_number=r.number, title=f"Clean room {r.number}", kind="cleaning")
        for r in initial
        if r.status == "dirty"
    ]
    session.add_all(dirty_tasks)
    session.commit()
