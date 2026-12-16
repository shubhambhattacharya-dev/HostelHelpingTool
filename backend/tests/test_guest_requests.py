from app.config import settings
from app.models import ReviewItem, Room, Task
from sqlmodel import select


def _disable_live_llms(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "groq_api_key", "")
    monkeypatch.setattr(settings, "openai_api_key", "")


def test_guest_request_creates_task_for_valid_room(client, monkeypatch):
    _disable_live_llms(monkeypatch)
    res = client.post("/api/guest-requests", json={"message": "Room 101 needs extra towels"})
    assert res.status_code == 200
    body = res.json()
    assert body["routed_to_review"] is False
    assert body["room_number"] == "101"
    assert len(body["created_tasks"]) == 1
    assert body["created_tasks"][0]["kind"] == "guest_request"
    assert body["created_tasks"][0]["priority"] == "normal"


def test_guest_request_urgent_leak_sets_urgent_priority(client, monkeypatch):
    _disable_live_llms(monkeypatch)
    res = client.post("/api/guest-requests", json={"message": "Water leak in room 102 urgent!"})
    assert res.status_code == 200
    body = res.json()
    assert body["routed_to_review"] is False
    assert body["created_tasks"][0]["priority"] == "urgent"


def test_guest_request_double_submit_is_idempotent(client, session, monkeypatch):
    _disable_live_llms(monkeypatch)
    first = client.post("/api/guest-requests", json={"message": "Room 101 needs extra towels"})
    second = client.post("/api/guest-requests", json={"message": "Room 101 needs extra towels"})
    assert first.status_code == 200
    assert second.status_code == 200

    open_tasks = session.exec(
        select(Task).where(
            Task.room_number == "101",
            Task.kind == "guest_request",
            Task.status == "open",
        )
    ).all()
    assert len(open_tasks) == 1


def test_guest_request_skip_cleaning_on_occupied_room_sets_flag(client, session, monkeypatch):
    _disable_live_llms(monkeypatch)
    res = client.post("/api/guest-requests", json={"message": "Room 101 do not disturb today"})
    assert res.status_code == 200
    body = res.json()
    assert body["routed_to_review"] is False
    assert body["skip_cleaning_today"] is True

    room = session.exec(select(Room).where(Room.number == "101")).first()
    assert room.skip_cleaning_today is True


def test_guest_request_skip_cleaning_on_dirty_room_routes_to_review(client, monkeypatch):
    _disable_live_llms(monkeypatch)
    # Room 103 is seeded as dirty
    res = client.post("/api/guest-requests", json={"message": "Room 103 skip cleaning today"})
    assert res.status_code == 200
    body = res.json()
    assert body["routed_to_review"] is True
    assert body["skip_cleaning_today"] is False
    assert body["review_item"]["status"] == "pending"
    assert "dirty" in body["reason"].lower()


def test_guest_request_missing_room_routes_to_review_and_dedups(client, session, monkeypatch):
    _disable_live_llms(monkeypatch)
    first = client.post("/api/guest-requests", json={"message": "Please send two extra pillows"})
    second = client.post("/api/guest-requests", json={"message": "Please send two extra pillows"})
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["routed_to_review"] is True
    assert first.json()["review_item"]["id"] == second.json()["review_item"]["id"]

    pending = session.exec(select(ReviewItem).where(ReviewItem.status == "pending")).all()
    assert len(pending) == 1


def test_guest_request_unknown_room_routes_to_review(client, monkeypatch):
    _disable_live_llms(monkeypatch)
    res = client.post("/api/guest-requests", json={"message": "Room 999 needs extra towels"})
    assert res.status_code == 200
    body = res.json()
    assert body["routed_to_review"] is True
    assert body["room_number"] is None


def test_guest_request_blank_message_rejected_422(client):
    res = client.post("/api/guest-requests", json={"message": "   "})
    assert res.status_code == 422
