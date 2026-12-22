"""FastAPI backend.  Run:  uvicorn api.main:app --reload --port 8000"""
import json
import os
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from .schema import ApiModel
from .report import router as report_router

from fastapi import Depends

from . import db
from .auth import current_user, router as auth_router
from .routes_cotton import router as cotton_router
from .routes_extra import router as extra_router
from textile_color.core.color import (delta_e2000, hex_to_lab, hex_to_rgb, lab_to_hex, lab_to_rgb,
                                     shade_family)
from textile_color.models.model_card import LIMITATIONS
from textile_color.models.registry import MODEL_DIR, get_calibrator, get_model
from textile_color.optimization.explore import Process, closest_reachable, explore

app = FastAPI(title="Textile Color Intelligence API", version="0.2.0")
app.include_router(report_router)
app.add_middleware(CORSMiddleware, allow_origins=os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(","),
                   allow_methods=["*"], allow_headers=["*"])

db.init()
app.include_router(auth_router)
app.include_router(extra_router)
app.include_router(cotton_router)
MODEL = get_model()
MODEL_NAME = type(MODEL).__name__


class Recipe(ApiModel):
    yellow: float = Field(ge=0, le=10)
    red: float = Field(ge=0, le=10)
    blue: float = Field(ge=0, le=10)


class ProcessIn(ApiModel):
    salt: float = Field(ge=0, le=200)
    alkali: float = Field(ge=0, le=100)
    temperature: float = Field(ge=0, le=140)
    time: float = Field(ge=0, le=600)
    liquorRatio: float = Field(ge=1, le=50, validation_alias=AliasChoices("liquorRatio", "liquor_ratio"))


class Prices(ApiModel):
    yellow: float = Field(ge=0)
    red: float = Field(ge=0)
    blue: float = Field(ge=0)
    salt: float = Field(ge=0)
    alkali: float = Field(ge=0)


class Lab(ApiModel):
    L: float
    a: float
    b: float


class PredictRequest(ApiModel):
    recipe: Recipe
    process: ProcessIn
    target_hex: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    tolerance: float = Field(default=1.0, ge=0.1, le=10.0)


class RecommendRequest(ApiModel):
    target_hex: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    target_lab: Lab | None = None
    process: ProcessIn
    max_delta_e: float = Field(ge=0.1, le=10)
    prices: Prices


class ReachRequest(ApiModel):
    target_hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    process: ProcessIn


def _scalar(x, default=0.0) -> float:
    """A JSON-safe float from a numpy scalar, a one-element array or a plain number."""
    try:
        arr = np.asarray(x, dtype=float).ravel()
        return float(arr[0]) if arr.size else float(default)
    except Exception:
        return float(default)


def _target(hex_, lab):
    if hex_:
        return hex_to_lab(hex_)
    if lab:
        return np.array([lab.L, lab.a, lab.b])
    raise HTTPException(422, "target_hex or target_lab is required")


@app.get("/api/health")
def health():
    cal = get_calibrator()
    return {"status": "ok", "model": MODEL_NAME, "trained_model_loaded": MODEL_NAME == "HybridModel",
            "calibration": {"nominal": cal.nominal, "source": cal.source, "n": cal.n_cal}}


@app.post("/api/predict")
def predict(req: PredictRequest, user: dict = Depends(current_user)):
    try:
        return _predict(req, user)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 - the page must say what went wrong
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc


def _predict(req: PredictRequest, user: dict):
    r, p = req.recipe, req.process
    X = np.array([[r.yellow, r.red, r.blue, p.salt, p.alkali, p.temperature, p.time, p.liquorRatio]])
    mean, std = MODEL.predict_with_uncertainty(X)
    unc = round(_scalar(np.sqrt((std[0] ** 2).sum())), 2)
    cal = get_calibrator()
    family = shade_family(mean[0][0], mean[0][1], mean[0][2])
    bound90 = round(_scalar(cal.bound(np.array([unc]), [family])), 3)
    data_source = (
        "PolyU 2025 real single-dye cotton K/S calibration + synthetic process residual (HybridModel)"
        if MODEL_NAME == "HybridModel"
        else "PolyU 2025 real single-dye cotton Kubelka-Munk physics (PhysicsOnlyModel)"
    )
    out = {
        "hex": lab_to_hex(mean[0]),
        "rgb": lab_to_rgb(mean[0]),
        "lab": dict(zip("Lab", map(float, mean[0]))),
        "uncertainty": unc,
        "bound90": bound90,
        "shadeFamily": family,
        "calibration": {"nominal": cal.nominal, "source": cal.source, "n": cal.n_cal},
        "model_version": MODEL_NAME,
        "data_source": data_source,
    }
    if req.target_hex:
        t = hex_to_lab(req.target_hex)
        out["target_lab"] = dict(zip("Lab", map(float, t)))
        out["target_rgb"] = hex_to_rgb(req.target_hex)
        out["deltaE"] = _scalar(delta_e2000(mean, t.reshape(1, 3)))
        out["pPass"] = round(_scalar(cal.p_pass_margin([req.tolerance - out["deltaE"]], [unc], [family])), 3)
    with db.connect() as c:
        c.execute(
            """INSERT INTO prediction_logs
               (user_id, endpoint, input_json, predicted_hex, predicted_lab_json, target_hex,
                delta_e, uncertainty, model_version, data_source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user["id"],
                "/api/predict",
                json.dumps({"recipe": r.model_dump(), "process": p.model_dump()}),
                out["hex"],
                json.dumps(out["lab"]),
                req.target_hex,
                out.get("deltaE"),
                unc,
                MODEL_NAME,
                data_source,
            ),
        )
    return out


@app.post("/api/recommend")
def recommend(req: RecommendRequest, user: dict = Depends(current_user)):
    t = _target(req.target_hex, req.target_lab)
    prices = req.prices.model_dump()
    # a missing or zero price must not take the whole page down: fall back to the configured costs
    try:
        from .costs import default_prices  # type: ignore
        prices = {**default_prices(), **{k: v for k, v in prices.items() if v}}
    except Exception:
        pass
    try:
        result = explore(t, MODEL, Process(**req.process.model_dump()), prices, req.max_delta_e)
    except Exception as exc:  # noqa: BLE001 - the page must say what went wrong
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc
    result["target_lab"] = dict(zip("Lab", map(float, t)))
    result["target_hex"] = req.target_hex or lab_to_hex(t)
    result["model"] = MODEL_NAME
    result["shadeFamily"] = shade_family(t[0], t[1], t[2])
    return result


@app.post("/api/reach")
def reach(req: ReachRequest, user: dict = Depends(current_user)):
    """Is the picked colour inside the gamut of the available dyes? Returns the closest reachable colour."""
    t = hex_to_lab(req.target_hex)
    out = closest_reachable(t, MODEL, Process(**req.process.model_dump()))
    out["target_lab"] = dict(zip("Lab", map(float, t)))
    return out


@app.get("/api/model/info")
def model_info():
    f = MODEL_DIR / "metrics.json"
    if MODEL_NAME != "HybridModel" or not f.exists():
        return {"loaded": False, "model": MODEL_NAME, "limitations": LIMITATIONS,
                "message": "No trained model found. Run: python scripts/train_hybrid.py"}
    info = {"loaded": True, "model": MODEL_NAME, **json.loads(f.read_text(encoding="utf-8"))}
    for name, key in (("claims.json", "claims"), ("manifest.json", "manifest")):
        path = MODEL_DIR / name
        if path.exists():
            info[key] = json.loads(path.read_text(encoding="utf-8"))
    metrics = info.get("metrics")
    test = metrics.get("test") if isinstance(metrics, dict) else None
    if isinstance(test, dict) and "hue_accuracy" not in test:
        fam = test.get("by_family") or []
        if fam:
            test["hue_accuracy"] = [
                {"family": r.get("family", ""), "deltaE": round(_scalar(r.get("mean_de", 0)), 3),
                 "samples": int(r.get("n", 0))}
                for r in sorted(fam, key=lambda r: -int(r.get("n", 0)))
            ]
    budget = Path(__file__).resolve().parents[1] / "docs" / "data_budget.json"
    if budget.exists():
        info["data_budget"] = json.loads(budget.read_text(encoding="utf-8"))
    return info
