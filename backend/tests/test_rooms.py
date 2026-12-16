def test_seed_rooms_returns_10_rooms(client):
    res = client.get("/api/rooms")
    assert res.status_code == 200
    rooms = res.json()
    assert len(rooms) == 10
    numbers = {r["number"] for r in rooms}
    assert {"101", "102", "103"}.issubset(numbers)


def test_checkout_makes_dirty_and_creates_one_cleaning_task(client):
    res = client.post("/api/rooms/101/checkout")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "dirty"
    cleaning = [t for t in data["tasks"] if t["kind"] == "cleaning"]
    assert len(cleaning) == 1


def test_double_checkout_does_not_duplicate_task(client):
    client.post("/api/rooms/101/checkout")
    res = client.post("/api/rooms/101/checkout")
    assert res.status_code == 200
    cleaning = [t for t in res.json()["tasks"] if t["kind"] == "cleaning"]
    assert len(cleaning) == 1


def test_completing_cleaning_task_makes_ready(client):
    checkout = client.post("/api/rooms/101/checkout").json()
    task_id = checkout["tasks"][0]["id"]
    res = client.post(f"/api/tasks/{task_id}/complete")
    assert res.status_code == 200
    assert res.json()["task"]["status"] == "done"
    assert res.json()["room"]["status"] == "ready"


def test_checkout_unknown_room_returns_404(client):
    res = client.post("/api/rooms/999/checkout")
    assert res.status_code == 404


def test_assign_cleaner_and_reject_blank(client):
    ok = client.post("/api/rooms/101/assign", json={"cleaner": "Maya"})
    assert ok.status_code == 200
    assert ok.json()["assigned_cleaner"] == "Maya"

    bad = client.post("/api/rooms/101/assign", json={"cleaner": "   "})
    assert bad.status_code == 422


def test_list_rooms_includes_nested_tasks_for_dirty_rooms(client):
    res = client.get("/api/rooms")
    assert res.status_code == 200
    rooms = {r["number"]: r for r in res.json()}
    for number in ("103", "104", "109"):
        assert rooms[number]["status"] == "dirty"
        assert len(rooms[number]["tasks"]) == 1
        assert rooms[number]["tasks"][0]["kind"] == "cleaning"
    assert rooms["101"]["tasks"] == []


def test_checkout_ready_room_returns_409(client):
    res = client.post("/api/rooms/106/checkout")
    assert res.status_code == 409


def test_checkout_unknown_room_does_not_reflect_input(client):
    res = client.post("/api/rooms/unknown999/checkout")
    assert res.status_code == 404
    assert res.json()["detail"] == "Room not found"


def test_assign_unknown_room_returns_404(client):
    res = client.post("/api/rooms/999/assign", json={"cleaner": "Maya"})
    assert res.status_code == 404


def test_invalid_room_number_param_rejected(client):
    too_long = "1" * 25
    res = client.post(f"/api/rooms/{too_long}/checkout")
    assert res.status_code == 422

    bad_chars = client.post("/api/rooms/101!drop/checkout")
    assert bad_chars.status_code == 422


