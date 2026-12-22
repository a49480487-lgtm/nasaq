"""Pick the best classifier per task by 5-fold CV, evaluate on a held-out 20 %, save models + demo spectra.
Run: python scripts/train_raman.py"""
import json, sys, time
from datetime import date
from pathlib import Path
import numpy as np
from sklearn.base import clone
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "src"))
from textile_color.raman.model import RamanClassifier, TASKS, candidates, load

d, X, shifts = load(ROOT / "data/raman/raman_all.csv.gz")
print(f"{len(d)} spectra x {X.shape[1]} points ({shifts[0]}-{shifts[-1]} cm-1) | raw intensity range {X.min():.3g} .. {X.max():.3g}")
strata = d["Color_Group"] + "_" + d["Exposure_Week"].astype(str)
idx_tr, idx_te = train_test_split(np.arange(len(d)), test_size=0.2, stratify=strata, random_state=42)
pipes, classes, chosen, report = {}, {}, {}, {}
for task, col in TASKS.items():
    y = d[col].astype(str).values
    cv = StratifiedKFold(5, shuffle=True, random_state=0)
    scores = {}
    for name, pipe in candidates().items():
        t0 = time.time(); scores[name] = float(cross_val_score(clone(pipe), X[idx_tr], y[idx_tr], cv=cv, n_jobs=1).mean())
        print(f"  [{task}] {name:14s} CV acc {scores[name]:.3f}  ({time.time() - t0:.0f}s)")
    best = max(scores, key=scores.get)
    pipe = clone(candidates()[best]).fit(X[idx_tr], y[idx_tr])
    pred = pipe.predict(X[idx_te]); labels = list(pipe.classes_)
    pipes[task], classes[task], chosen[task] = pipe, labels, best
    report[task] = {"chosen_model": best, "cv_accuracy_by_model": scores, "test_accuracy": float(accuracy_score(y[idx_te], pred)),
                    "test_macro_f1": float(f1_score(y[idx_te], pred, average="macro")), "labels": labels,
                    "confusion_matrix": confusion_matrix(y[idx_te], pred, labels=labels).tolist(), "n_test": int(len(idx_te)),
                    "chance_level": float(1 / len(labels))}
    print(f"  -> {task}: {best} | TEST acc {report[task]['test_accuracy']:.3f} | macro-F1 {report[task]['test_macro_f1']:.3f} | chance {1 / len(labels):.2f}")
(ROOT / "models/raman_v1").mkdir(parents=True, exist_ok=True)
RamanClassifier(pipes, classes, shifts, chosen).save(ROOT / "models/raman_v1/model.joblib")
demo = d.iloc[idx_te][["Color_Group", "Exposure_Week"]].copy(); demo["spectrum"] = [x.round(4).tolist() for x in X[idx_te]]
(ROOT / "models/raman_v1/demo_spectra.json").write_text(demo.to_json(orient="records"), encoding="utf-8")
info = {"trained_on": date.today().isoformat(), "n_spectra": int(len(d)), "n_points": int(X.shape[1]), "shift_range_cm1": [int(shifts[0]), int(shifts[-1])],
        "split": "80/20 stratified random split (colour x week)", "tasks": report,
        "caveats": ["200 spectra per colour (25 per exposure week). Spectra measured on the same fabric spot may be near-duplicates, so a random split can overestimate accuracy.",
                    "Exposure week is a fading-stage label, not a recipe property; it does not feed the colour-formulation model."]}
(ROOT / "models/raman_v1/metrics.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
