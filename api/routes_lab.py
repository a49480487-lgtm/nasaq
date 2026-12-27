import itertools
import json
from typing import Literal

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from scipy.optimize import least_squares

from textile_color.core.color import WL, delta_e2000, hex_to_lab, hex_to_rgb, lab_to_hex, reflectance_to_lab
from textile_color.core.kubelka_munk import K_DYES, K_FABRIC, ks_to_reflectance

from . import db
from .auth import current_user

router = APIRouter(prefix="/api/lab")
SLOTS = {"yellow": 0, "red": 1, "blue": 2}
MIN_TRIALS = 5


def connect():
    c = db.connect()
    c.execute("CREATE TABLE IF NOT EXISTS lab_trials (id INTEGER PRIMARY KEY, user_id INTEGER, data TEXT, status TEXT DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')))")
    c.execute("CREATE TABLE IF NOT EXISTS factory_versions (id INTEGER PRIMARY KEY, user_id INTEGER, data TEXT, active INTEGER, created_at TEXT DEFAULT (datetime('now')))")
    return c


def estimated_ks(hex_color):
    rgb = np.array([hex_to_rgb(hex_color)[k] for k in "rgb"], float) / 255
    linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    basis = np.stack([np.exp(-0.5 * ((WL - m) / 45) ** 2) for m in (610, 540, 455)])
    reflectance = np.clip(linear @ (basis / basis.sum(axis=0)), 0.02, 0.9)
    return np.maximum((1 - reflectance) ** 2 / (2 * reflectance) - K_FABRIC, 0) / 1.5


def library(user_id):
    with connect() as c:
        rows = c.execute(
            "SELECT d.*, s.wavelengths_json, s.ks_values_json FROM reactive_dyes d LEFT JOIN dye_spectra s ON s.dye_id = d.id WHERE d.user_id IS NULL OR d.user_id = ?",
            (user_id,),
        ).fetchall()
    dyes = []
    for r in rows:
        if r["model_slot"] in SLOTS:
            ks, source = K_DYES[SLOTS[r["model_slot"]]], "calibrated"
        elif r["ks_values_json"]:
            ks, source = np.interp(WL, json.loads(r["wavelengths_json"]), json.loads(r["ks_values_json"])), "spectrum"
        else:
            ks, source = estimated_ks(r["hex"]), "estimate"
        dyes.append({"id": r["id"], "name": r["commercial_name"], "price": r["price_usd_kg"], "max": r["max_pct_owf"], "ks": ks, "source": source})
    return dyes


def active_version(user_id):
    with connect() as c:
        row = c.execute("SELECT * FROM factory_versions WHERE user_id = ? AND active = 1 ORDER BY id DESC", (user_id,)).fetchone()
    return {"id": row["id"], **json.loads(row["data"])} if row else None


def fit(dyes, goal):
    ks = np.stack([d["ks"] for d in dyes])
    upper = np.array([d["max"] for d in dyes])

    def lab(conc):
        return np.ravel(reflectance_to_lab(ks_to_reflectance(K_FABRIC + conc @ ks)))

    result = least_squares(lambda x: lab(x) - goal, upper * 0.25, bounds=(0, upper), max_nfev=25)
    return result.x, lab(result.x)


class MatchIn(BaseModel):
    target_hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")


@router.post("/match")
def match(body: MatchIn, user: dict = Depends(current_user)):
    target = np.ravel(hex_to_lab(body.target_hex))
    version = active_version(user["id"])
    offset = np.array(version["offset"]) if version else np.zeros(3)
    found = []
    dyes = library(user["id"])[:16]
    for size in (1, 2, 3):
        for combo in itertools.combinations(dyes, size):
            estimate = any(d["source"] == "estimate" for d in combo)
            shift = np.zeros(3) if estimate else offset
            conc, raw = fit(combo, target - shift)
            predicted = raw + shift
            found.append({
                "dyes": [{"name": d["name"], "pct": round(float(p), 3), "source": d["source"]} for d, p in zip(combo, conc) if p > 0.005],
                "predicted_hex": str(lab_to_hex(predicted)),
                "raw_lab": [round(float(v), 2) for v in raw],
                "delta_e": round(float(np.ravel(delta_e2000(predicted, target))[0]), 2),
                "cost": round(float(sum(p / 100 * d["price"] for d, p in zip(combo, conc))), 3),
                "estimate": estimate,
            })
    found.sort(key=lambda r: (r["delta_e"] > 1, r["cost"] if r["delta_e"] <= 1 else r["delta_e"]))
    unique = {}
    for r in found:
        unique.setdefault(tuple(sorted(d["name"] for d in r["dyes"])), r)
    found = list(unique.values())
    measured = [r for r in found if not r["estimate"]][:3]
    return {"measured": measured, "estimated": [r for r in found if r["estimate"]][:3], "factory_version": version["id"] if version else None}


class TrialIn(BaseModel):
    shade: str = Field(min_length=1, max_length=80)
    target_hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    recipe: list[dict]
    raw_lab: list[float] = Field(min_length=3, max_length=3)
    estimate: bool
    L: float = Field(ge=0, le=100)
    a: float = Field(ge=-128, le=127)
    b: float = Field(ge=-128, le=127)


@router.get("/trials")
def trials(user: dict = Depends(current_user)):
    with connect() as c:
        rows = c.execute("SELECT * FROM lab_trials WHERE user_id = ? ORDER BY id DESC", (user["id"],)).fetchall()
    return {"trials": [{"id": r["id"], "status": r["status"], **json.loads(r["data"])} for r in rows], "version": active_version(user["id"])}


@router.post("/trials", status_code=201)
def add_trial(body: TrialIn, user: dict = Depends(current_user)):
    actual = np.array([body.L, body.a, body.b])
    gap = float(np.ravel(delta_e2000(actual, np.array(body.raw_lab)))[0])
    if not body.estimate and gap > 20:
        raise HTTPException(422, "The measurement is very far from the prediction. Check the reading and the sample.")
    data = body.model_dump()
    data["delta_e"] = round(float(np.ravel(delta_e2000(actual, np.ravel(hex_to_lab(body.target_hex))))[0]), 2)
    with connect() as c:
        c.execute("INSERT INTO lab_trials (user_id, data) VALUES (?, ?)", (user["id"], json.dumps(data)))
    return {"ok": True}


class ReviewIn(BaseModel):
    status: Literal["verified", "rejected"]


@router.post("/trials/{trial_id}/review")
def review(trial_id: int, body: ReviewIn, user: dict = Depends(current_user)):
    with connect() as c:
        done = c.execute("UPDATE lab_trials SET status = ? WHERE id = ? AND user_id = ?", (body.status, trial_id, user["id"])).rowcount
    if not done:
        raise HTTPException(404, "Trial not found.")
    return {"ok": True}


def mean_error(pairs, offsets):
    return float(np.mean([np.ravel(delta_e2000(actual, raw + off))[0] for (raw, actual), off in zip(pairs, offsets)]))


@router.post("/learn")
def learn(user: dict = Depends(current_user)):
    with connect() as c:
        rows = c.execute("SELECT data FROM lab_trials WHERE user_id = ? AND status = 'verified'", (user["id"],)).fetchall()
    pairs = [(np.array(d["raw_lab"]), np.array([d["L"], d["a"], d["b"]])) for d in (json.loads(r["data"]) for r in rows) if not d["estimate"]]
    n = len(pairs)
    if n < MIN_TRIALS:
        raise HTTPException(422, f"Needs {MIN_TRIALS} verified trials with measured dyes. You have {n}.")
    gaps = np.array([actual - raw for raw, actual in pairs])

    def shrunk(sample):
        return sample.mean(axis=0) * len(sample) / (len(sample) + 5)

    current = active_version(user["id"])
    base = np.array(current["offset"]) if current else np.zeros(3)
    before = mean_error(pairs, [base] * n)
    after = mean_error(pairs, [shrunk(np.delete(gaps, i, axis=0)) for i in range(n)])
    accepted = after < before
    if accepted:
        data = {"offset": [round(float(v), 3) for v in shrunk(gaps)], "n": n, "before": round(before, 2), "after": round(after, 2)}
        with connect() as c:
            c.execute("UPDATE factory_versions SET active = 0 WHERE user_id = ?", (user["id"],))
            c.execute("INSERT INTO factory_versions (user_id, data, active) VALUES (?, ?, 1)", (user["id"], json.dumps(data)))
    return {"accepted": accepted, "before": round(before, 2), "after": round(after, 2), "n": n}


@router.post("/rollback")
def rollback(user: dict = Depends(current_user)):
    with connect() as c:
        c.execute("UPDATE factory_versions SET active = 0 WHERE user_id = ?", (user["id"],))
    return {"ok": True}
