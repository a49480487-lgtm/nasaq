"""Cotton Color Prediction, 10-Color Shade Palette, User-Isolated Reactive Dyes & Formulations DB,
Spectral Data, Lab Measurements, Prediction Logs, and Model Performance Analytics."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from textile_color.core.color import WL, delta_e2000, hex_to_lab, hex_to_rgb, lab_to_hex, lab_to_rgb
from textile_color.core.cotton_catalog import (
    COTTON_FABRICS,
    build_cotton_palette,
    predict_cotton_recipe,
)
from textile_color.models.registry import get_model

from . import db
from .auth import current_user

router = APIRouter(prefix="/api/cotton", tags=["cotton"])

_PALETTE_CACHE: list[dict] | None = None


def _get_palette() -> list[dict]:
    global _PALETTE_CACHE
    if _PALETTE_CACHE is None:
        _PALETTE_CACHE = build_cotton_palette(get_model())
    return _PALETTE_CACHE


def model_provenance(model) -> tuple[str, str]:
    name = type(model).__name__
    if name == "HybridModel":
        return (
            name,
            "PolyU 2025 real single-dye cotton K/S calibration + synthetic process residual (HybridModel)",
        )
    return (
        name,
        "PolyU 2025 real single-dye cotton Kubelka-Munk physics (PhysicsOnlyModel)",
    )


def confidence_label(uncertainty: float) -> str:
    if uncertainty <= 0.6:
        return "High"
    if uncertainty <= 1.2:
        return "Medium"
    return "Low"


# ------------------------------------------------------------------ 10 Base Cotton Colors & Shades
@router.get("/palette")
def cotton_palette(user: dict = Depends(current_user)):
    """Return the 10 base cotton colors (each with 6 light-to-dark shades) and cotton fabric profiles."""
    model = get_model()
    model_ver, data_src = model_provenance(model)
    return {
        "colors": _get_palette(),
        "fabrics": COTTON_FABRICS,
        "model_version": model_ver,
        "data_source": data_src,
        "calibrated_dyes_count": 3,
    }


# ------------------------------------------------------------------ Cotton Recipe Prediction
class LabIn(BaseModel):
    L: float
    a: float
    b: float


class CottonRecipePredictIn(BaseModel):
    target_hex: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    target_lab: LabIn | None = None
    fabric_type: str = Field(default="cotton_single_jersey", max_length=60)
    gsm: float = Field(default=180.0, ge=80.0, le=500.0)
    fabric_weight_kg: float = Field(default=100.0, gt=0.0, le=50000.0)
    max_dyes: int = Field(default=3, ge=1, le=3)
    tolerance_de: float = Field(default=1.0, ge=0.1, le=10.0)
    prices: dict[str, float] | None = None


@router.post("/predict-recipe")
def cotton_predict_recipe(body: CottonRecipePredictIn, user: dict = Depends(current_user)):
    """Predict 1/2/3-dye Reactive Dye recipe using ONLY model-calibrated dyes, log prediction, and return provenance."""
    if not body.target_hex and not body.target_lab:
        raise HTTPException(422, "Either target_hex or target_lab is required.")
    model = get_model()
    model_ver, data_src = model_provenance(model)
    res = predict_cotton_recipe(
        target_hex=body.target_hex,
        target_lab=body.target_lab.model_dump() if body.target_lab else None,
        model=model,
        fabric_type=body.fabric_type,
        gsm=body.gsm,
        fabric_weight_kg=body.fabric_weight_kg,
        max_dyes=body.max_dyes,
        tolerance_de=body.tolerance_de,
        prices=body.prices,
    )
    res["model_version"] = model_ver
    res["data_source"] = data_src
    res["confidence"] = confidence_label(res["uncertainty"])

    # Log every prediction per user in prediction_logs
    with db.connect() as c:
        c.execute(
            """INSERT INTO prediction_logs
               (user_id, endpoint, input_json, predicted_hex, predicted_lab_json, target_hex,
                delta_e, uncertainty, model_version, data_source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user["id"],
                "/api/cotton/predict-recipe",
                json.dumps({
                    "fabric_type": body.fabric_type,
                    "gsm": body.gsm,
                    "fabric_weight_kg": body.fabric_weight_kg,
                    "max_dyes": body.max_dyes,
                    "recipe": res["recipe"],
                }),
                res["predicted"]["hex"],
                json.dumps(res["predicted"]["lab"]),
                res["target"]["hex"],
                res["deltaE"],
                res["uncertainty"],
                model_ver,
                data_src,
            ),
        )
    return res


# ------------------------------------------------------------------ Reactive Dyes Database (Shared + Private)
class DyeShadeIn(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    pct_owf: float = Field(ge=0.0, le=20.0)
    hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")


class ReactiveDyeCreateIn(BaseModel):
    code: str | None = Field(default=None, max_length=32)
    commercial_name: str = Field(min_length=1, max_length=120)
    manufacturer: str = Field(min_length=1, max_length=120)
    ci_name: str = Field(default="", max_length=120)
    dye_type: str = Field(default="Bifunctional (MCT/VS)", max_length=80)
    color_family: str = Field(default="Custom", max_length=60)
    hex: str = Field(default="#4B5563", pattern=r"^#[0-9a-fA-F]{6}$")
    shades: list[DyeShadeIn] = Field(default_factory=list)
    price_usd_kg: float = Field(default=20.0, ge=0.0)
    max_pct_owf: float = Field(default=3.0, gt=0.0, le=20.0)
    recommended_temp_c: float = Field(default=60.0, ge=20.0, le=100.0)
    recommended_ph: float | None = Field(default=11.0, ge=4.0, le=14.0)
    notes: str = Field(default="", max_length=500)


class DyeSpectrumIn(BaseModel):
    wavelengths: list[int] = Field(min_length=10, max_length=100)
    ks_values: list[float] = Field(min_length=10, max_length=100)
    measurement_source: str = Field(default="Lab spectrophotometer (D65/10°)", max_length=200)


def _row_to_dye(row: sqlite3.Row, has_spectrum: bool = False) -> dict:
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "is_shared": row["user_id"] is None,
        "code": row["code"],
        "commercial_name": row["commercial_name"],
        "manufacturer": row["manufacturer"],
        "ci_name": row["ci_name"],
        "dye_type": row["dye_type"],
        "color_family": row["color_family"],
        "hex": row["hex"],
        "rgb": hex_to_rgb(row["hex"]),
        "shades": json.loads(row["shades_json"] or "[]"),
        "price_usd_kg": row["price_usd_kg"],
        "max_pct_owf": row["max_pct_owf"],
        "recommended_temp_c": row["recommended_temp_c"],
        "recommended_ph": row["recommended_ph"],
        "model_slot": row["model_slot"],
        "model_supported": bool(row["model_supported"]),
        "calibration_source": row["calibration_source"],
        "has_spectrum": has_spectrum,
        "notes": row["notes"],
        "created_at": row["created_at"],
    }


@router.get("/dyes")
def list_reactive_dyes(user: dict = Depends(current_user)):
    """Return shared base catalog dyes (user_id IS NULL) + this user's private dyes only."""
    with db.connect() as c:
        rows = c.execute(
            """SELECT d.*, CASE WHEN s.id IS NOT NULL THEN 1 ELSE 0 END AS has_spectrum
               FROM reactive_dyes d
               LEFT JOIN dye_spectra s ON s.dye_id = d.id
               WHERE d.user_id IS NULL OR d.user_id = ?
               ORDER BY d.user_id IS NOT NULL ASC, d.model_supported DESC, d.id ASC""",
            (user["id"],),
        ).fetchall()
    return {"dyes": [_row_to_dye(r, has_spectrum=bool(r["has_spectrum"])) for r in rows]}


@router.post("/dyes", status_code=201)
def create_reactive_dye(body: ReactiveDyeCreateIn, user: dict = Depends(current_user)):
    """Create a user-private reactive dye. Not marked model_supported until spectral calibration & validation."""
    with db.connect() as c:
        next_num = c.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM reactive_dyes").fetchone()[0]
        code = (body.code or f"UD-{user['id']}-{next_num:03d}").strip().upper()
        cur = c.execute(
            """INSERT INTO reactive_dyes
               (user_id, code, commercial_name, manufacturer, ci_name, dye_type, color_family, hex,
                shades_json, price_usd_kg, max_pct_owf, recommended_temp_c, recommended_ph,
                model_supported, calibration_source, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)""",
            (
                user["id"], code, body.commercial_name.strip(), body.manufacturer.strip(), body.ci_name.strip(),
                body.dye_type.strip(), body.color_family.strip(), body.hex.upper(),
                json.dumps([s.model_dump() for s in body.shades]),
                body.price_usd_kg, body.max_pct_owf, body.recommended_temp_c,
                body.recommended_ph,
                "User catalog dye — requires measured K/S spectra & mixture validation before AI model use",
                body.notes.strip(),
            ),
        )
        row = c.execute("SELECT * FROM reactive_dyes WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_dye(row, has_spectrum=False)


@router.post("/dyes/{dye_id}/spectra", status_code=201)
def upsert_dye_spectrum(dye_id: int, body: DyeSpectrumIn, user: dict = Depends(current_user)):
    """Attach measured K/S spectral data to a user's own dye (pending model retraining & mixture testing)."""
    if len(body.wavelengths) != len(body.ks_values):
        raise HTTPException(422, "wavelengths and ks_values must have identical length.")
    if any(v < 0 for v in body.ks_values):
        raise HTTPException(422, "ks_values must be non-negative.")
    with db.connect() as c:
        dye = c.execute("SELECT * FROM reactive_dyes WHERE id = ?", (dye_id,)).fetchone()
        if not dye:
            raise HTTPException(404, "Reactive dye not found.")
        if dye["user_id"] != user["id"]:
            raise HTTPException(403, "You can only upload spectral data for your own private dyes.")
        c.execute(
            """INSERT INTO dye_spectra (dye_id, wavelengths_json, ks_values_json, measurement_source, verified_for_model)
               VALUES (?, ?, ?, ?, 0)
               ON CONFLICT(dye_id) DO UPDATE SET
                 wavelengths_json = excluded.wavelengths_json,
                 ks_values_json = excluded.ks_values_json,
                 measurement_source = excluded.measurement_source,
                 verified_for_model = 0""",
            (dye_id, json.dumps(body.wavelengths), json.dumps(body.ks_values), body.measurement_source.strip()),
        )
        c.execute(
            "UPDATE reactive_dyes SET calibration_source = ? WHERE id = ?",
            (f"Spectrum uploaded ({body.measurement_source.strip()}) — pending model retraining & mixture validation", dye_id),
        )
    return {"ok": True, "dye_id": dye_id, "verified_for_model": False, "wavelength_points": len(body.wavelengths)}


@router.delete("/dyes/{dye_id}")
def delete_reactive_dye(dye_id: int, user: dict = Depends(current_user)):
    with db.connect() as c:
        row = c.execute("SELECT user_id, model_slot FROM reactive_dyes WHERE id = ?", (dye_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Reactive dye not found.")
        if row["user_id"] is None:
            raise HTTPException(403, "Shared catalog dyes cannot be deleted.")
        if row["user_id"] != user["id"]:
            raise HTTPException(404, "Reactive dye not found.")
        c.execute("DELETE FROM reactive_dyes WHERE id = ? AND user_id = ?", (dye_id, user["id"]))
    return {"ok": True}


# ------------------------------------------------------------------ Dyeing Formulations Database (Strictly Isolated)
class RecipeDyeItemIn(BaseModel):
    commercial_name: str
    manufacturer: str = ""
    pct_owf: float = Field(ge=0.0, le=20.0)
    quantity_g: float = Field(ge=0.0)


class DyeingRecipeCreateIn(BaseModel):
    code: str | None = Field(default=None, max_length=40)
    name: str = Field(min_length=1, max_length=140)
    color_family: str = Field(default="Custom", max_length=60)
    shade_level: str = Field(default="Medium", max_length=40)
    fabric_type: str = Field(default="Cotton Single Jersey", max_length=80)
    fabric_gsm: float = Field(default=180.0, ge=50.0, le=600.0)
    fabric_weight_kg: float = Field(default=100.0, gt=0.0)
    dyes: list[RecipeDyeItemIn] = Field(min_length=1)
    liquor_ratio: float = Field(ge=1.0, le=50.0)
    water_liters: float | None = Field(default=None, gt=0.0)
    salt_gL: float = Field(ge=0.0, le=200.0)
    alkali_gL: float = Field(ge=0.0, le=100.0)
    temperature_c: float = Field(ge=20.0, le=130.0)
    time_min: float = Field(ge=5.0, le=300.0)
    ph: float | None = Field(default=None, ge=3.0, le=14.0)
    target_hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    target_lab: LabIn | None = None
    predicted_hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    predicted_lab: LabIn | None = None
    predicted_delta_e: float | None = None
    uncertainty: float | None = None
    model_version: str | None = None
    data_source: str | None = None
    actual_hex: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    actual_lab: LabIn | None = None
    status: str = Field(default="Planned", max_length=30)
    lab_notes: str = Field(default="", max_length=1000)


class MeasurementUpdateIn(BaseModel):
    actual_hex: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    actual_lab: LabIn | None = None
    ph: float | None = Field(default=None, ge=3.0, le=14.0)
    instrument: str = Field(default="Spectrophotometer D65/10°", max_length=120)
    status: str | None = Field(default=None, max_length=30)
    lab_notes: str | None = Field(default=None, max_length=1000)


def _row_to_recipe(row: sqlite3.Row) -> dict:
    target_lab = json.loads(row["target_lab_json"])
    pred_lab = json.loads(row["predicted_lab_json"])
    actual_lab = json.loads(row["actual_lab_json"]) if row["actual_lab_json"] else None
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "code": row["code"],
        "name": row["name"],
        "color_family": row["color_family"],
        "shade_level": row["shade_level"],
        "fabric_type": row["fabric_type"],
        "fabric_gsm": row["fabric_gsm"],
        "fabric_weight_kg": row["fabric_weight_kg"],
        "dye_count": row["dye_count"],
        "dyes": json.loads(row["dyes_json"] or "[]"),
        "liquor_ratio": row["liquor_ratio"],
        "water_liters": row["water_liters"],
        "salt_gL": row["salt_gL"],
        "salt_kg": row["salt_kg"],
        "alkali_gL": row["alkali_gL"],
        "alkali_kg": row["alkali_kg"],
        "temperature_c": row["temperature_c"],
        "time_min": row["time_min"],
        "ph": row["ph"],
        "target_hex": row["target_hex"],
        "target_rgb": hex_to_rgb(row["target_hex"]),
        "target_lab": target_lab,
        "predicted_hex": row["predicted_hex"],
        "predicted_rgb": hex_to_rgb(row["predicted_hex"]),
        "predicted_lab": pred_lab,
        "predicted_delta_e": row["predicted_delta_e"],
        "uncertainty": row["uncertainty"],
        "model_version": row["model_version"],
        "data_source": row["data_source"],
        "actual_hex": row["actual_hex"],
        "actual_rgb": hex_to_rgb(row["actual_hex"]) if row["actual_hex"] else None,
        "actual_lab": actual_lab,
        "actual_delta_e": row["actual_delta_e"],
        "status": row["status"],
        "lab_notes": row["lab_notes"],
        "created_at": row["created_at"],
    }


@router.get("/recipes")
def list_dyeing_recipes(user: dict = Depends(current_user)):
    """Return ONLY the authenticated user's own dyeing recipes."""
    with db.connect() as c:
        rows = c.execute(
            "SELECT * FROM dyeing_recipes WHERE user_id = ? ORDER BY id DESC",
            (user["id"],),
        ).fetchall()
    return {"recipes": [_row_to_recipe(r) for r in rows]}


@router.post("/recipes", status_code=201)
def create_dyeing_recipe(body: DyeingRecipeCreateIn, user: dict = Depends(current_user)):
    model_ver, data_src = model_provenance(get_model())
    t_lab_arr = (
        np.array([body.target_lab.L, body.target_lab.a, body.target_lab.b], float)
        if body.target_lab
        else hex_to_lab(body.target_hex)
    )
    p_lab_arr = (
        np.array([body.predicted_lab.L, body.predicted_lab.a, body.predicted_lab.b], float)
        if body.predicted_lab
        else hex_to_lab(body.predicted_hex)
    )
    pred_de = (
        body.predicted_delta_e
        if body.predicted_delta_e is not None
        else round(float(delta_e2000(p_lab_arr.reshape(1, 3), t_lab_arr.reshape(1, 3))[0]), 3)
    )

    actual_hex = body.actual_hex.upper() if body.actual_hex else None
    actual_lab_dict = None
    actual_de = None
    if body.actual_lab:
        a_arr = np.array([body.actual_lab.L, body.actual_lab.a, body.actual_lab.b], float)
        actual_lab_dict = {"L": round(float(a_arr[0]), 2), "a": round(float(a_arr[1]), 2), "b": round(float(a_arr[2]), 2)}
        actual_hex = actual_hex or lab_to_hex(a_arr)
        actual_de = round(float(delta_e2000(a_arr.reshape(1, 3), t_lab_arr.reshape(1, 3))[0]), 3)
    elif actual_hex:
        a_arr = hex_to_lab(actual_hex)
        actual_lab_dict = {"L": round(float(a_arr[0]), 2), "a": round(float(a_arr[1]), 2), "b": round(float(a_arr[2]), 2)}
        actual_de = round(float(delta_e2000(a_arr.reshape(1, 3), t_lab_arr.reshape(1, 3))[0]), 3)

    water_liters = round(body.water_liters if body.water_liters else body.fabric_weight_kg * body.liquor_ratio, 1)
    salt_kg = round((body.salt_gL * water_liters) / 1000.0, 3)
    alkali_kg = round((body.alkali_gL * water_liters) / 1000.0, 3)

    with db.connect() as c:
        next_num = c.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM dyeing_recipes").fetchone()[0]
        yr = datetime.now(timezone.utc).year
        code = (body.code or f"FRM-{yr}-{next_num:04d}").strip().upper()
        cur = c.execute(
            """INSERT INTO dyeing_recipes
               (user_id, code, name, color_family, shade_level, fabric_type, fabric_gsm, fabric_weight_kg,
                dye_count, dyes_json, liquor_ratio, water_liters, salt_gL, salt_kg, alkali_gL, alkali_kg,
                temperature_c, time_min, ph, target_hex, target_lab_json, predicted_hex, predicted_lab_json,
                predicted_delta_e, uncertainty, model_version, data_source,
                actual_hex, actual_lab_json, actual_delta_e, status, lab_notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user["id"], code, body.name.strip(), body.color_family.strip(), body.shade_level.strip(),
                body.fabric_type.strip(), body.fabric_gsm, body.fabric_weight_kg,
                len(body.dyes), json.dumps([d.model_dump() for d in body.dyes]),
                body.liquor_ratio, water_liters, body.salt_gL, salt_kg, body.alkali_gL, alkali_kg,
                body.temperature_c, body.time_min, body.ph,
                body.target_hex.upper(),
                json.dumps({"L": round(float(t_lab_arr[0]), 2), "a": round(float(t_lab_arr[1]), 2), "b": round(float(t_lab_arr[2]), 2)}),
                body.predicted_hex.upper(),
                json.dumps({"L": round(float(p_lab_arr[0]), 2), "a": round(float(p_lab_arr[1]), 2), "b": round(float(p_lab_arr[2]), 2)}),
                pred_de,
                body.uncertainty,
                body.model_version or model_ver,
                body.data_source or data_src,
                actual_hex,
                json.dumps(actual_lab_dict) if actual_lab_dict else None,
                actual_de,
                body.status,
                body.lab_notes.strip(),
            ),
        )
        row = c.execute("SELECT * FROM dyeing_recipes WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_recipe(row)


@router.patch("/recipes/{recipe_id}/measurement")
def record_actual_measurement(recipe_id: int, body: MeasurementUpdateIn, user: dict = Depends(current_user)):
    """Record actual spectrophotometer measurement for the user's own recipe and append to lab_measurements."""
    with db.connect() as c:
        row = c.execute(
            "SELECT * FROM dyeing_recipes WHERE id = ? AND user_id = ?",
            (recipe_id, user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Dyeing recipe not found.")
        t_lab = json.loads(row["target_lab_json"])
        p_lab = json.loads(row["predicted_lab_json"])
        t_arr = np.array([t_lab["L"], t_lab["a"], t_lab["b"]], float)
        p_arr = np.array([p_lab["L"], p_lab["a"], p_lab["b"]], float)

        actual_hex = row["actual_hex"]
        actual_lab_json = row["actual_lab_json"]
        actual_de = row["actual_delta_e"]
        de_vs_pred = None

        if body.actual_lab is not None:
            a_arr = np.array([body.actual_lab.L, body.actual_lab.a, body.actual_lab.b], float)
            actual_lab_json = json.dumps({"L": round(float(a_arr[0]), 2), "a": round(float(a_arr[1]), 2), "b": round(float(a_arr[2]), 2)})
            actual_hex = body.actual_hex.upper() if body.actual_hex else lab_to_hex(a_arr)
            actual_de = round(float(delta_e2000(a_arr.reshape(1, 3), t_arr.reshape(1, 3))[0]), 3)
            de_vs_pred = round(float(delta_e2000(a_arr.reshape(1, 3), p_arr.reshape(1, 3))[0]), 3)
        elif body.actual_hex is not None:
            actual_hex = body.actual_hex.upper()
            a_arr = hex_to_lab(actual_hex)
            actual_lab_json = json.dumps({"L": round(float(a_arr[0]), 2), "a": round(float(a_arr[1]), 2), "b": round(float(a_arr[2]), 2)})
            actual_de = round(float(delta_e2000(a_arr.reshape(1, 3), t_arr.reshape(1, 3))[0]), 3)
            de_vs_pred = round(float(delta_e2000(a_arr.reshape(1, 3), p_arr.reshape(1, 3))[0]), 3)

        ph = body.ph if body.ph is not None else row["ph"]
        status = body.status if body.status is not None else row["status"]
        lab_notes = body.lab_notes if body.lab_notes is not None else row["lab_notes"]

        c.execute(
            """UPDATE dyeing_recipes
               SET actual_hex = ?, actual_lab_json = ?, actual_delta_e = ?, ph = ?, status = ?, lab_notes = ?
               WHERE id = ? AND user_id = ?""",
            (actual_hex, actual_lab_json, actual_de, ph, status, lab_notes, recipe_id, user["id"]),
        )
        if actual_hex and actual_lab_json and actual_de is not None:
            c.execute(
                """INSERT INTO lab_measurements
                   (user_id, recipe_id, measured_hex, measured_lab_json, delta_e_vs_target,
                    delta_e_vs_predicted, measured_ph, instrument, operator_notes)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    user["id"], recipe_id, actual_hex, actual_lab_json, actual_de,
                    de_vs_pred, ph, body.instrument.strip(), lab_notes.strip(),
                ),
            )
        updated = c.execute(
            "SELECT * FROM dyeing_recipes WHERE id = ? AND user_id = ?",
            (recipe_id, user["id"]),
        ).fetchone()
    return _row_to_recipe(updated)


@router.delete("/recipes/{recipe_id}")
def delete_dyeing_recipe(recipe_id: int, user: dict = Depends(current_user)):
    with db.connect() as c:
        cur = c.execute(
            "DELETE FROM dyeing_recipes WHERE id = ? AND user_id = ?",
            (recipe_id, user["id"]),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Dyeing recipe not found.")
    return {"ok": True}


# ------------------------------------------------------------------ Model Performance & Logs Analytics
@router.get("/analytics")
def cotton_analytics(user: dict = Depends(current_user)):
    """Per-user prediction logs, real lab measurement accuracy, and registered model versions."""
    with db.connect() as c:
        models = c.execute("SELECT * FROM model_versions ORDER BY id ASC").fetchall()
        preds = c.execute(
            "SELECT * FROM prediction_logs WHERE user_id = ? ORDER BY id DESC LIMIT 25",
            (user["id"],),
        ).fetchall()
        labs = c.execute(
            """SELECT m.*, r.code AS recipe_code, r.name AS recipe_name, r.target_hex, r.predicted_hex
               FROM lab_measurements m
               JOIN dyeing_recipes r ON r.id = m.recipe_id
               WHERE m.user_id = ?
               ORDER BY m.id DESC LIMIT 25""",
            (user["id"],),
        ).fetchall()
        counts = c.execute(
            """SELECT
                 (SELECT COUNT(*) FROM dyeing_recipes WHERE user_id = ?) AS recipes,
                 (SELECT COUNT(*) FROM prediction_logs WHERE user_id = ?) AS predictions,
                 (SELECT COUNT(*) FROM lab_measurements WHERE user_id = ?) AS lab_measurements,
                 (SELECT AVG(predicted_delta_e) FROM dyeing_recipes WHERE user_id = ?) AS avg_pred_de,
                 (SELECT AVG(delta_e_vs_target) FROM lab_measurements WHERE user_id = ?) AS avg_lab_de,
                 (SELECT AVG(delta_e_vs_predicted) FROM lab_measurements WHERE user_id = ? AND delta_e_vs_predicted IS NOT NULL) AS avg_model_err""",
            (user["id"], user["id"], user["id"], user["id"], user["id"], user["id"]),
        ).fetchone()

    return {
        "summary": {
            "recipes": counts["recipes"],
            "predictions": counts["predictions"],
            "lab_measurements": counts["lab_measurements"],
            "avg_predicted_delta_e": round(float(counts["avg_pred_de"]), 3) if counts["avg_pred_de"] is not None else None,
            "avg_lab_delta_e": round(float(counts["avg_lab_de"]), 3) if counts["avg_lab_de"] is not None else None,
            "avg_model_vs_lab_delta_e": round(float(counts["avg_model_err"]), 3) if counts["avg_model_err"] is not None else None,
        },
        "model_versions": [
            {
                "id": m["id"],
                "model_key": m["model_key"],
                "version": m["version"],
                "architecture": m["architecture"],
                "data_source": m["data_source"],
                "metrics": json.loads(m["metrics_json"] or "{}"),
                "is_active": bool(m["is_active"]),
                "created_at": m["created_at"],
            }
            for m in models
        ],
        "recent_predictions": [
            {
                "id": p["id"],
                "endpoint": p["endpoint"],
                "input": json.loads(p["input_json"]),
                "predicted_hex": p["predicted_hex"],
                "predicted_lab": json.loads(p["predicted_lab_json"]),
                "target_hex": p["target_hex"],
                "delta_e": p["delta_e"],
                "uncertainty": p["uncertainty"],
                "model_version": p["model_version"],
                "data_source": p["data_source"],
                "created_at": p["created_at"],
            }
            for p in preds
        ],
        "lab_measurements": [
            {
                "id": l["id"],
                "recipe_id": l["recipe_id"],
                "recipe_code": l["recipe_code"],
                "recipe_name": l["recipe_name"],
                "target_hex": l["target_hex"],
                "predicted_hex": l["predicted_hex"],
                "measured_hex": l["measured_hex"],
                "measured_lab": json.loads(l["measured_lab_json"]),
                "delta_e_vs_target": l["delta_e_vs_target"],
                "delta_e_vs_predicted": l["delta_e_vs_predicted"],
                "measured_ph": l["measured_ph"],
                "instrument": l["instrument"],
                "operator_notes": l["operator_notes"],
                "created_at": l["created_at"],
            }
            for l in labs
        ],
    }
