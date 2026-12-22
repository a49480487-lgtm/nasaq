"""Chance-constrained recipe design: choose a recipe by its probability of passing tolerance.

The v1 search minimised a weighted sum of predicted dE00 and cost. That has two defects a
reviewer can see immediately:

  * it treats a predicted dE00 of 0.8 and a predicted dE00 of 0.8 with a +/-1.5 band as
    equally good, although one is far more likely to pass the customer's tolerance;
  * with a monotone process model it drove salt, alkali, temperature and time to their
    upper bounds, because nothing in the objective priced them.

This module scores a recipe by P(dE00 <= tolerance), taken from the conformal calibrator
fitted on held-out dyeings, and prices the whole process through CostModel. The search
runs differential evolution over dye concentrations and, optionally, the five process
settings, inside a physical window that has interior optima (configs/process_ranges.yaml).

The output is a Pareto set over (cost, P(pass)) plus three labelled picks, and every
candidate carries the upper bound on dE00 so the interface can show the risk rather than
a single number.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import differential_evolution

from ..core.color import delta_e2000, lab_to_hex
from ..core.kubelka_munk import DYE_NAMES
from ..models.base import FEATURES, ForwardModel
from ..uncertainty.conformal import ConformalCalibrator
from ..utils.config import load_config
from .cost import CostModel

PROCESS_NAMES = FEATURES[3:]
DEFAULT_TOLERANCE = 1.0


@dataclass
class Candidate:
    recipe: dict
    process: dict
    lab: list
    sigma: float
    de: float
    bound: float
    p_pass: float
    cost: float
    cost_breakdown: dict
    on_front: bool = False

    def to_dict(self) -> dict:
        return {
            "recipe": {k: round(float(v), 3) for k, v in self.recipe.items()},
            "process": {k: round(float(v), 2) for k, v in self.process.items()},
            "lab": [round(float(v), 2) for v in self.lab],
            "hex": lab_to_hex(np.asarray(self.lab, float)),
            "deltaE": round(float(self.de), 3),
            "bound90": round(float(self.bound), 3),
            "pPass": round(float(self.p_pass), 3),
            "cost": round(float(self.cost), 4),
            "costBreakdown": {k: round(float(v), 4) for k, v in self.cost_breakdown.items()},
            "onFront": bool(self.on_front),
        }


def _process_cfg() -> dict:
    return load_config("process_ranges")["process"]


def process_bounds() -> dict:
    cfg = _process_cfg()
    return {n: (float(cfg[n]["min"]), float(cfg[n]["max"])) for n in PROCESS_NAMES}


def process_defaults() -> dict:
    cfg = _process_cfg()
    return {n: float(cfg[n]["default"]) for n in PROCESS_NAMES}


def _front(cost, p_pass):
    """Non-dominated mask over (cost, -p_pass): lower cost and higher pass probability.

    Vectorised: sort by cost, then a point survives only if no cheaper point has at
    least its pass probability.
    """
    cost = np.asarray(cost, float); p = np.asarray(p_pass, float)
    if len(cost) == 0:
        return np.zeros(0, bool)
    order = np.lexsort((-p, cost))
    best = -np.inf
    keep_sorted = np.zeros(len(cost), bool)
    for rank, idx in enumerate(order):
        if p[idx] > best:
            keep_sorted[rank] = True
            best = p[idx]
    keep = np.zeros(len(cost), bool)
    keep[order[keep_sorted]] = True
    return keep


def optimise(target_lab, model: ForwardModel, calibrator: ConformalCalibrator,
             cost_model: CostModel | None = None, tolerance: float = DEFAULT_TOLERANCE,
             optimize_process: bool = True, available=tuple(DYE_NAMES),
             family: str | None = None, seed: int = 42, fixed_process: dict | None = None) -> dict:
    """Return candidates, a Pareto front and three labelled recommendations."""
    target = np.asarray(target_lab, float).reshape(1, 3)
    cost_model = cost_model or CostModel.default()
    dye_cfg = load_config("dyes")["dyes"]
    proc_b = process_bounds()
    proc_d = process_defaults()
    used = [i for i, n in enumerate(DYE_NAMES) if n in available]
    bounds = [(0.0, float(dye_cfg[DYE_NAMES[i]]["max_pct"])) for i in used]
    if optimize_process:
        bounds += [proc_b[n] for n in PROCESS_NAMES]

    def expand(v):
        v = np.atleast_2d(v)
        X = np.zeros((len(v), len(FEATURES)))
        for j, i in enumerate(used):
            X[:, i] = v[:, j]
        fixed = fixed_process or proc_d
        X[:, 3:] = v[:, len(used):] if optimize_process else np.array([float(fixed[n]) for n in PROCESS_NAMES])
        return X

    def evaluate(v):
        X = expand(v)
        mean, std = model.predict_with_uncertainty(X)
        sigma = np.sqrt((std ** 2).sum(1))
        de = delta_e2000(mean, target)
        bound = calibrator.bound(sigma, family)
        p = calibrator.p_pass_margin(tolerance - de, sigma, family)
        cost = cost_model.per_kg(X[:, :3], X[:, 3:])
        return X, mean, sigma, de, bound, p, cost

    archive = []
    rng = np.random.default_rng(seed)

    def run(objective, maxiter=45, popsize=12):
        def f(x):
            _, _, _, de, _, p, cost = evaluate(x.T)
            archive.append(x.T.copy())
            return objective(de, p, cost)
        differential_evolution(f, bounds, popsize=popsize, maxiter=maxiter, tol=1e-4, seed=seed,
                               polish=False, vectorized=True, updating="deferred")

    # 1. risk-first: maximise P(pass), cost is a tie-breaker
    for w in (0.0, 0.25, 0.75):
        run(lambda de, p, c, w=w: (1.0 - p) + w * c)
    # 2. cost-first subject to a pass probability of 90% and 95%
    for floor in (0.90, 0.95):
        run(lambda de, p, c, floor=floor: c + 50.0 * np.maximum(0.0, floor - p))
    # 3. closest colour, for the case where nothing passes
    run(lambda de, p, c: de)

    V = np.round(np.vstack(archive), 4)
    V = np.unique(V, axis=0)
    X, mean, sigma, de, bound, p, cost = evaluate(V)
    # When nothing can pass, the (cost, P) front collapses onto the cheapest recipe,
    # which is useless. In that case rank by colour error instead and say so in the output.
    best_p = float(np.max(p)) if len(p) else 0.0
    achievable = bool(best_p >= float(calibrator.nominal))
    keep = _front(cost, p) if achievable else _front(cost, -de)
    front_idx = np.flatnonzero(keep)
    best_de_idx = np.argsort(de)[:24]
    rest_idx = np.flatnonzero(~keep)
    if len(rest_idx) > 40:
        rest_idx = rng.choice(rest_idx, 40, replace=False)
    sel = np.unique(np.concatenate([front_idx, best_de_idx, rest_idx]))
    V, X, mean, sigma, de, bound, p, cost, keep = (a[sel] for a in (V, X, mean, sigma, de, bound, p, cost, keep))
    order = np.lexsort((de, cost))
    V, X, mean, sigma, de, bound, p, cost, keep = (a[order] for a in (V, X, mean, sigma, de, bound, p, cost, keep))

    cands = []
    for i in range(len(V)):
        proc = {n: float(X[i, 3 + j]) for j, n in enumerate(PROCESS_NAMES)}
        cands.append(Candidate(
            recipe={DYE_NAMES[k]: float(X[i, k]) for k in range(3)},
            process=proc, lab=[float(v) for v in mean[i]], sigma=float(sigma[i]),
            de=float(de[i]), bound=float(bound[i]), p_pass=float(p[i]), cost=float(cost[i]),
            cost_breakdown={k: float(np.ravel(v)[0]) for k, v in
                            cost_model.breakdown(X[i:i + 1, :3], X[i:i + 1, 3:]).items() if k != "total"},
            on_front=bool(keep[i]),
        ))

    front = [c for c in cands if c.on_front]
    if achievable:
        best = max(front, key=lambda c: (c.p_pass, -c.de, -c.cost)) if front else cands[0]
    else:
        best = min(cands, key=lambda c: c.de)
    passing = [c for c in front if c.p_pass >= 0.90] or [c for c in cands if c.p_pass >= 0.90]
    cheapest = min(passing, key=lambda c: c.cost) if passing else None
    pool = [c for c in front if c.de <= best.de + 1.0] or front
    if pool:
        dmin, dr = min(c.de for c in pool), max(1e-6, np.ptp([c.de for c in pool]))
        cmin, cr = min(c.cost for c in pool), max(1e-6, np.ptp([c.cost for c in pool]))
        balanced = min(pool, key=lambda c: float(np.hypot((c.de - dmin) / dr, (c.cost - cmin) / cr)))
    else:
        balanced = best

    if cheapest is None:
        cheapest = min(front, key=lambda c: c.cost) if front else best

    # the cost card may only claim to pass when a recipe actually clears the target
    cost_label = "Lowest cost that passes" if passing else "Cheapest option"

    picks, seen = [], set()
    for kind, label, cand in (("accuracy", "Best match", best),
                              ("balanced", "Balanced", balanced),
                              ("cost", cost_label, cheapest)):
        if cand is None or id(cand) in seen:
            continue
        seen.add(id(cand))
        picks.append({"kind": kind, "label": label, **cand.to_dict()})

    return {
        "achievable": achievable,
        "bestPPass": round(best_p, 3),
        "nominal": float(calibrator.nominal),
        "candidates": [c.to_dict() for c in cands],
        "front": [c.to_dict() for c in front],
        "recommendations": picks,
        "tolerance": float(tolerance),
        "nominal": float(calibrator.nominal),
        "processBounds": {k: list(v) for k, v in proc_b.items()},
        "processOptima": {n: float(_process_cfg()[n].get("optimum", proc_d[n])) for n in PROCESS_NAMES},
        "processNotes": {n: str(_process_cfg()[n].get("monotonic", "")) for n in PROCESS_NAMES},
        "costModel": cost_model.to_dict(),
        "optimizeProcess": bool(optimize_process),
    }


def closest_reachable(target_lab, model: ForwardModel, process: dict, seed: int = 42,
                      max_pct: float = 3.0) -> dict:
    """The closest colour the available dyes can reach at the given process settings."""
    target = np.asarray(target_lab, float).reshape(1, 3)
    proc = np.array([process[n] for n in PROCESS_NAMES], float)

    def f(x):
        conc = max_pct * x.T ** 2
        X = np.column_stack([conc, np.tile(proc, (len(conc), 1))])
        return delta_e2000(model.predict(X), target)

    res = differential_evolution(f, [(0.0, 1.0)] * 3, popsize=12, maxiter=60, tol=1e-3, seed=seed,
                                 polish=False, vectorized=True, updating="deferred")
    conc = np.round(max_pct * res.x.reshape(1, 3) ** 2, 3)
    lab = model.predict(np.column_stack([conc, proc.reshape(1, -1)]))
    return {
        "best_delta_e": round(float(delta_e2000(lab, target)[0]), 3),
        "closest_hex": lab_to_hex(lab[0]),
        "closest_lab": dict(zip("Lab", map(float, lab[0]))),
        "recipe": {"yellow": float(conc[0, 0]), "red": float(conc[0, 1]), "blue": float(conc[0, 2])},
    }
