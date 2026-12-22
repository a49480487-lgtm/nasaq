"""Per-user state (dyes, history), fabric properties (GSM / thickness) and Raman classification."""
import json
import random
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .schema import ApiModel

from textile_color.fabric.data import FEATURES, LABELS
from textile_color.fabric.model import FabricModel
from textile_color.raman.model import RamanClassifier

from . import db
from .auth import current_user

ROOT = Path(__file__).resolve().parents[1]
router = APIRouter(prefix="/api", tags=["models"])

# ------------------------------------------------------------------ per-user state
STATE_KEYS = {"dyes", "history"}


class StateIn(ApiModel):
    value: list | dict


@router.get("/state/{key}")
def get_state(key: str, user: dict = Depends(current_user)):
    if key not in STATE_KEYS:
        raise HTTPException(404, "Unknown state key.")
    with db.connect() as c:
        row = c.execute("SELECT value FROM user_state WHERE user_id = ? AND key = ?", (user["id"], key)).fetchone()
    return {"value": json.loads(row["value"]) if row else None}


@router.put("/state/{key}")
def put_state(key: str, body: StateIn, user: dict = Depends(current_user)):
    if key not in STATE_KEYS:
        raise HTTPException(404, "Unknown state key.")
    raw = json.dumps(body.value)
    if len(raw) > 1_000_000:
        raise HTTPException(413, "State too large.")
    with db.connect() as c:
        c.execute("""INSERT INTO user_state (user_id, key, value) VALUES (?, ?, ?)
                     ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')""",
                  (user["id"], key, raw))
    return {"ok": True}


# ------------------------------------------------------------------ fabric
def _load(cls, path):
    return cls.load(path) if Path(path).exists() else None


FABRIC = _load(FabricModel, ROOT / "models/fabric_v1/model.joblib")
RAMAN = _load(RamanClassifier, ROOT / "models/raman_v1/model.joblib")


def _json(path):
    p = Path(path)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


class FabricDetails(ApiModel):
    """Optional descriptive inputs. When given, the more accurate EXTENDED GSM model is used."""
    fabric_details: str = Field(max_length=80)
    yarn_process: str = Field(max_length=60)
    comments: str = Field(max_length=80)


class FabricIn(ApiModel):
    stitch_length_mm10: float = Field(ge=10, le=80, description="mm per 10 loops")
    yarn_count_ne: float = Field(ge=5, le=100)
    machine_diameter_in: float = Field(ge=10, le=60)
    fabric_diameter_in: float = Field(ge=10, le=120)
    details: FabricDetails | None = None


@router.post("/fabric/predict")
def fabric_predict(body: FabricIn, user: dict = Depends(current_user)):
    if FABRIC is None:
        raise HTTPException(503, "Fabric model not trained. Run: python scripts/train_fabric.py")
    row = body.model_dump(exclude={"details"})
    frame = dict(row)
    extended = body.details is not None
    if extended:
        if not FABRIC.ext_members:
            raise HTTPException(503, "Extended model not available. Retrain: python scripts/train_fabric.py")
        for k, v in body.details.model_dump().items():
            if v not in FABRIC.vocab[k]:
                raise HTTPException(422, f"Unknown {k} '{v}'. Allowed: {FABRIC.vocab[k]}")
        frame.update(body.details.model_dump())
    pred = FABRIC.predict(pd.DataFrame([frame]), extended=extended)
    return {
        "model_used": "extended" if extended else "base",
        "gsm": {"value": round(float(pred["gsm"][0][0]), 1), "std": round(float(pred["gsm"][1][0]), 2), "label_source": "real"},
        "thickness_mm": {"value": round(float(pred["thickness_mm"][0][0]), 3), "std": round(float(pred["thickness_mm"][1][0]), 3),
                         "label_source": "synthetic"},
        "out_of_range": FABRIC.out_of_range(row),
    }


@router.get("/fabric/info")
def fabric_info(user: dict = Depends(current_user)):
    info = _json(ROOT / "models/fabric_v1/metrics.json")
    if info is None:
        return {"loaded": False, "message": "Fabric model not trained. Run: python scripts/train_fabric.py"}
    ext = info["gsm"].get("extended_unseen_combination_cv", {})
    return {"loaded": True, "labels": {k: {"label": v[0], "unit": v[1]} for k, v in LABELS.items()},
            "options": ext.get("vocab"), "option_defaults": ext.get("defaults"), **info}


# ------------------------------------------------------------------ raman
_DEMO = None


class RamanIn(ApiModel):
    intensities: list[float] = Field(min_length=10, max_length=5000)


@router.post("/raman/classify")
def raman_classify(body: RamanIn, user: dict = Depends(current_user)):
    if RAMAN is None:
        raise HTTPException(503, "Raman model not trained. Run: python scripts/train_raman.py")
    n = len(RAMAN.shifts)
    x = np.asarray(body.intensities, float)
    if len(x) != n:
        raise HTTPException(422, f"Expected {n} intensity values ({RAMAN.shifts[0]}-{RAMAN.shifts[-1]} cm-1, step 1), got {len(x)}.")
    if not np.isfinite(x).all():
        raise HTTPException(422, "Intensities must be finite numbers.")
    return RAMAN.predict(x)


@router.get("/raman/sample")
def raman_sample(user: dict = Depends(current_user)):
    """A random held-out spectrum with its true labels, so the page can be tried without any file."""
    global _DEMO
    if _DEMO is None:
        _DEMO = _json(ROOT / "models/raman_v1/demo_spectra.json")
    if not _DEMO or RAMAN is None:
        raise HTTPException(503, "Raman model not trained. Run: python scripts/train_raman.py")
    s = random.choice(_DEMO)
    return {"shifts": [int(v) for v in RAMAN.shifts], "intensities": s["spectrum"],
            "true": {"color_group": s["Color_Group"], "exposure_week": str(s["Exposure_Week"])}}


@router.get("/raman/info")
def raman_info(user: dict = Depends(current_user)):
    info = _json(ROOT / "models/raman_v1/metrics.json")
    if info is None:
        return {"loaded": False, "message": "Raman model not trained. Run: python scripts/train_raman.py"}
    for task in (info.get("tasks") or {}).values():
        cv = (task.get("cv_accuracy_by_model") or {}).get(task.get("chosen_model"))
        if cv is not None:
            task["cv_accuracy"] = cv
    return {"loaded": True, **info}
