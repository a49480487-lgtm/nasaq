"""Search used by the web UI.

v2 delegates to the chance-constrained optimiser (optimization/chance.py) and keeps the
response shape the frontend already consumes, adding the calibrated fields:

  bound90   upper bound on the realised dE00 at the calibrated level
  pPass     probability that the recipe meets the requested tolerance
  costBreakdown  dyes, salt, alkali, water, energy, machine time

The cost model prices water, energy and machine time, so a process setting that buys a
little accuracy at 80 C now has to pay for it.
"""
from dataclasses import dataclass

import numpy as np

from ..core.color import lab_to_hex
from ..models.base import ForwardModel
from ..models.registry import get_calibrator
from .chance import closest_reachable as _closest, optimise, process_bounds, process_defaults
from .cost import CostModel

MAX_PCT_PER_DYE = 3.0
MAX_CANDIDATES = 700


@dataclass
class Process:
    salt: float
    alkali: float
    temperature: float
    time: float
    liquorRatio: float

    def vector(self):
        return np.array([self.salt, self.alkali, self.temperature, self.time, self.liquorRatio], float)

    def as_dict(self):
        return {"salt_gL": self.salt, "alkali_gL": self.alkali, "temp_C": self.temperature,
                "time_min": self.time, "liquor_ratio": self.liquorRatio}


def cost_model_for(prices: dict | None) -> CostModel:
    cm = CostModel.default()
    if prices:
        for slot in ("yellow", "red", "blue"):
            if slot in prices:
                cm.dye_price[slot] = float(prices[slot])
        for k in ("salt", "alkali"):
            if k in prices:
                setattr(cm, f"{k}_price", float(prices[k]))
    return cm


def explore(target_lab, model: ForwardModel, process: Process, prices: dict, max_delta_e: float, seed: int = 42):
    cal = get_calibrator()
    cm = cost_model_for(prices)
    out = optimise(target_lab, model, cal, cm, tolerance=max_delta_e, optimize_process=False,
                   fixed_process=process.as_dict(), seed=seed)

    cands = []
    for i, c in enumerate(out["candidates"]):
        cands.append({
            "id": f"C{i + 1:04d}",
            "recipe": c["recipe"],
            "hex": c["hex"],
            "lab": {"L": c["lab"][0], "a": c["lab"][1], "b": c["lab"][2]},
            "deltaE": c["deltaE"],
            "cost": c["cost"],
            "uncertainty": c["bound90"],
            "pPass": c["pPass"],
            "onFront": c["onFront"],
            "costBreakdown": c["costBreakdown"],
        })
    front_ids = {c["id"] for c in cands if c["onFront"]}
    if len(front_ids) > 24:
        keep = set(list(sorted(front_ids))[::max(1, len(front_ids) // 24)]) | front_ids
        front_ids = keep
    for c in cands:
        c["onFront"] = c["onFront"] and c["id"] in front_ids

    by_kind = {r.get("kind"): r for r in out["recommendations"]}
    summaries = {
        "accuracy": f"Highest chance of passing dE00 <= {max_delta_e:.1f}.",
        "balanced": "Best accuracy for the cost.",
        "cost": f"Cheapest recipe that clears {int(round(cal.nominal * 100))}% confidence on dE00 <= {max_delta_e:.1f}.",
        "cost_unreachable": "Cheapest recipe available, but it misses the target here.",
    }

    def pick(kind):
        r = by_kind.get(kind)
        if r is None:
            return None
        cand = {"id": "R-" + kind, "recipe": r["recipe"], "hex": r["hex"],
                "lab": {"L": r["lab"][0], "a": r["lab"][1], "b": r["lab"][2]},
                "deltaE": r["deltaE"], "cost": r["cost"], "uncertainty": r["bound90"],
                "pPass": r["pPass"], "onFront": True, "costBreakdown": r["costBreakdown"],
                "process": r["process"]}
        summary = summaries[kind]
        if kind == "cost" and r.get("label") != "Lowest cost that passes":
            summary = summaries["cost_unreachable"]
        return {"kind": kind, "label": r.get("label"), "summary": summary, "candidate": cand}

    recs = [x for x in (pick("accuracy"), pick("balanced"), pick("cost")) if x]
    fields = ("id", "recipe", "hex", "lab", "deltaE", "uncertainty", "pPass", "cost", "onFront")
    slim = [{k: c[k] for k in fields} for c in cands]
    if len(slim) > 60:
        step = max(1, len(slim) // 60)
        slim = slim[::step][:60]
    front_slim = [c for c in slim if c["onFront"]]
    return {"achievable": out["achievable"], "bestPPass": out.get("bestPPass"),
            "nominal": out.get("nominal"), "candidates": slim, "front": front_slim, "recommendations": recs,
            "tolerance": float(max_delta_e), "nominal": float(cal.nominal),
            "processBounds": {k: list(v) for k, v in process_bounds().items()},
            "processOptima": out["processOptima"], "processNotes": out["processNotes"],
            "costModel": out["costModel"]}


def closest_reachable(target_lab, model: ForwardModel, process: Process, seed: int = 42) -> dict:
    return _closest(target_lab, model, process.as_dict(), seed=seed, max_pct=MAX_PCT_PER_DYE)
