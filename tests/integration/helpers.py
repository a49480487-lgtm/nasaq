import uuid
from fastapi.testclient import TestClient
from api.main import app


def authed_client(name="Tester") -> TestClient:
    c = TestClient(app)
    r = c.post("/api/auth/register", json={"email": f"{uuid.uuid4().hex[:8]}@test.io", "password": "password123", "name": name})
    assert r.status_code == 201, r.text
    c.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return c
