# TODO (Your 20%): Write test_health() using FastAPI TestClient.
# 1. Import TestClient from fastapi.testclient and app from app.main
# 2. Call client.get("/health")
# 3. Assert status_code == 200 and response.json() == {"status": "ok"}

from fastapi.testclient import TestClient
from app.main import app

client=TestClient(app)

def test_health():
    response=client.get('/health')
    assert response.status_code==200
    assert response.json() == {"status": "ok"}
    
