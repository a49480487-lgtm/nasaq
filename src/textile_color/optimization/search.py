"""Inverse search: target colour -> recipes (Differential Evolution + cost trade-off).

recommend() runs one DE per cost weight, pools the results, keeps the non-dominated
(deltaE, cost) set, and returns up to 3 labelled picks: best match / balanced / lowest cost.
Works with ANY ForwardModel (mock physics now, real hybrid later) - no code change.
"""
from dataclasses import dataclass, asdict
import numpy as np
from scipy.optimize import differential_evolution

from ..core.color import delta_e2000, lab_to_hex
from ..core.kubelka_munk import DYE_NAMES
from ..models.base import ForwardModel, FEATURES
from ..utils.config import load_config
from .cost import recipe_cost, price_vector
from .pareto import non_dominated

PROCESS_NAMES = FEATURES[3:]


@dataclass
class Recommendation:
    label: str
    recipe: dict            # {"yellow": %, "red": %, "blue": %}
    process: dict           # {"salt_gL": ..., ...}
    lab_pred: list          # predicted [L, a, b]
    delta_e: float
    cost: float
    uncertainty: float      # mean predicted std over L,a,b (0 if model gives none)
    meets_tolerance: bool
    hex_target: str
    hex_pred: str

    def to_dict(self):
        return asdict(self)


def _process_cfg():
    return load_config("process_ranges")["process"]


def recommend(target_lab, model: ForwardModel, available=tuple(DYE_NAMES),
              max_delta_e=None, optimize_process=False, seed=None, cost_weights=None):
    de_cfg = load_config("optimizer")
    dye_cfg = load_config("dyes")["dyes"]
    proc = _process_cfg()
    max_delta_e = max_delta_e if max_delta_e is not None else de_cfg["default_max_delta_e"]
    cost_weights = cost_weights if cost_weights is not None else de_cfg["cost_weights"]
    seed = de_cfg["differential_evolution"]["seed"] if seed is None else seed
    cost_ref = load_config("dyes")["cost_reference"]
    decimals = de_cfg["recipe_decimals"]
    target = np.asarray(target_lab, float).reshape(1, 3)

    used = [i for i, n in enumerate(DYE_NAMES) if n in available]
    if not used:
        raise ValueError("at least one dye must be available")
    bounds = [(0.0, dye_cfg[DYE_NAMES[i]]["max_pct"]) for i in used]
    if optimize_process:
        bounds += [(proc[n]["min"], proc[n]["max"]) for n in PROCESS_NAMES]
    fixed_process = np.array([proc[n]["default"] for n in PROCESS_NAMES], float)

    def expand(v):                     # v (n, n_vars) -> X (n, 8)
        n = len(v)
        X = np.zeros((n, 8))
        for j, i in enumerate(used):
            X[:, i] = v[:, j]
        X[:, 3:] = v[:, len(used):] if optimize_process else fixed_process
        return X

    def evaluate(v):
        X = expand(np.atleast_2d(v))
        lab = model.predict(X)
        return X, lab, delta_e2000(lab, target), recipe_cost(X[:, :3])

    cands = []
    for lam in cost_weights:
        def objective(x, lam=lam):     # x: (n_vars, S) because vectorized=True
            _, _, de, cost = evaluate(x.T)
            return de + lam * cost / cost_ref
        c = de_cfg["differential_evolution"]
        res = differential_evolution(objective, bounds, popsize=c["popsize"], maxiter=c["maxiter"],
                                     tol=c["tol"], seed=seed, polish=False,
                                     vectorized=True, updating="deferred")
        v = res.x.reshape(1, -1).copy()
        v[:, :len(used)] = np.round(v[:, :len(used)], decimals)   # practical recipes
        cands.append(v[0])

    # cheapest recipe that stays inside the tolerance (explicit constraint via penalty)
    for tol in (max_delta_e, 0.5 * max_delta_e):
        def objective_tol(x, tol=tol):
            _, _, de_, cost_ = evaluate(x.T)
            return cost_ / cost_ref + 50.0 * np.maximum(0.0, de_ - tol)
        c = de_cfg["differential_evolution"]
        res = differential_evolution(objective_tol, bounds, popsize=c["popsize"], maxiter=c["maxiter"],
                                     tol=c["tol"], seed=seed, polish=False,
                                     vectorized=True, updating="deferred")
        v = res.x.reshape(1, -1).copy()
        v[:, :len(used)] = np.round(v[:, :len(used)], decimals)
        cands.append(v[0])

    V = np.unique(np.round(np.array(cands), 6), axis=0)
    X, lab, de, cost = evaluate(V)
    keep = non_dominated(np.column_stack([de, cost]))
    X, lab, de, cost = X[keep], lab[keep], de[keep], cost[keep]
    mean, std = model.predict_with_uncertainty(X)
    order = np.argsort(de)
    X, lab, de, cost, std = X[order], lab[order], de[order], cost[order], std[order]

    feasible = np.where(de <= max_delta_e)[0]
    picks = {"Best match": 0}
    if len(feasible):
        picks["Lowest cost"] = int(feasible[np.argmin(cost[feasible])])
        f = feasible
        dn = (de[f] - de[f].min()) / max(np.ptp(de[f]), 1e-9)
        cn = (cost[f] - cost[f].min()) / max(np.ptp(cost[f]), 1e-9)
        picks["Balanced"] = int(f[np.argmin(np.hypot(dn, cn))])

    out, seen = [], set()
    for label in ("Best match", "Balanced", "Lowest cost"):
        if label not in picks or picks[label] in seen:
            continue
        k = picks[label]; seen.add(k)
        out.append(Recommendation(
            label=label,
            recipe={DYE_NAMES[i]: float(X[k, i]) for i in range(3)},
            process={n: float(X[k, 3 + j]) for j, n in enumerate(PROCESS_NAMES)},
            lab_pred=[float(x) for x in lab[k]],
            delta_e=float(de[k]), cost=float(cost[k]),
            uncertainty=float(std[k].mean()), meets_tolerance=bool(de[k] <= max_delta_e),
            hex_target=lab_to_hex(target[0]), hex_pred=lab_to_hex(lab[k]),
        ))
    return out
