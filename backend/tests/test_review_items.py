from app.config import settings
from app.models import Task
from sqlmodel import select


def _seed_pending_review(client, monkeypatch, message="Need two extra pillows please"):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "groq_api_key", "")
    monkeypatch.setattr(settings, "openai_api_key", "")
    res = client.post("/api/guest-requests", json={"message": message})
    assert res.status_code == 200
    assert res.json()["routed_to_review"] is True
    return res.json()["review_item"]


def test_list_review_items_returns_pending_only_by_default(client, monkeypatch):
    item = _seed_pending_review(client, monkeypatch)
    res = client.get("/api/review-items")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 1
    assert items[0]["id"] == item["id"]
    assert items[0]["status"] == "pending"


def test_resolve_review_item_creates_task_and_marks_resolved(client, session, monkeypatch):
    item = _seed_pending_review(client, monkeypatch)
    res = client.post(
        f"/api/review-items/{item['id']}/resolve",
        json={"room_number": "101", "title": "Deliver 2 extra pillows"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "resolved"
    assert body["resolved_room_number"] == "101"

    tasks = session.exec(
        select(Task).where(Task.room_number == "101", Task.kind == "guest_request")
    ).all()
    assert len(tasks) == 1
    assert tasks[0].title == "Deliver 2 extra pillows"

    # Default GET /api/review-items now excludes resolved item
    assert client.get("/api/review-items").json() == []


def test_resolve_twice_returns_409_and_does_not_duplicate_task(client, session, monkeypatch):
    item = _seed_pending_review(client, monkeypatch)
    first = client.post(
        f"/api/review-items/{item['id']}/resolve",
        json={"room_number": "101"},
    )
    assert first.status_code == 200

    second = client.post(
        f"/api/review-items/{item['id']}/resolve",
        json={"room_number": "101"},
    )
    assert second.status_code == 409

    tasks = session.exec(
        select(Task).where(Task.room_number == "101", Task.kind == "guest_request")
    ).all()
    assert len(tasks) == 1


def test_resolve_unknown_room_returns_404(client, monkeypatch):
    item = _seed_pending_review(client, monkeypatch)
    res = client.post(
        f"/api/review-items/{item['id']}/resolve",
        json={"room_number": "999"},
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "Room not found"


def test_dismiss_review_item_is_idempotent_and_blocks_resolve(client, monkeypatch):
    item = _seed_pending_review(client, monkeypatch)
    first = client.post(f"/api/review-items/{item['id']}/dismiss")
    assert first.status_code == 200
    assert first.json()["status"] == "dismissed"

    second = client.post(f"/api/review-items/{item['id']}/dismiss")
    assert second.status_code == 200
    assert second.json()["status"] == "dismissed"

    cannot_resolve = client.post(
        f"/api/review-items/{item['id']}/resolve",
        json={"room_number": "101"},
    )
    assert cannot_resolve.status_code == 409


def test_dismiss_after_resolve_returns_409(client, monkeypatch):
    item = _seed_pending_review(client, monkeypatch)
    assert client.post(
        f"/api/review-items/{item['id']}/resolve",
        json={"room_number": "101"},
    ).status_code == 200

    res = client.post(f"/api/review-items/{item['id']}/dismiss")
    assert res.status_code == 409


def test_review_item_invalid_or_overflow_id_returns_422(client):
    assert client.post("/api/review-items/0/dismiss").status_code == 422
    assert client.post("/api/review-items/999999999999999999999/dismiss").status_code == 422
