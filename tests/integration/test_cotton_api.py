"""Integration tests for user isolation, honest dye-model binding, spectral data,
lab measurements, prediction logs, model analytics, and JWT secret hygiene."""
from pathlib import Path

from helpers import authed_client


def test_no_jwt_secret_file_written_to_disk():
    authed_client("SecCheck")
    secret_path = Path(__file__).resolve().parents[2] / "data" / ".jwt_secret"
    assert not secret_path.exists(), "data/.jwt_secret must never be written into the project directory"


def test_cotton_palette_and_predict_recipe_with_provenance_and_logs():
    c = authed_client("Predictor")

    pal = c.get("/api/cotton/palette")
    assert pal.status_code == 200, pal.text
    data = pal.json()
    assert len(data["colors"]) == 10
    assert data["calibrated_dyes_count"] == 3
    assert "data_source" in data

    sample_shade = data["colors"][3]["shades"][3]  # Orange Medium
    pred = c.post(
        "/api/cotton/predict-recipe",
        json={
            "target_hex": sample_shade["hex"],
            "fabric_type": "cotton_single_jersey",
            "gsm": 180,
            "fabric_weight_kg": 100,
            "max_dyes": 3,
        },
    )
    assert pred.status_code == 200, pred.text
    body = pred.json()
    assert 1 <= body["dye_count"] <= 3
    assert "rgb" in body["target"] and "rgb" in body["predicted"]
    assert "lab" in body["target"] and "lab" in body["predicted"]
    assert body["model_version"]
    assert body["data_source"]
    assert body["confidence"] in {"High", "Medium", "Low"}

    # Forward prediction also logs to prediction_logs and changes when dye ratios change
    f1 = c.post(
        "/api/predict",
        json={
            "recipe": {"yellow": 0.2, "red": 0.1, "blue": 0.1},
            "process": {"salt": 55, "alkali": 15, "temperature": 60, "time": 60, "liquorRatio": 10},
            "target_hex": "#B05A3C",
        },
    ).json()
    f2 = c.post(
        "/api/predict",
        json={
            "recipe": {"yellow": 0.2, "red": 2.4, "blue": 0.1},
            "process": {"salt": 55, "alkali": 15, "temperature": 60, "time": 60, "liquorRatio": 10},
            "target_hex": "#B05A3C",
        },
    ).json()
    assert f1["hex"] != f2["hex"]
    assert "data_source" in f2

    # Analytics reflects this user's prediction logs and active model versions
    an = c.get("/api/cotton/analytics")
    assert an.status_code == 200, an.text
    an_body = an.json()
    assert an_body["summary"]["predictions"] >= 3
    assert len(an_body["model_versions"]) >= 3


def test_user_isolation_and_honest_dye_model_binding():
    user_a = authed_client("User A")
    user_b = authed_client("User B")

    # 1. Honest dye-to-model binding: only 3 calibrated dyes are model_supported
    dyes_a = user_a.get("/api/cotton/dyes").json()["dyes"]
    supported = [d for d in dyes_a if d["model_supported"]]
    catalog_only = [d for d in dyes_a if not d["model_supported"]]
    assert len(supported) == 3
    assert all(d["has_spectrum"] for d in supported)
    assert len(catalog_only) >= 7
    assert all(not d["has_spectrum"] for d in catalog_only)

    # Shared catalog dye cannot be deleted by users
    shared_id = catalog_only[0]["id"]
    assert user_a.delete(f"/api/cotton/dyes/{shared_id}").status_code == 403

    # 2. Private dye isolation: User A creates a private dye; User B cannot see, upload spectrum, or delete it
    created_dye = user_a.post(
        "/api/cotton/dyes",
        json={
            "commercial_name": "Private Crimson 3B",
            "manufacturer": "UserLab",
            "ci_name": "C.I. Reactive Red 239",
            "dye_type": "Bifunctional (MCT/VS)",
            "color_family": "Red",
            "hex": "#A81C3A",
            "shades": [{"label": "Medium (1.0% owf)", "pct_owf": 1.0, "hex": "#A81C3A"}],
            "price_usd_kg": 19.5,
            "max_pct_owf": 3.5,
            "recommended_temp_c": 60.0,
            "recommended_ph": 11.1,
        },
    )
    assert created_dye.status_code == 201, created_dye.text
    dye_data = created_dye.json()
    dye_id = dye_data["id"]
    assert dye_data["model_supported"] is False
    assert dye_data["is_shared"] is False

    # User B cannot see User A's private dye or delete it
    dyes_b_ids = {d["id"] for d in user_b.get("/api/cotton/dyes").json()["dyes"]}
    assert dye_id not in dyes_b_ids
    assert user_b.delete(f"/api/cotton/dyes/{dye_id}").status_code == 404

    # User A can attach measured K/S spectrum (stays unverified until model retraining)
    spec_payload = {"wavelengths": list(range(400, 701, 10)), "ks_values": [0.5] * 31, "measurement_source": "Datacolor 850"}
    assert user_b.post(f"/api/cotton/dyes/{dye_id}/spectra", json=spec_payload).status_code == 403
    spec_res = user_a.post(f"/api/cotton/dyes/{dye_id}/spectra", json=spec_payload)
    assert spec_res.status_code == 201
    assert spec_res.json()["verified_for_model"] is False

    # 3. Strict recipe isolation: User A creates a recipe; User B cannot list, measure, or delete it
    created_rec = user_a.post(
        "/api/cotton/recipes",
        json={
            "name": "User A Cotton Terracotta",
            "color_family": "Brown",
            "shade_level": "Medium",
            "fabric_type": "Cotton Single Jersey",
            "fabric_gsm": 180,
            "fabric_weight_kg": 100,
            "dyes": [
                {"commercial_name": "Levafix Yellow CA", "manufacturer": "DyStar", "pct_owf": 1.1, "quantity_g": 1100},
                {"commercial_name": "Levafix Red CA", "manufacturer": "DyStar", "pct_owf": 0.9, "quantity_g": 900},
            ],
            "liquor_ratio": 10,
            "salt_gL": 55,
            "alkali_gL": 15,
            "temperature_c": 60,
            "time_min": 60,
            "ph": 11.0,
            "target_hex": "#B05A3C",
            "predicted_hex": "#AE593B",
        },
    )
    assert created_rec.status_code == 201, created_rec.text
    rec_id = created_rec.json()["id"]

    # User B has zero access to User A's recipe
    assert user_b.get("/api/cotton/recipes").json()["recipes"] == []
    assert user_b.patch(f"/api/cotton/recipes/{rec_id}/measurement", json={"actual_hex": "#AF593D"}).status_code == 404
    assert user_b.delete(f"/api/cotton/recipes/{rec_id}").status_code == 404

    # User A records a real lab measurement -> logged in lab_measurements & visible in analytics
    measured = user_a.patch(
        f"/api/cotton/recipes/{rec_id}/measurement",
        json={
            "actual_hex": "#AF593D",
            "ph": 11.1,
            "instrument": "Datacolor 850 D65/10°",
            "status": "Approved",
            "lab_notes": "Matched on first lab dip.",
        },
    )
    assert measured.status_code == 200, measured.text
    assert measured.json()["actual_delta_e"] is not None

    an_a = user_a.get("/api/cotton/analytics").json()
    an_b = user_b.get("/api/cotton/analytics").json()
    assert an_a["summary"]["lab_measurements"] == 1
    assert an_b["summary"]["lab_measurements"] == 0

    # Cleanup
    assert user_a.delete(f"/api/cotton/recipes/{rec_id}").status_code == 200
    assert user_a.delete(f"/api/cotton/dyes/{dye_id}").status_code == 200
