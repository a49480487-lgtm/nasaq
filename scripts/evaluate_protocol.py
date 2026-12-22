"""Evaluation protocol: grouped CV, leave-one-dye-out, structural OOD, baselines, intervals.

Every number in the results document comes from this script. It exists because the v1
project reported a single random split, which lets near-duplicate recipes sit on both
sides of the split and flatters every model.

Regimes
  random          5-fold, rows shuffled (reference only; optimistic)
  recipe_group    5-fold grouped by recipe group (dye pattern + depth band)
  leave_dye_out   3 folds, each holding out all single-dye samples of one dye
  ood             train on everything except the structural OOD set, test on it

Models
  physics         Kubelka-Munk at 100% fixation, no process model
  xgb_raw         XGBoost on the eight raw features
  svr_rbf         RBF support vector regression on standardised features
  hybrid          Kubelka-Munk + XGBoost residual ensemble (the shipped model)

Metrics
  mean / median / p90 dE00, fraction at or below 1 and 2, R2 per channel, and the
  conformal coverage of a 90% bound fitted inside each training fold.

Run:  python scripts/evaluate_protocol.py
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import GroupKFold, KFold
from sklearn.multioutput import MultiOutputRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
from xgboost import XGBRegressor

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from textile_color.core.color import delta_e2000
from textile_color.models.base import FEATURES, TARGETS
from textile_color.models.hybrid import HybridModel
from textile_color.models.physics_only import PhysicsOnlyModel
from textile_color.uncertainty.conformal import ConformalCalibrator

D = ROOT / "data"
OUT = ROOT / "docs" / "evaluation.json"


def fit_predict(name, Xtr, Ytr, Xte):
    if name == "physics":
        return PhysicsOnlyModel().predict(Xte), np.zeros(len(Xte))
    if name == "xgb_raw":
        m = MultiOutputRegressor(XGBRegressor(n_estimators=300, max_depth=5, learning_rate=0.05,
                                              subsample=0.8, colsample_bytree=0.8, n_jobs=4,
                                              random_state=0)).fit(Xtr, Ytr)
        return m.predict(Xte), np.zeros(len(Xte))
    if name == "svr_rbf":
        sc = StandardScaler().fit(Xtr)
        ys = StandardScaler().fit(Ytr)
        ms = [SVR(C=10.0, gamma="scale").fit(sc.transform(Xtr), ys.transform(Ytr)[:, k]) for k in range(3)]
        P = np.column_stack([m.predict(sc.transform(Xte)) for m in ms])
        return ys.inverse_transform(P), np.zeros(len(Xte))
    if name == "hybrid":
        m = HybridModel().fit(Xtr, Ytr, n_members=5, seed=42)
        return m.predict_with_uncertainty(Xte)
    raise ValueError(name)


MODELS = ["physics", "xgb_raw", "svr_rbf", "hybrid"]


def score(Y, Yh, sigma=None, fam=None):
    de = delta_e2000(Yh, Y)
    err = Yh - Y
    ss_res = (err ** 2).sum(0)
    ss_tot = ((Y - Y.mean(0)) ** 2).sum(0)
    out = {"n": int(len(Y)), "mean_de": float(de.mean()), "median_de": float(np.median(de)),
           "p90_de": float(np.percentile(de, 90)), "within_1": float((de <= 1).mean()),
           "within_2": float((de <= 2).mean()), "r2": float(np.mean(1 - ss_res / ss_tot))}
    if sigma is not None and np.any(sigma > 0):
        cal = ConformalCalibrator.fit(sigma, de, fam, alpha=0.10)
        out["coverage_90"] = float(np.mean(de <= cal.bound(sigma, fam)))
        out["median_bound_90"] = float(np.median(cal.bound(sigma, fam)))
    return out


def run_regime(df, folds, label):
    rows = []
    for k, (tr_idx, te_idx) in enumerate(folds):
        tr, te = df.iloc[tr_idx], df.iloc[te_idx]
        # inner calibration split inside the training fold, so coverage is honest
        inner = tr.sample(frac=0.25, random_state=k)
        core = tr.drop(inner.index)
        for name in MODELS:
            mean, std = fit_predict(name, core[FEATURES].values, core[TARGETS].values, te[FEATURES].values)
            sigma = np.sqrt((std ** 2).sum(1)) if np.any(std > 0) else None
            if sigma is not None:
                cal_mean, cal_std = fit_predict(name, core[FEATURES].values, core[TARGETS].values,
                                                inner[FEATURES].values)
                cal_sigma = np.sqrt((cal_std ** 2).sum(1))
                cal_de = delta_e2000(cal_mean, inner[TARGETS].values)
                cal = ConformalCalibrator.fit(cal_sigma, cal_de, inner.get("shade_family"), alpha=0.10)
                bound = cal.bound(sigma, list(te.get("shade_family", [None] * len(te))))
                s = score(te[TARGETS].values, mean, sigma)
                s["coverage_90"] = float(np.mean(delta_e2000(mean, te[TARGETS].values) <= bound))
                s["median_bound_90"] = float(np.median(bound))
            else:
                s = score(te[TARGETS].values, mean)
            rows.append({"regime": label, "fold": k, "model": name, **s})
    return rows


def main():
    df = pd.concat([pd.read_csv(D / f) for f in ("train.csv", "val.csv", "test.csv")], ignore_index=True)
    ood = pd.read_csv(D / "test_ood.csv")
    groups = df["recipe_group"].astype(str).values

    regimes = {
        "random": list(KFold(5, shuffle=True, random_state=0).split(df)),
        "recipe_group": list(GroupKFold(5).split(df, groups=groups)),
        "ood": [(np.arange(len(df)), np.arange(len(df), len(df) + len(ood)))],
    }
    all_df = pd.concat([df, ood], ignore_index=True)

    rows = []
    rows += run_regime(df, regimes["random"], "random")
    rows += run_regime(df, regimes["recipe_group"], "recipe_group")
    rows += run_regime(all_df, regimes["ood"], "ood")

    # leave-one-dye-out: single-dye samples only
    single = df[(df[["yellow_pct", "red_pct", "blue_pct"]] > 0).sum(axis=1) == 1].reset_index(drop=True)
    dye = single[["yellow_pct", "red_pct", "blue_pct"]].values.argmax(1)
    folds = [(np.where(dye != d)[0], np.where(dye == d)[0]) for d in range(3)]
    rows += run_regime(single, folds, "leave_dye_out")

    res = pd.DataFrame(rows)
    summary = (res.groupby(["regime", "model"])
               .agg(mean_de=("mean_de", "mean"), sd_de=("mean_de", "std"),
                    median_de=("median_de", "mean"), p90_de=("p90_de", "mean"),
                    within_1=("within_1", "mean"), within_2=("within_2", "mean"),
                    r2=("r2", "mean"), coverage_90=("coverage_90", "mean"),
                    bound_90=("median_bound_90", "mean"), n=("n", "sum"))
               .reset_index())
    summary.to_json(OUT, orient="records", indent=2)

    pd.set_option("display.width", 160)
    print(summary.round(3).to_string(index=False))
    print(f"\nwritten to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
