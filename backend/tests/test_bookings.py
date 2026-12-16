from app.models import Task
from sqlmodel import select


def test_booking_checked_out_makes_room_dirty_and_creates_cleaning_task(client, session):
    res = client.post(
        "/api/bookings/events",
        json={
            "event_id": "evt-co-101",
            "room_number": "101",
            "event_type": "checked_out",
            "occurred_at": "2026-12-16T10:00:00Z",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "processed"
    assert body["room_status"] == "dirty"

    tasks = session.exec(
        select(Task).where(
            Task.room_number == "101",
            Task.kind == "cleaning",
            Task.status == "open",
        )
    ).all()
    assert len(tasks) == 1


def test_booking_duplicate_event_id_is_idempotent(client, session):
    payload = {
        "event_id": "evt-dup-101",
        "room_number": "101",
        "event_type": "checked_out",
        "occurred_at": "2026-12-16T10:00:00Z",
    }
    first = client.post("/api/bookings/events", json=payload)
    second = client.post("/api/bookings/events", json=payload)
    assert first.status_code == 200
    assert first.json()["status"] == "processed"
    assert second.status_code == 200
    assert second.json()["status"] == "duplicate"

    tasks = session.exec(
        select(Task).where(
            Task.room_number == "101",
            Task.kind == "cleaning",
            Task.status == "open",
        )
    ).all()
    assert len(tasks) == 1


def test_booking_out_of_order_stale_event_is_ignored(client):
    # Newer checked_in event arrives first (14:00 UTC)
    newer = client.post(
        "/api/bookings/events",
        json={
            "event_id": "evt-ci-106",
            "room_number": "106",
            "event_type": "checked_in",
            "occurred_at": "2026-12-16T14:00:00Z",
        },
    )
    assert newer.status_code == 200
    assert newer.json()["status"] == "processed"
    assert newer.json()["room_status"] == "occupied"

    # Delayed older checked_out event arrives later (10:00 UTC)
    stale = client.post(
        "/api/bookings/events",
        json={
            "event_id": "evt-co-106-old",
            "room_number": "106",
            "event_type": "checked_out",
            "occurred_at": "2026-12-16T10:00:00Z",
        },
    )
    assert stale.status_code == 200
    assert stale.json()["status"] == "ignored_stale"
    assert stale.json()["room_status"] == "occupied"


def test_booking_unknown_room_returns_404(client):
    res = client.post(
        "/api/bookings/events",
        json={
            "event_id": "evt-999",
            "room_number": "999",
            "event_type": "checked_out",
            "occurred_at": "2026-12-16T10:00:00Z",
        },
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "Room not found"


def test_booking_invalid_event_type_returns_422(client):
    res = client.post(
        "/api/bookings/events",
        json={
            "event_id": "evt-bad",
            "room_number": "101",
            "event_type": "cancelled",
            "occurred_at": "2026-12-16T10:00:00Z",
        },
    )
    assert res.status_code == 422
