from helpers import authed_client

client = authed_client()
PROC = {"salt": 60, "alkali": 20, "temperature": 60, "time": 60, "liquorRatio": 10}


def test_reachable_colour_is_close():
    r = client.post("/api/reach", json={"target_hex": "#B05A3C", "process": PROC}).json()   # terracotta
    assert r["best_delta_e"] < 1.5 and r["closest_hex"].startswith("#")


def test_dark_navy_is_outside_real_dye_gamut():
    # with the REAL-calibrated Levafix Y/R/B (<= 3 % each) a deep navy is not reachable
    r = client.post("/api/reach", json={"target_hex": "#23345C", "process": PROC}).json()
    assert r["best_delta_e"] > 3


def test_vivid_green_is_outside_gamut():
    r = client.post("/api/reach", json={"target_hex": "#00ff00", "process": PROC}).json()
    assert r["best_delta_e"] > 5          # saturated sRGB green cannot be dyed with Y/R/B


def test_bad_hex_rejected():
    assert client.post("/api/reach", json={"target_hex": "green", "process": PROC}).status_code == 422
