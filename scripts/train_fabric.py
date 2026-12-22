"""Train GSM (REAL labels) and thickness (SYNTHETIC labels) models.  Run: python scripts/train_fabric.py"""
import json, sys, time
from datetime import date
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score

ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "src"))
from textile_color.fabric.data import EXTRA_CAT, FEATURES
from textile_color.fabric.model import GSM_MONOTONE, FabricModel, engineer, engineer_ext

tr, te = pd.read_csv(ROOT / "data/fabric/train.csv"), pd.read_csv(ROOT / "data/fabric/test.csv")
t0 = time.time(); m = FabricModel().fit(tr); print(f"trained in {time.time() - t0:.0f}s on {len(tr)} rows")
pred = m.predict(te)

def metrics(y, p, base):
    return {"mae": float(mean_absolute_error(y, p)), "rmse": float(np.sqrt(np.mean((y - p) ** 2))), "r2": float(r2_score(y, p)),
            "baseline_mae_mean_predictor": float(mean_absolute_error(y, np.full_like(y, base))),
            "within_5pct": float(np.mean(np.abs(y - p) <= 0.05 * y))}
out = {}
for t in ("gsm", "thickness_mm"):
    out[t] = metrics(te[t].values.astype(float), pred[t][0], tr[t].mean())
lin = LinearRegression().fit(engineer(tr), tr.gsm)
out["gsm"]["baseline_mae_linear_regression"] = float(mean_absolute_error(te.gsm, lin.predict(engineer(te))))
# leakage check: identical input combinations in train and test
key = lambda d: d[FEATURES].round(2).astype(str).agg("|".join, axis=1)
overlap = float(key(te).isin(set(key(tr))).mean())
# stricter check: GroupKFold where whole input combinations are held out (unseen combos) + label-noise floor
from sklearn.model_selection import GroupKFold
from xgboost import XGBRegressor
grp = key(tr).factorize()[0]
Xtr = engineer(tr); cv_mae, cv_r2 = [], []
for a, b in GroupKFold(5).split(Xtr, tr.gsm, grp):
    mono = tuple({'stitch_length_mm10': -1, 'yarn_count_ne': -1, 'tightness': 1}.get(c, 0) for c in Xtr.columns)
    mm = XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8, n_jobs=1, random_state=0, monotone_constraints=mono).fit(Xtr.iloc[a], tr.gsm.iloc[a])
    pr = mm.predict(Xtr.iloc[b]); cv_mae.append(mean_absolute_error(tr.gsm.iloc[b], pr)); cv_r2.append(r2_score(tr.gsm.iloc[b], pr))
med = tr.groupby(grp).gsm.transform("median"); cnt = tr.groupby(grp).gsm.transform("size")
noise_floor = float(np.mean(np.abs(tr.gsm[cnt >= 2] - med[cnt >= 2])))
out["gsm"]["unseen_combination_cv"] = {"mae": float(np.mean(cv_mae)), "r2": float(np.mean(cv_r2)), "folds": 5}
# same CV for the EXTENDED model (4 inputs + fabric details + yarn process + comments), same folds, same constraints
ext_mae, ext_r2 = [], []
voc = m.vocab
Xext = engineer_ext(tr, voc); mono_e = tuple(GSM_MONOTONE.get(c, 0) for c in Xext.columns)
for a, b in GroupKFold(5).split(Xext, tr.gsm, grp):
    mm = XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8, n_jobs=1, random_state=0, monotone_constraints=mono_e).fit(Xext.iloc[a], tr.gsm.iloc[a])
    pr = mm.predict(Xext.iloc[b]); ext_mae.append(mean_absolute_error(tr.gsm.iloc[b], pr)); ext_r2.append(r2_score(tr.gsm.iloc[b], pr))
out["gsm"]["extended_unseen_combination_cv"] = {"mae": float(np.mean(ext_mae)), "r2": float(np.mean(ext_r2)), "folds": 5,
                                                "extra_inputs": EXTRA_CAT, "vocab": voc,
                                                "defaults": {c: str(tr[c].mode().iloc[0]) for c in EXTRA_CAT}}
out["gsm"]["label_noise_floor_mae"] = noise_floor
# coverage of +-2 sigma (ensemble) for GSM
cov = float(np.mean(np.abs(te.gsm.values - pred["gsm"][0]) <= 2 * np.maximum(pred["gsm"][1], 1e-9)))
info = {"model": "FabricModel v1 (5-member XGBoost ensemble per target)", "trained_on": date.today().isoformat(),
        "features": FEATURES, "train_rows": int(len(tr)), "test_rows": int(len(te)), "domain": m.domain, "full_range": m.full_range,
        "gsm_constraints": "monotone: GSM decreases with stitch length and yarn count, increases with tightness (physics prior; costs ~0.4 g/m2 MAE)",
        "gsm": {"label_source": "REAL (Training/Testing_Data_cleaned.xlsx, 100% cotton single jersey, gauge 24)", **out["gsm"], "coverage_2sigma": cov},
        "thickness_mm": {"label_source": "SYNTHETIC (packing-density formula; no measured thickness in the data)", **out["thickness_mm"]},
        "test_input_overlap_with_train": overlap,
        "notes": ["Test set covers a narrower range than training (stitch length 26.5-30, Ne 22-34).",
                  "Single fabric structure only: single jersey, 100 % cotton.",
                  "'domain' is the range holding 98 % of the training data (stitch length 26-30 mm/10 loops); predictions outside it are extrapolations.",
                  "Thickness metrics measure agreement with the synthetic formula, not with real measurements."]}
(ROOT / "models/fabric_v1").mkdir(parents=True, exist_ok=True)
m.save(ROOT / "models/fabric_v1/model.joblib")
(ROOT / "models/fabric_v1/metrics.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
g, th = out["gsm"], out["thickness_mm"]
print(f"GSM (real)      test MAE {g['mae']:.2f} g/m2 | RMSE {g['rmse']:.2f} | R2 {g['r2']:.3f} | within 5%: {g['within_5pct']:.0%} | mean-predictor MAE {g['baseline_mae_mean_predictor']:.2f} | linear MAE {g['baseline_mae_linear_regression']:.2f}")
print(f"thickness (synthetic labels) MAE {th['mae']:.3f} mm | R2 {th['r2']:.3f}")
print(f"GSM unseen-combination CV (5 folds): MAE {np.mean(cv_mae):.2f} | R2 {np.mean(cv_r2):.3f} | MAE floor from identical-input label noise: {noise_floor:.2f}")
print(f"GSM EXTENDED model (+ fabric details, yarn process, comments) unseen-combination CV: MAE {np.mean(ext_mae):.2f} | R2 {np.mean(ext_r2):.3f}   (base: MAE {np.mean(cv_mae):.2f})")
print(f"test inputs also present in train: {overlap:.0%} | GSM +-2sigma coverage {cov:.0%}")
