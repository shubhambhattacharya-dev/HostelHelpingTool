from app.models import Task


def test_complete_task_returns_room_with_nested_tasks(client):
    checkout = client.post("/api/rooms/101/checkout").json()
    task_id = checkout["tasks"][0]["id"]

    res = client.post(f"/api/tasks/{task_id}/complete")
    assert res.status_code == 200
    body = res.json()
    assert body["task"]["status"] == "done"
    assert body["task"]["completed_at"] is not None
    assert body["room"]["status"] == "ready"
    assert isinstance(body["room"]["tasks"], list)
    assert body["room"]["tasks"][0]["status"] == "done"


def test_double_complete_is_strict_noop(client):
    checkout = client.post("/api/rooms/101/checkout").json()
    task_id = checkout["tasks"][0]["id"]

    first = client.post(f"/api/tasks/{task_id}/complete").json()
    second = client.post(f"/api/tasks/{task_id}/complete").json()
    assert second["task"]["completed_at"] == first["task"]["completed_at"]
    assert second["room"]["status"] == "ready"


def test_completing_guest_request_does_not_flip_occupied_room_to_ready(client, session):
    guest_task = Task(
        room_number="102",
        title="Extra towels",
        kind="guest_request",
        priority="normal",
    )
    session.add(guest_task)
    session.commit()
    session.refresh(guest_task)

    res = client.post(f"/api/tasks/{guest_task.id}/complete")
    assert res.status_code == 200
    body = res.json()
    assert body["task"]["status"] == "done"
    assert body["room"]["status"] == "occupied"


def test_complete_unknown_task_returns_404(client):
    res = client.post("/api/tasks/99999/complete")
    assert res.status_code == 404
    assert res.json()["detail"] == "Task not found"


def test_complete_invalid_or_overflow_task_id_returns_422(client):
    assert client.post("/api/tasks/0/complete").status_code == 422
    assert client.post("/api/tasks/999999999999999999999/complete").status_code == 422
