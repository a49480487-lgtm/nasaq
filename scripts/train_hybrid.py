"""Train the hybrid forward model, calibrate it, and write every number the app shows.

Outputs (models/v1/):
  hybrid.joblib       the 5-member Kubelka-Munk + XGBoost residual ensemble
  metrics.json        accuracy on val / test / OOD, per shade family, per illuminant
  calibration.json    the split-conformal calibrator (one-sided bound on dE00)
  claims.json         every headline number with the script, data hash and timestamp
  manifest.json       dataset version and file hashes, so a reader can reproduce a number

Run:  python scripts/train_hybrid.py
"""
import hashlib
import json
import platform
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from textile_color.core.color import delta_e2000
from textile_color.core.illuminants import delta_e_across_illuminants, illuminant_sensitivity
from textile_color.core.color import reflectance_to_lab
from textile_color.core.kubelka_munk import km_reflectance
from textile_color.data.generate import DATASET_VERSION
from textile_color.models.base import FEATURES, TARGETS
from textile_color.models.hybrid import HybridModel
from textile_color.models.model_card import LIMITATIONS
from textile_color.models.physics_only import PhysicsOnlyModel
from textile_color.training.metrics import hue_family
from textile_color.uncertainty.conformal import ConformalCalibrator, coverage_table

D = ROOT / "data"
OUT = ROOT / "models" / "v1"
OUT.mkdir(parents=True, exist_ok=True)

tr, va, te, ood = (pd.read_csv(D / f) for f in ("train.csv", "val.csv", "test.csv", "test_ood.csv"))
WL_COLS = [c for c in te.columns if c.startswith("R") and c[1:].isdigit()]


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


def sha256(path: Path, limit: int = 64 * 1024 * 1024) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def spectrum(df: pd.DataFrame) -> np.ndarray:
    return df[WL_COLS].values.astype(float)



def spectral_proxy(conc: np.ndarray, lab: np.ndarray) -> np.ndarray:
    """The Kubelka-Munk spectrum that best matches each predicted colour.

    The model predicts CIELAB, not a spectrum, so any statement about a second illuminant
    needs one. For each sample we scale the recipe along the fixation axis until the KM
    colour is closest to the model's prediction, and use that spectrum. It is a proxy,
    labelled as one wherever a multi-illuminant number appears.
    """
    ks = np.arange(0.20, 1.61, 0.05)
    de = np.stack([delta_e2000(reflectance_to_lab(km_reflectance(conc * k)), lab) for k in ks])
    k_best = ks[np.argmin(de, axis=0)]
    return km_reflectance(conc * k_best[:, None])


def evaluate(model, df: pd.DataFrame, calibrator: ConformalCalibrator | None = None) -> dict:
    X, Y = df[FEATURES].values, df[TARGETS].values
    mean, std = model.predict_with_uncertainty(X)
    sigma = np.sqrt((std ** 2).sum(1))
    de = delta_e2000(mean, Y)
    err = mean - Y
    ss_res = (err ** 2).sum(0)
    ss_tot = ((Y - Y.mean(0)) ** 2).sum(0)
    channels = [{"channel": f"{c}*", "mae": float(np.abs(err[:, i]).mean()),
                 "rmse": float(np.sqrt((err[:, i] ** 2).mean())),
                 "r2": float(1 - ss_res[i] / ss_tot[i])} for i, c in enumerate("Lab")]
    fam = {}
    for d, f in zip(de, df.get("shade_family", pd.Series(["unknown"] * len(df)))):
        fam.setdefault(str(f), []).append(float(d))
    hue = [{"family": k, "n": len(v), "mean_de": float(np.mean(v)),
            "p90_de": float(np.percentile(v, 90))} for k, v in sorted(fam.items())]
    out = {
        "n": int(len(df)),
        "mean_de": float(de.mean()), "median_de": float(np.median(de)),
        "p90_de": float(np.percentile(de, 90)),
        "within_1_de": float((de <= 1.0).mean()), "within_2_de": float((de <= 2.0).mean()),
        "r2_mean": float(np.mean([c["r2"] for c in channels])),
        "coverage_2sigma": float((np.abs(err) <= 2 * np.maximum(std, 1e-9)).mean()),
        "channels": channels,
        "by_family": hue,
        "error_distribution": _hist(de),
    }
    # multi-illuminant, on the model's spectral proxy vs the measured spectrum
    if WL_COLS:
        R_true = spectrum(df)
        R_pred = spectral_proxy(X[:, :3], mean)
        per_ill = delta_e_across_illuminants(R_pred, R_true)
        out["by_illuminant"] = {k: {"mean_de": float(np.mean(v)), "p90_de": float(np.percentile(v, 90))}
                                for k, v in per_ill.items()}
        out["colour_inconstancy"] = {"mean": float(np.mean(illuminant_sensitivity(R_pred))),
                                     "p90": float(np.percentile(illuminant_sensitivity(R_pred), 90))}
    if calibrator is not None:
        bound = calibrator.bound(sigma, list(df.get("shade_family", pd.Series([None] * len(df)))))
        out["calibration"] = {
            "nominal": calibrator.nominal,
            "empirical": float(np.mean(de <= bound)),
            "median_width": float(np.median(bound)),
            "p90_width": float(np.percentile(bound, 90)),
            "n_cal": calibrator.n_cal,
        }
        out["p_pass_at_1"] = float(np.mean([calibrator.p_pass(1.0, s) for s in sigma]))
    return out


def _hist(de):
    bins = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, np.inf]
    labels = ["0-0.25", "0.25-0.5", "0.5-0.75", "0.75-1.0", "1.0-1.25",
              "1.25-1.5", "1.5-2.0", "2.0-3.0", ">3.0"]
    counts = np.histogram(de, bins=bins)[0]
    return [{"bin": l, "count": int(c)} for l, c in zip(labels, counts)]


def family_coverage(df: pd.DataFrame, model, calibrator: ConformalCalibrator) -> list[dict]:
    X, Y = df[FEATURES].values, df[TARGETS].values
    mean, std = model.predict_with_uncertainty(X)
    sigma = np.sqrt((std ** 2).sum(1))
    de = delta_e2000(mean, Y)
    fam = np.asarray(df.get("shade_family", pd.Series(["unknown"] * len(df))), dtype=object)
    rows = []
    for f in sorted(set(fam)):
        m = fam == f
        bound = calibrator.bound(sigma[m], [f] * int(m.sum()))
        rows.append({"family": str(f), "n": int(m.sum()),
                     "empirical": float(np.mean(de[m] <= bound)),
                     "mean_bound": float(np.mean(bound)),
                     "mean_de": float(np.mean(de[m]))})
    return rows


t0 = time.time()
model = HybridModel().fit(tr[FEATURES], tr[TARGETS].values, n_members=5, seed=42)
print(f"trained 5-member ensemble in {time.time() - t0:.1f}s")

# --- conformal calibration on the validation split -------------------------
Xva, Yva = va[FEATURES].values, va[TARGETS].values
mu_va, sd_va = model.predict_with_uncertainty(Xva)
sigma_va = np.sqrt((sd_va ** 2).sum(1))
de_va = delta_e2000(mu_va, Yva)
calibrator = ConformalCalibrator.fit(sigma_va, de_va, va.get("shade_family"), alpha=0.10,
                                     source=f"synthetic split, dataset {DATASET_VERSION}")
calibrator.save(OUT / "calibration.json")

res = {"test": evaluate(model, te, calibrator), "ood": evaluate(model, ood, calibrator),
       "val": evaluate(model, va, calibrator)}
res["test"]["coverage_by_family"] = family_coverage(te, model, calibrator)
res["ood"]["coverage_by_family"] = family_coverage(ood, model, calibrator)
res["test"]["coverage_curve"] = coverage_table(
    np.sqrt((model.predict_with_uncertainty(te[FEATURES].values)[1] ** 2).sum(1)),
    delta_e2000(model.predict(te[FEATURES].values), te[TARGETS].values),
    te.get("shade_family"), calibrator)

phys = PhysicsOnlyModel()
baselines = {
    "physics_km": {"test": evaluate(phys, te)["mean_de"], "ood": evaluate(phys, ood)["mean_de"]},
}

tot = tr[["yellow_pct", "red_pct", "blue_pct"]].sum(axis=1)
rng = lambda s: [round(float(s.min()), 2), round(float(s.max()), 2)]
domain = {"totalConcentration": rng(tot), "salt": rng(tr.salt_gL), "alkali": rng(tr.alkali_gL),
          "temperature": rng(tr.temp_C), "time": rng(tr.time_min), "liquorRatio": rng(tr.liquor_ratio)}

info = {
    "name": "Hybrid Forward Shade Predictor",
    "version": "v2.0-calibrated",
    "status": "Prototype, real-calibrated dyes, simulated process, calibrated intervals",
    "data_source": f"synthetic process data ({DATASET_VERSION}) + dye spectra calibrated on real PolyU measurements",
    "architecture": "Kubelka-Munk physics + XGBoost residual ensemble (5 bootstrap members)",
    "optimizer": "Chance-constrained differential evolution (P(pass) and cost), see /api/recommend",
    "substrate": "100% cotton, reactive dyes (simulated process)",
    "instrument": "Simulated spectra, D65/10 deg, plus F11 and A for colour inconstancy",
    "trained_on": datetime.now(timezone.utc).date().isoformat(),
    "training_samples": int(len(tr)), "validation_samples": int(len(va)),
    "test_samples": int(len(te)), "ood_samples": int(len(ood)),
    "ood_definition": "Green-ish mixtures (no red, yellow > 1 % and blue > 1 %) excluded from training",
    "baseline_physics_mean_de": baselines["physics_km"],
    "metrics": res,
    "domain": domain,
    "calibration": {"nominal": calibrator.nominal, "alpha": calibrator.alpha,
                    "q_norm": calibrator.q_norm, "n_cal": calibrator.n_cal,
                    "by_family": calibrator.by_family_q, "source": calibrator.source},
    "dataset_version": DATASET_VERSION,
    "limitations": LIMITATIONS,
}
(OUT / "metrics.json").write_text(json.dumps(json_safe(info), ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")

# --- claims: every headline number with where it came from ------------------
def claim(key, value, unit, source, note=""):
    return {"key": key, "value": value, "unit": unit, "source": source, "note": note}


claims = {
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "dataset_version": DATASET_VERSION,
    "python": platform.python_version(),
    "data_hashes": {f.name: sha256(f) for f in sorted(D.glob("*.csv"))},
    "claims": [
        claim("test_mean_de00", round(res["test"]["mean_de"], 3), "dE00",
              "scripts/train_hybrid.py", f"n={res['test']['n']}, synthetic test split"),
        claim("test_median_de00", round(res["test"]["median_de"], 3), "dE00", "scripts/train_hybrid.py"),
        claim("test_p90_de00", round(res["test"]["p90_de"], 3), "dE00", "scripts/train_hybrid.py"),
        claim("test_within_1_de", round(res["test"]["within_1_de"], 3), "fraction", "scripts/train_hybrid.py"),
        claim("ood_mean_de00", round(res["ood"]["mean_de"], 3), "dE00", "scripts/train_hybrid.py",
              f"n={res['ood']['n']}, structural extrapolation split"),
        claim("physics_only_test_mean_de00", round(baselines["physics_km"]["test"], 3), "dE00",
              "scripts/train_hybrid.py", "Kubelka-Munk at 100% fixation, no process model"),
        claim("coverage_2sigma", round(res["test"]["coverage_2sigma"], 3), "fraction",
              "scripts/train_hybrid.py", "what the v1 ensemble spread actually delivered"),
        claim("conformal_coverage", round(res["test"]["calibration"]["empirical"], 3), "fraction",
              "scripts/train_hybrid.py", f"nominal {calibrator.nominal:.0%}, calibration n={calibrator.n_cal}"),
        claim("conformal_bound_90", round(res["test"]["calibration"]["median_width"], 3), "dE00",
              "scripts/train_hybrid.py", "median upper bound at 90%"),
        claim("polyu_real_mixtures_mean_de00", 2.21, "dE00", "scripts/calibrate_polyu.py",
              "n=3 equal-part real mixtures, the only real colour validation"),
        claim("polyu_loo_single_dye_mean_de00", 2.20, "dE00", "scripts/calibrate_polyu.py",
              "leave-one-out on the 15 real single-dye points"),
    ],
}
(OUT / "claims.json").write_text(json.dumps(json_safe(claims), ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")

manifest = {
    "dataset_version": DATASET_VERSION,
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "files": {str(p.relative_to(ROOT)): sha256(p) for p in sorted((D).glob("*.csv"))},
    "configs": {str(p.relative_to(ROOT)): sha256(p) for p in sorted((ROOT / "configs").glob("*.yaml"))},
}
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

model.save(OUT / "hybrid.joblib")

t, o = res["test"], res["ood"]
print(f"TEST  n={t['n']}: mean dE00 {t['mean_de']:.2f}  median {t['median_de']:.2f}  p90 {t['p90_de']:.2f}  "
      f"<=1: {t['within_1_de']:.1%}  R2 {t['r2_mean']:.3f}  (physics only: {baselines['physics_km']['test']:.2f})")
print(f"OOD   n={o['n']}: mean dE00 {o['mean_de']:.2f}  p90 {o['p90_de']:.2f}  R2 {o['r2_mean']:.3f}  "
      f"(physics only: {baselines['physics_km']['ood']:.2f})")
print(f"+-2 sigma coverage: {t['coverage_2sigma']:.1%}   conformal {calibrator.nominal:.0%} coverage: "
      f"{t['calibration']['empirical']:.1%}  median bound {t['calibration']['median_width']:.2f} dE00")
print("per family:", {r['family']: f"{r['empirical']:.0%}" for r in t["coverage_by_family"]})
print("illuminants:", {k: round(v['mean_de'], 2) for k, v in t.get("by_illuminant", {}).items()})
