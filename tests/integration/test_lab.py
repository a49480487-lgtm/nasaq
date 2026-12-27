import uuid

from fastapi.testclient import TestClient

from api.main import app


def test_match_trials_and_learning():
    client = TestClient(app)
    token = client.post("/api/auth/register", json={"name": "Lab", "email": f"{uuid.uuid4().hex}@x.com", "password": "password123"}).json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    found = client.post("/api/lab/match", json={"target_hex": "#B05A3C"}).json()
    best = found["measured"][0]
    assert best["delta_e"] < 3 and found["estimated"]
    L, a, b = best["raw_lab"]
    trial = {"shade": "t", "target_hex": "#B05A3C", "recipe": best["dyes"], "raw_lab": best["raw_lab"], "estimate": False, "L": L + 2, "a": a, "b": b}
    assert client.post("/api/lab/learn").status_code == 422
    for _ in range(5):
        assert client.post("/api/lab/trials", json=trial).status_code == 201
    for row in client.get("/api/lab/trials").json()["trials"]:
        client.post(f"/api/lab/trials/{row['id']}/review", json={"status": "verified"})
    learned = client.post("/api/lab/learn").json()
    assert learned["accepted"] and learned["after"] < learned["before"]
