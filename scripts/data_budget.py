"""What would N real dyeings buy? A calibration-budget experiment.

The project has 18 real measurements (15 single dyes, 3 equal-part mixtures). Everything
else about process effects is simulated. This script answers the question a reviewer
actually asks: how many measured dyeings would make the intervals trustworthy, and what
does the model do today when it meets real data?

Part A  transfer error: the shipped hybrid model applied to the 18 real points.
Part B  real calibration budget: conformal calibration on n of the 18, coverage on the rest.
Part C  simulated budget: the same exercise at scale, with a realistic bias added, so the
        curve can be extrapolated past 18.
Part D  the finite-sample floor: the smallest calibration set that can support an interval.

Run:  python scripts/data_budget.py
"""
import itertools
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from textile_color.core.color import delta_e2000
from textile_color.models.base import FEATURES, TARGETS
from textile_color.models.registry import get_calibrator, get_model
from textile_color.uncertainty.conformal import ConformalCalibrator

OUT = ROOT / "docs" / "data_budget.json"
RNG = np.random.default_rng(7)


def json_safe(obj):
    """Replace NaN and infinity with None so the API can serve the file as strict JSON."""
    import math
    if isinstance(obj, dict):
        return {k: json_safe(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [json_safe(v) for v in obj]
    if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
        return None
    if isinstance(obj, (np.floating,)):
        v = float(obj)
        return None if math.isnan(v) or math.isinf(v) else v
    if isinstance(obj, (np.integer,)):
        return int(obj)
    return obj


def real_rows() -> pd.DataFrame:
    """The 18 real measurements as model input rows.

    The three mixtures have no process columns in the source file; they were dyed with the
    same recipe as the singles (70 C, 5 g/L Na2CO3, 1:10), so those values are filled in
    and the fill is recorded in the output.
    """
    d = pd.read_csv(ROOT / "data/real/polyu_water.csv")
    out = pd.DataFrame({
        "yellow_pct": d["yellow_%owf"].fillna(0.0),
        "red_pct": d["red_%owf"].fillna(0.0),
        "blue_pct": d["blue_%owf"].fillna(0.0),
        "salt_gL": d["NaCl_g/L"].fillna(65.0),
        "alkali_gL": d["Na2CO3_g/L"].fillna(5.0),
        "temp_C": d["temp_C"].fillna(70.0),
        "time_min": 60.0,
        "liquor_ratio": d["liquor_ratio"].astype(str).str.split(":").str[0].astype(float).fillna(10.0),
    })
    out["L"], out["a"], out["b"] = d["L*"], d["a*"], d["b*"]
    out["label"] = d["dye_name"]
    return out


def part_a(model, rows):
    X, Y = rows[FEATURES].values, rows[TARGETS].values
    mean, std = model.predict_with_uncertainty(X)
    sigma = np.sqrt((std ** 2).sum(1))
    de = delta_e2000(mean, Y)
    return {"n": int(len(rows)), "mean_de": float(de.mean()), "median_de": float(np.median(de)),
            "max_de": float(de.max()), "per_sample": [round(float(v), 2) for v in de],
            "sigma": sigma.tolist(), "de": de.tolist()}


def part_b(de, sigma, levels=(0.90,)):
    """Coverage of a conformal bound calibrated on n real points, evaluated on the rest."""
    n_max = len(de)
    out = []
    for n in range(5, n_max):
        combos = list(itertools.combinations(range(n_max), n))
        if len(combos) > 300:
            combos = [tuple(RNG.choice(n_max, n, replace=False)) for _ in range(300)]
        covs, widths = [], []
        for idx in combos:
            idx = list(idx)
            rest = [i for i in range(n_max) if i not in idx]
            cal = ConformalCalibrator.fit(sigma[idx], de[idx], alpha=0.10, source="real-polyu")
            bound = cal.bound(sigma[rest])
            covs.append(float(np.mean(de[rest] <= bound)))
            widths.append(float(np.median(bound)))
        out.append({"n_cal": n, "mean_coverage": float(np.mean(covs)),
                    "p10_coverage": float(np.percentile(covs, 10)),
                    "p90_coverage": float(np.percentile(covs, 90)),
                    "median_bound": float(np.median(widths))})
    return out


def part_c(model, sigma_scale: float):
    """Simulated budget: realistic bias added to the test split, then calibrate on n."""
    te = pd.read_csv(ROOT / "data/test.csv")
    X, Y = te[FEATURES].values, te[TARGETS].values
    mean, std = model.predict_with_uncertainty(X)
    sigma = np.sqrt((std ** 2).sum(1))
    de0 = delta_e2000(mean, Y)
    # a real-vs-simulator bias: a Lab offset of magnitude drawn from the observed transfer error
    bias = RNG.normal(0, 1, (len(X), 3))
    bias /= np.linalg.norm(bias, axis=1, keepdims=True)
    mag = RNG.gamma(shape=2.0, scale=sigma_scale / 2.0, size=len(X))
    de = delta_e2000(mean + bias * mag[:, None], Y)
    out = []
    for n in (5, 10, 20, 30, 50, 100, 200, 400):
        covs, widths = [], []
        for _ in range(200):
            idx = RNG.choice(len(de), n, replace=False)
            rest = np.setdiff1d(np.arange(len(de)), idx)
            cal = ConformalCalibrator.fit(sigma[idx], de[idx], alpha=0.10, source="simulated-budget")
            bound = cal.bound(sigma[rest])
            covs.append(float(np.mean(de[rest] <= bound)))
            widths.append(float(np.median(bound)))
        out.append({"n_cal": n, "mean_coverage": float(np.mean(covs)),
                    "p10_coverage": float(np.percentile(covs, 10)),
                    "p90_coverage": float(np.percentile(covs, 90)),
                    "median_bound": float(np.median(widths))})
    return {"baseline_mean_de": float(de0.mean()), "with_bias_mean_de": float(de.mean()),
            "bias_mean": float(mag.mean()), "curve": out}


def main():
    model, cal = get_model(), get_calibrator()
    rows = real_rows()
    a = part_a(model, rows)
    b = part_b(np.array(a["de"]), np.array(a["sigma"]))
    c = part_c(model, sigma_scale=max(a["mean_de"], 0.5))
    d = {str(int(round((1 - alpha) * 100))): int(np.ceil(1 / alpha - 1)) for alpha in (0.20, 0.10, 0.05, 0.01)}

    out = {
        "transfer": {k: a[k] for k in ("n", "mean_de", "median_de", "max_de", "per_sample")},
        "real_budget": b,
        "simulated_budget": c,
        "min_calibration_points": d,
        "calibrator_source": cal.source,
        "note": ("Real points: 15 single-dye and 3 equal-part mixtures measured at 70 C, 5 g/L Na2CO3, "
                 "1:10. The mixture rows have no process columns in the source file; they are filled with "
                 "the single-dye process values and flagged here."),
    }
    OUT.write_text(json.dumps(json_safe(out), indent=2, allow_nan=False), encoding="utf-8")

    print(f"transfer on 18 real points: mean dE00 {a['mean_de']:.2f}  median {a['median_de']:.2f}  max {a['max_de']:.2f}")
    print("\nreal calibration budget (90% bound):")
    for r in b:
        print(f"  n={r['n_cal']:2d}  coverage {r['mean_coverage']:.0%} "
              f"[{r['p10_coverage']:.0%}, {r['p90_coverage']:.0%}]  median bound {r['median_bound']:.2f}")
    print(f"\nsimulated budget (bias mean {c['bias_mean']:.2f} dE00):")
    for r in c["curve"]:
        print(f"  n={r['n_cal']:3d}  coverage {r['mean_coverage']:.0%} "
              f"[{r['p10_coverage']:.0%}, {r['p90_coverage']:.0%}]  median bound {r['median_bound']:.2f}")
    print(f"\nminimum calibration points for a finite interval: {d}")
    print(f"written to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
