import uuid
from fastapi.testclient import TestClient
from api.main import app
from helpers import authed_client

anon = TestClient(app)


def _email():
    return f"{uuid.uuid4().hex[:8]}@test.io"


def test_register_login_me():
    e = _email()
    r = anon.post("/api/auth/register", json={"email": e, "password": "password123", "name": "Ali"})
    assert r.status_code == 201 and r.json()["user"]["email"] == e
    r2 = anon.post("/api/auth/login", json={"email": e.upper(), "password": "password123"})   # email is case-insensitive
    assert r2.status_code == 200
    me = anon.get("/api/auth/me", headers={"Authorization": f"Bearer {r2.json()['access_token']}"})
    assert me.json()["name"] == "Ali"


def test_wrong_password_duplicate_and_short_password():
    e = _email()
    anon.post("/api/auth/register", json={"email": e, "password": "password123", "name": "A"})
    assert anon.post("/api/auth/login", json={"email": e, "password": "wrong-password"}).status_code == 401
    assert anon.post("/api/auth/register", json={"email": e, "password": "password123", "name": "A"}).status_code == 409
    assert anon.post("/api/auth/register", json={"email": _email(), "password": "short", "name": "A"}).status_code == 422
    assert anon.post("/api/auth/register", json={"email": "not-an-email", "password": "password123", "name": "A"}).status_code == 422


def test_protected_endpoints_need_a_token():
    assert anon.get("/api/auth/me").status_code == 401
    assert anon.get("/api/fabric/info").status_code == 401
    assert anon.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    assert anon.get("/api/health").status_code == 200


def test_user_state_is_private_per_user():
    a, b = authed_client("A"), authed_client("B")
    assert a.get("/api/state/history").json()["value"] is None
    assert a.put("/api/state/history", json={"value": [{"id": "x1"}]}).status_code == 200
    assert a.get("/api/state/history").json()["value"] == [{"id": "x1"}]
    assert b.get("/api/state/history").json()["value"] is None
    assert a.get("/api/state/passwords").status_code == 404


def test_fabric_predict_is_sensible():
    c = authed_client()
    base = {"stitch_length_mm10": 28.5, "yarn_count_ne": 30, "machine_diameter_in": 34, "fabric_diameter_in": 72}
    r = c.post("/api/fabric/predict", json=base).json()
    assert 120 < r["gsm"]["value"] < 200 and 0.4 < r["thickness_mm"]["value"] < 1.2 and r["thickness_mm"]["label_source"] == "synthetic"
    longer = c.post("/api/fabric/predict", json={**base, "stitch_length_mm10": 32}).json()
    assert longer["gsm"]["value"] < r["gsm"]["value"]            # looser knit -> lighter fabric
    assert c.post("/api/fabric/predict", json={**base, "stitch_length_mm10": 90}).status_code == 422
    assert "stitch_length_mm10" in c.post("/api/fabric/predict", json={**base, "stitch_length_mm10": 60}).json()["out_of_range"]


def test_raman_sample_and_classify():
    c = authed_client()
    s = c.get("/api/raman/sample").json()
    assert len(s["intensities"]) == len(s["shifts"]) == 1651
    r = c.post("/api/raman/classify", json={"intensities": s["intensities"]}).json()
    assert set(r) == {"color_group", "exposure_week"} and 0 < r["color_group"]["confidence"] <= 1
    assert c.post("/api/raman/classify", json={"intensities": [1.0] * 50}).status_code == 422


def test_fabric_extended_model_and_validation():
    c = authed_client()
    base = {"stitch_length_mm10": 28.5, "yarn_count_ne": 30, "machine_diameter_in": 34, "fabric_diameter_in": 72}
    info = c.get("/api/fabric/info").json()
    d = info["option_defaults"]
    assert set(info["options"]) == {"fabric_details", "yarn_process", "comments"}
    assert info["gsm"]["extended_unseen_combination_cv"]["mae"] < info["gsm"]["unseen_combination_cv"]["mae"]   # the extra inputs must help
    r = c.post("/api/fabric/predict", json=base).json()
    e = c.post("/api/fabric/predict", json={**base, "details": d}).json()
    assert r["model_used"] == "base" and e["model_used"] == "extended" and 120 < e["gsm"]["value"] < 200
    bad = c.post("/api/fabric/predict", json={**base, "details": {**d, "yarn_process": "nonsense"}})
    assert bad.status_code == 422 and "Allowed" in bad.json()["detail"]
