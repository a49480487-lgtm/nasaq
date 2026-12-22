"""Cotton Reactive Dyeing AI Engine:
- 10 canonical base cotton colors x 6 shades (Very Light -> Deep)
- 1-dye, 2-dye, and 3-dye Reactive Dye recipe prediction
- Technical dyeing process recommendation (water, liquor ratio, salt, alkali, temp, time, pH)
  conditioned on cotton fabric type, GSM, fabric weight, and shade depth.
"""
from __future__ import annotations

from dataclasses import dataclass
from itertools import combinations
import numpy as np
from scipy.optimize import differential_evolution

from .color import delta_e2000, hex_to_lab, hex_to_rgb, lab_to_hex, lab_to_rgb
from ..models.base import ForwardModel

MAX_PCT_PER_DYE = 3.0

# Cotton fabric profiles with typical GSM ranges and liquor-ratio adjustments
COTTON_FABRICS: list[dict] = [
    {
        "id": "cotton_single_jersey",
        "name": "Cotton Single Jersey",
        "name_ar": "قطن سنجل جيرسيه",
        "default_gsm": 180,
        "gsm_range": [120, 220],
        "liquor_ratio_offset": 0,
        "uptake_factor": 1.00,
        "notes": "Standard knitted cotton; uniform reactive dye exhaustion at 1:10 liquor ratio.",
    },
    {
        "id": "cotton_interlock",
        "name": "Cotton Interlock",
        "name_ar": "قطن إنترلوك",
        "default_gsm": 220,
        "gsm_range": [180, 280],
        "liquor_ratio_offset": 0,
        "uptake_factor": 1.02,
        "notes": "Double-knit cotton; slightly higher dye uptake and levelness.",
    },
    {
        "id": "cotton_twill",
        "name": "Cotton Twill",
        "name_ar": "قطن تويل (جبردين)",
        "default_gsm": 250,
        "gsm_range": [200, 340],
        "liquor_ratio_offset": 1,
        "uptake_factor": 0.97,
        "notes": "Dense woven cotton; slightly higher liquor ratio and longer fixation aid penetration.",
    },
    {
        "id": "cotton_poplin",
        "name": "Combed Cotton Poplin",
        "name_ar": "قطن بوبلين ممشط",
        "default_gsm": 130,
        "gsm_range": [100, 165],
        "liquor_ratio_offset": -1,
        "uptake_factor": 1.01,
        "notes": "Lightweight woven combed cotton; rapid wetting and efficient lower liquor ratio.",
    },
    {
        "id": "cotton_fleece",
        "name": "Cotton Fleece (3-Thread)",
        "name_ar": "قطن ميلتون / فليس",
        "default_gsm": 310,
        "gsm_range": [260, 400],
        "liquor_ratio_offset": 2,
        "uptake_factor": 0.95,
        "notes": "Heavy brushed cotton; requires higher liquor ratio (1:12) for level dyeing.",
    },
    {
        "id": "mercerized_cotton",
        "name": "Mercerized Cotton",
        "name_ar": "قطن مرسيريزيه (معالج)",
        "default_gsm": 170,
        "gsm_range": [130, 230],
        "liquor_ratio_offset": 0,
        "uptake_factor": 1.08,
        "notes": "Higher cellulose accessibility (~8% higher dye yield); adjust salt carefully.",
    },
]

# Commercial metadata for the 3 primary reactive dyes calibrated in the forward model
PRIMARY_REACTIVE_DYES: dict[str, dict] = {
    "yellow": {
        "slot": "yellow",
        "code": "D-101",
        "commercial_name": "Levafix Yellow CA",
        "ci_name": "C.I. Reactive Yellow 145 (PolyU Calibrated)",
        "manufacturer": "DyStar",
        "dye_class": "Bifunctional Reactive (MCT/VS)",
        "hex": "#F2B705",
        "default_price_usd_kg": 18.4,
    },
    "red": {
        "slot": "red",
        "code": "D-102",
        "commercial_name": "Levafix Red CA",
        "ci_name": "C.I. Reactive Red 195 (PolyU Calibrated)",
        "manufacturer": "DyStar",
        "dye_class": "Bifunctional Reactive (MCT/VS)",
        "hex": "#C1121F",
        "default_price_usd_kg": 21.6,
    },
    "blue": {
        "slot": "blue",
        "code": "D-103",
        "commercial_name": "Levafix Blue CA",
        "ci_name": "C.I. Reactive Blue 222 (PolyU Calibrated)",
        "manufacturer": "DyStar",
        "dye_class": "Bifunctional Reactive (MCT/VS)",
        "hex": "#1D3A8A",
        "default_price_usd_kg": 24.9,
    },
}

# 10 Base Cotton Colors with physically calibrated (yellow, red, blue) unit-direction ratios
# Covering 1-dye (Yellow, Red, Blue), 2-dye (Orange, Green, Purple), and 3-dye (Olive, Brown, Navy, Charcoal)
BASE_COLORS_SPEC: list[dict] = [
    {"id": "yellow",   "name": "Yellow",   "name_ar": "أصفر",      "ratios": (1.00, 0.00, 0.00), "dye_count": 1},
    {"id": "red",      "name": "Red",      "name_ar": "أحمر",      "ratios": (0.00, 1.00, 0.00), "dye_count": 1},
    {"id": "blue",     "name": "Blue",     "name_ar": "أزرق",      "ratios": (0.00, 0.00, 1.00), "dye_count": 1},
    {"id": "orange",   "name": "Orange",   "name_ar": "برتقالي",   "ratios": (0.68, 0.32, 0.00), "dye_count": 2},
    {"id": "green",    "name": "Green",    "name_ar": "أخضر",      "ratios": (0.55, 0.00, 0.45), "dye_count": 2},
    {"id": "purple",   "name": "Purple",   "name_ar": "بنفسجي",    "ratios": (0.00, 0.56, 0.44), "dye_count": 2},
    {"id": "olive",    "name": "Olive",    "name_ar": "زيتوني",    "ratios": (0.58, 0.14, 0.28), "dye_count": 3},
    {"id": "brown",    "name": "Brown",    "name_ar": "بني",       "ratios": (0.46, 0.38, 0.16), "dye_count": 3},
    {"id": "navy",     "name": "Navy",     "name_ar": "كحلي",      "ratios": (0.12, 0.20, 0.68), "dye_count": 3},
    {"id": "charcoal", "name": "Charcoal", "name_ar": "رمادي / فحمي", "ratios": (0.31, 0.31, 0.38), "dye_count": 3},
]

# 6 shade levels per color from Very Light (pastel) to Deep (dark)
SHADE_LEVELS: list[dict] = [
    {"id": "very_light", "name": "Very Light", "name_ar": "فاتح جداً",  "depth": "Light",  "scale": 0.12},
    {"id": "light",      "name": "Light",      "name_ar": "فاتح",       "depth": "Light",  "scale": 0.32},
    {"id": "med_light",  "name": "Med-Light",  "name_ar": "متوسط فاتح", "depth": "Medium", "scale": 0.68},
    {"id": "medium",     "name": "Medium",     "name_ar": "متوسط",      "depth": "Medium", "scale": 1.25},
    {"id": "dark",       "name": "Dark",       "name_ar": "داكن",       "depth": "Dark",   "scale": 2.15},
    {"id": "deep",       "name": "Deep",       "name_ar": "داكن جداً",  "depth": "Dark",   "scale": 3.40},
]


def get_cotton_fabric(fabric_id: str) -> dict:
    for f in COTTON_FABRICS:
        if f["id"] == fabric_id:
            return f
    return COTTON_FABRICS[0]


def recommend_process_conditions(
    total_dye_pct: float,
    fabric_type: str = "cotton_single_jersey",
    gsm: float = 180.0,
    fabric_weight_kg: float = 100.0,
) -> dict:
    """Starting process for a shade depth, inside the physical window of the model.

    These are starting points, not optima: the chance-constrained search is what moves a
    recipe to its best process. Values sit inside the window in configs/process_ranges.yaml
    (salt 20-80 g/L, Na2CO3 5-20 g/L, 50-80 C, 30-90 min, 1:6-1:20), so a dyer is never
    handed a setting outside what the model was built for.
    """
    from ..utils.config import load_config
    cfg = load_config("process_ranges")["process"]

    def clip(name, v):
        return float(np.clip(v, cfg[name]["min"], cfg[name]["max"]))

    fabric = get_cotton_fabric(fabric_type)
    gsm = float(np.clip(gsm, 80.0, 500.0))
    fabric_weight_kg = max(0.1, float(fabric_weight_kg))

    if total_dye_pct < 0.5:
        shade_depth, salt_gL, alkali_gL, temp_C, time_min, ph = "Light", 35.0, 8.0, 60.0, 45.0, 10.8
    elif total_dye_pct < 1.5:
        shade_depth, salt_gL, alkali_gL, temp_C, time_min, ph = "Medium", 50.0, 10.0, 60.0, 60.0, 11.0
    elif total_dye_pct < 3.0:
        shade_depth, salt_gL, alkali_gL, temp_C, time_min, ph = "Dark", 62.0, 12.0, 62.0, 70.0, 11.2
    else:
        shade_depth, salt_gL, alkali_gL, temp_C, time_min, ph = "Deep", 70.0, 12.0, 62.0, 75.0, 11.4

    base_lr = 10.0 + float(fabric["liquor_ratio_offset"])
    if gsm >= 260 and base_lr < 12.0:
        base_lr += 1.0
    elif gsm <= 140 and base_lr > 8.0:
        base_lr -= 1.0
    liquor_ratio = clip("liquor_ratio", base_lr)
    if gsm >= 260:
        time_min = min(90.0, time_min + 10.0)

    salt_gL = clip("salt_gL", salt_gL)
    alkali_gL = clip("alkali_gL", alkali_gL)
    temp_C = clip("temp_C", temp_C)
    time_min = clip("time_min", time_min)

    water_liters = round(fabric_weight_kg * liquor_ratio, 1)
    return {
        "shade_depth": shade_depth,
        "fabric_type": fabric["id"],
        "fabric_name": fabric["name"],
        "fabric_name_ar": fabric["name_ar"],
        "gsm": round(gsm, 1),
        "fabric_weight_kg": round(fabric_weight_kg, 2),
        "liquor_ratio": liquor_ratio,
        "water_liters": water_liters,
        "salt": salt_gL,
        "salt_kg": round((salt_gL * water_liters) / 1000.0, 3),
        "alkali": alkali_gL,
        "alkali_kg": round((alkali_gL * water_liters) / 1000.0, 3),
        "temperature": temp_C,
        "time": time_min,
        "ph": ph,
        "notes": fabric["notes"],
    }


def build_cotton_palette(model: ForwardModel) -> list[dict]:
    """Generate the 10 base cotton colors x 6 shades evaluated directly through the forward model."""
    palette = []
    for spec in BASE_COLORS_SPEC:
        ry, rr, rb = spec["ratios"]
        shades = []
        for lvl in SHADE_LEVELS:
            # Cap each dye at MAX_PCT_PER_DYE (3.0% owf)
            c_y = round(min(MAX_PCT_PER_DYE, ry * lvl["scale"]), 3)
            c_r = round(min(MAX_PCT_PER_DYE, rr * lvl["scale"]), 3)
            c_b = round(min(MAX_PCT_PER_DYE, rb * lvl["scale"]), 3)
            total_pct = c_y + c_r + c_b
            proc = recommend_process_conditions(total_pct)
            X = np.array([[c_y, c_r, c_b, proc["salt"], proc["alkali"], proc["temperature"], proc["time"], proc["liquor_ratio"]]])
            lab = model.predict(X)[0]
            hex_code = lab_to_hex(lab)
            rgb = lab_to_rgb(lab)
            shades.append({
                "id": f"{spec['id']}_{lvl['id']}",
                "level_id": lvl["id"],
                "name": f"{lvl['name']} {spec['name']}",
                "name_ar": f"{spec['name_ar']} {lvl['name_ar']}",
                "depth": lvl["depth"],
                "hex": hex_code,
                "rgb": rgb,
                "lab": {"L": round(float(lab[0]), 2), "a": round(float(lab[1]), 2), "b": round(float(lab[2]), 2)},
                "reference_recipe": {"yellow": c_y, "red": c_r, "blue": c_b},
                "dye_count": sum(1 for v in (c_y, c_r, c_b) if v > 0.005),
            })
        palette.append({
            "id": spec["id"],
            "name": spec["name"],
            "name_ar": spec["name_ar"],
            "dye_count": spec["dye_count"],
            "swatch_hex": shades[3]["hex"],  # medium shade as representative swatch
            "shades": shades,
        })
    return palette


def _optimize_subset(
    target_lab: np.ndarray,
    model: ForwardModel,
    proc_vec: np.ndarray,
    active_indices: tuple[int, ...],
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
    """Find best dye concentrations using only the specified subset of dyes (1, 2, or 3 dyes)."""
    target = target_lab.reshape(1, 3)
    k = len(active_indices)

    def expand(u: np.ndarray) -> np.ndarray:
        # u: (n, k) in [0, 1] -> conc: (n, 3) with quadratic scaling for finer light-shade resolution
        conc = np.zeros((len(u), 3), dtype=float)
        for j, idx in enumerate(active_indices):
            conc[:, idx] = MAX_PCT_PER_DYE * (u[:, j] ** 2)
        return conc

    def objective(x: np.ndarray) -> np.ndarray:
        conc = expand(x.T)
        X = np.column_stack([conc, np.tile(proc_vec, (len(conc), 1))])
        lab = model.predict(X)
        return delta_e2000(lab, target)

    res = differential_evolution(
        objective,
        [(0.0, 1.0)] * k,
        popsize=12,
        maxiter=55,
        tol=1e-3,
        seed=seed,
        polish=False,
        vectorized=True,
        updating="deferred",
    )
    conc = np.round(expand(res.x.reshape(1, k)), 3)
    X = np.column_stack([conc, proc_vec.reshape(1, -1)])
    mean_lab, std_lab = model.predict_with_uncertainty(X)
    de = float(delta_e2000(mean_lab, target)[0])
    return conc[0], mean_lab[0], std_lab[0], de


def predict_cotton_recipe(
    target_hex: str | None,
    target_lab: dict | None,
    model: ForwardModel,
    fabric_type: str = "cotton_single_jersey",
    gsm: float = 180.0,
    fabric_weight_kg: float = 100.0,
    max_dyes: int = 3,
    tolerance_de: float = 1.0,
    prices: dict | None = None,
    seed: int = 42,
) -> dict:
    """End-to-end Cotton Dyeing Recipe Prediction:
    1. Evaluates 1-dye, 2-dye, and 3-dye Reactive Dye combinations (up to max_dyes).
    2. Selects the simplest combination meeting tolerance_de, or the best overall match.
    3. Refines technical dyeing process conditions (salt, alkali, water, LR, temp, time, pH)
       according to the predicted total dye depth, cotton fabric type, and GSM.
    4. Returns exact dye weights (g & kg), relative shares (%), CIELAB, HEX, RGB, ΔE2000,
       and cost breakdown.
    """
    if target_hex:
        t_lab = hex_to_lab(target_hex)
        t_hex = target_hex.upper()
    elif target_lab:
        t_lab = np.array([target_lab["L"], target_lab["a"], target_lab["b"]], float)
        t_hex = lab_to_hex(t_lab)
    else:
        raise ValueError("Either target_hex or target_lab is required")

    t_rgb = hex_to_rgb(t_hex)
    max_dyes = int(np.clip(max_dyes, 1, 3))

    # Initial process estimate based on target lightness L*
    est_total_pct = float(np.clip((92.0 - t_lab[0]) / 22.0, 0.15, 4.5))
    init_proc = recommend_process_conditions(est_total_pct, fabric_type, gsm, fabric_weight_kg)
    proc_vec = np.array(
        [init_proc["salt"], init_proc["alkali"], init_proc["temperature"], init_proc["time"], init_proc["liquor_ratio"]],
        float,
    )

    # Search 1-dye, 2-dye, and 3-dye combinations
    best_by_count: dict[int, dict] = {}
    chosen = None

    for k in range(1, max_dyes + 1):
        best_k = None
        for subset in combinations((0, 1, 2), k):
            conc, pred_lab, pred_std, de = _optimize_subset(t_lab, model, proc_vec, subset, seed=seed)
            item = {"conc": conc, "lab": pred_lab, "std": pred_std, "deltaE": de, "subset": subset}
            if best_k is None or de < best_k["deltaE"]:
                best_k = item
        if best_k is not None:
            best_by_count[k] = best_k
            if chosen is None and best_k["deltaE"] <= tolerance_de:
                chosen = best_k

    # If no simpler subset met tolerance, pick the lowest-ΔE solution overall
    if chosen is None:
        chosen = min(best_by_count.values(), key=lambda x: x["deltaE"])

    # Recipe and process depend on each other (depth sets the process, the process sets the
    # colour), so iterate to a fixed point instead of optimising the recipe at one process
    # and reporting it at another. Three rounds is enough to settle.
    conc = chosen["conc"]
    subset = chosen["subset"]
    final_proc = recommend_process_conditions(float(conc.sum()), fabric_type, gsm, fabric_weight_kg)
    for _ in range(3):
        proc_vec_i = np.array([final_proc["salt"], final_proc["alkali"], final_proc["temperature"],
                               final_proc["time"], final_proc["liquor_ratio"]], float)
        conc_i, lab_i, std_i, de_i = _optimize_subset(t_lab, model, proc_vec_i, subset, seed=seed)
        proc_next = recommend_process_conditions(float(conc_i.sum()), fabric_type, gsm, fabric_weight_kg)
        same = all(abs(proc_next[k] - final_proc[k]) < 1e-6 for k in
                   ("salt", "alkali", "temperature", "time", "liquor_ratio"))
        conc, chosen = conc_i, {**chosen, "conc": conc_i, "lab": lab_i, "std": std_i, "deltaE": de_i}
        final_proc = proc_next
        if same:
            break
    total_pct = float(conc.sum())
    final_proc_vec = np.array(
        [final_proc["salt"], final_proc["alkali"], final_proc["temperature"], final_proc["time"], final_proc["liquor_ratio"]],
        float,
    )
    X_final = np.column_stack([conc.reshape(1, 3), final_proc_vec.reshape(1, 5)])
    pred_lab, pred_std = model.predict_with_uncertainty(X_final)
    pred_lab = pred_lab[0]
    pred_std = pred_std[0]
    final_de = float(delta_e2000(pred_lab.reshape(1, 3), t_lab.reshape(1, 3))[0])
    unc = round(float(np.sqrt((pred_std ** 2).sum())), 2)
    from ..models.registry import get_calibrator
    from .color import shade_family
    calibrator = get_calibrator()
    family = shade_family(pred_lab[0], pred_lab[1], pred_lab[2])
    bound90 = float(calibrator.bound(np.array([unc]), [family])[0])
    p_pass = float(calibrator.p_pass_margin([tolerance_de - final_de], [unc], [family])[0])
    pred_hex = lab_to_hex(pred_lab)
    pred_rgb = lab_to_rgb(pred_lab)

    # Build detailed dye component list (only active dyes > 0.005% owf)
    price_map = prices or {
        "yellow": PRIMARY_REACTIVE_DYES["yellow"]["default_price_usd_kg"],
        "red": PRIMARY_REACTIVE_DYES["red"]["default_price_usd_kg"],
        "blue": PRIMARY_REACTIVE_DYES["blue"]["default_price_usd_kg"],
        "salt": 0.14,
        "alkali": 0.36,
    }
    fabric_wt = float(final_proc["fabric_weight_kg"])
    slot_names = ("yellow", "red", "blue")
    dye_components = []
    dye_cost_per_kg = 0.0

    for idx, slot in enumerate(slot_names):
        pct = float(conc[idx])
        if pct <= 0.005:
            continue
        meta = PRIMARY_REACTIVE_DYES[slot]
        qty_kg = (pct / 100.0) * fabric_wt
        qty_g = qty_kg * 1000.0
        share_pct = (pct / total_pct * 100.0) if total_pct > 0 else 0.0
        unit_price = float(price_map.get(slot, meta["default_price_usd_kg"]))
        comp_cost_per_kg = (pct / 100.0) * unit_price
        dye_cost_per_kg += comp_cost_per_kg
        dye_components.append({
            "slot": slot,
            "code": meta["code"],
            "commercial_name": meta["commercial_name"],
            "ci_name": meta["ci_name"],
            "manufacturer": meta["manufacturer"],
            "dye_class": meta["dye_class"],
            "hex": meta["hex"],
            "pct_owf": round(pct, 3),
            "share_pct": round(share_pct, 1),
            "quantity_g": round(qty_g, 1),
            "quantity_kg": round(qty_kg, 4),
            "cost_per_kg_fabric": round(comp_cost_per_kg, 4),
            "batch_cost_usd": round(comp_cost_per_kg * fabric_wt, 2),
        })

    chem_cost_per_kg = (
        (final_proc["salt"] * final_proc["liquor_ratio"] / 1000.0) * float(price_map.get("salt", 0.14))
        + (final_proc["alkali"] * final_proc["liquor_ratio"] / 1000.0) * float(price_map.get("alkali", 0.36))
    )
    total_cost_per_kg = dye_cost_per_kg + chem_cost_per_kg

    # Summary of 1-dye / 2-dye / 3-dye alternatives for transparency
    alternatives = []
    for k, item in sorted(best_by_count.items()):
        alternatives.append({
            "dye_count": k,
            "recipe": {
                "yellow": float(item["conc"][0]),
                "red": float(item["conc"][1]),
                "blue": float(item["conc"][2]),
            },
            "hex": lab_to_hex(item["lab"]),
            "rgb": lab_to_rgb(item["lab"]),
            "lab": {"L": round(float(item["lab"][0]), 2), "a": round(float(item["lab"][1]), 2), "b": round(float(item["lab"][2]), 2)},
            "deltaE": round(float(item["deltaE"]), 3),
        })

    return {
        "target": {
            "hex": t_hex,
            "rgb": t_rgb,
            "lab": {"L": round(float(t_lab[0]), 2), "a": round(float(t_lab[1]), 2), "b": round(float(t_lab[2]), 2)},
        },
        "predicted": {
            "hex": pred_hex,
            "rgb": pred_rgb,
            "lab": {"L": round(float(pred_lab[0]), 2), "a": round(float(pred_lab[1]), 2), "b": round(float(pred_lab[2]), 2)},
        },
        "deltaE": round(final_de, 3),
        "delta_lab": {
            "dL": round(float(pred_lab[0] - t_lab[0]), 2),
            "da": round(float(pred_lab[1] - t_lab[1]), 2),
            "db": round(float(pred_lab[2] - t_lab[2]), 2),
        },
        "uncertainty": unc,
        "bound90": round(bound90, 3),
        "pPass": round(p_pass, 3),
        "shadeFamily": family,
        "calibration": {"nominal": calibrator.nominal, "source": calibrator.source, "n": calibrator.n_cal},
        "dye_count": len(dye_components),
        "total_dye_pct_owf": round(total_pct, 3),
        "recipe": {
            "yellow": round(float(conc[0]), 3),
            "red": round(float(conc[1]), 3),
            "blue": round(float(conc[2]), 3),
        },
        "dyes": dye_components,
        "process": final_proc,
        "cost": {
            "dyes_per_kg": round(dye_cost_per_kg, 4),
            "chemicals_per_kg": round(chem_cost_per_kg, 4),
            "total_per_kg": round(total_cost_per_kg, 4),
            "batch_total_usd": round(total_cost_per_kg * fabric_wt, 2),
        },
        "alternatives": alternatives,
    }
