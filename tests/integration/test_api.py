
from helpers import authed_client

client = authed_client()
PROC = {"salt": 60, "alkali": 20, "temperature": 60, "time": 60, "liquorRatio": 10}
PRICES = {"yellow": 18.4, "red": 21.6, "blue": 24.9, "salt": 0.14, "alkali": 0.36}


def test_health():
    assert client.get("/api/health").json()["status"] == "ok"


def test_predict_returns_color_and_delta_e():
    r = client.post("/api/predict", json={"recipe": {"yellow": 0.6, "red": 1.8, "blue": 2.8},
                                          "process": PROC, "target_hex": "#23345C"})
    assert r.status_code == 200
    j = r.json()
    assert j["hex"].startswith("#") and "deltaE" in j and "target_lab" in j


def test_recommend_three_picks():
    r = client.post("/api/recommend", json={"target_hex": "#23345C", "process": PROC,
                                            "max_delta_e": 1.0, "prices": PRICES})
    assert r.status_code == 200
    j = r.json()
    assert len(j["recommendations"]) == 3 and len(j["candidates"]) > 50


def test_validation_error():
    r = client.post("/api/recommend", json={"target_hex": "red", "process": PROC, "max_delta_e": 1, "prices": PRICES})
    assert r.status_code == 422
