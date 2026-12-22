"""Raman spectrum classification: (1) dye colour group (6 classes), (2) exposure week (8 classes)."""
import warnings

import joblib
import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.svm import SVC

warnings.filterwarnings("ignore", category=FutureWarning)
TASKS = {"color_group": "Color_Group", "exposure_week": "Exposure_Week"}


def load(path) -> tuple[pd.DataFrame, np.ndarray, np.ndarray]:
    d = pd.read_csv(path)
    spec = [c for c in d.columns if c.startswith("raman_shift")]
    shifts = np.array([int(c.rsplit("_", 1)[1]) for c in spec])
    return d, d[spec].values.astype(float), shifts


def _normalise(X):                       # per-spectrum scaling so absolute intensity does not matter
    X = np.asarray(X, float)
    return X / np.maximum(np.abs(X).max(axis=1, keepdims=True), 1e-12)


def detrend_snv(X):
    """Remove a cubic baseline from each spectrum, then standard-normal-variate scaling (best by CV)."""
    X = np.asarray(X, float)
    t = np.linspace(0, 1, X.shape[1])
    out = np.array([r - np.polyval(np.polyfit(t, r, 3), t) for r in X])
    return (out - out.mean(1, keepdims=True)) / np.maximum(out.std(1, keepdims=True), 1e-9)


def candidates(n_comp=80):
    base = lambda clf: make_pipeline(FunctionTransformer(detrend_snv), StandardScaler(), PCA(n_comp, random_state=0), clf)
    return {
        "logreg": base(LogisticRegression(max_iter=3000, C=1.0)),
        "svm_rbf": base(SVC(C=10, gamma="scale", probability=True, random_state=0)),
        "random_forest": base(RandomForestClassifier(300, random_state=0, n_jobs=1)),
    }


class RamanClassifier:
    def __init__(self, pipes=None, classes=None, shifts=None, chosen=None):
        self.pipes, self.classes, self.shifts, self.chosen = pipes or {}, classes or {}, shifts, chosen or {}

    def predict(self, spectrum, top=3) -> dict:
        x = np.asarray(spectrum, float).reshape(1, -1)
        out = {}
        for task, pipe in self.pipes.items():
            p = pipe.predict_proba(x)[0]
            order = np.argsort(p)[::-1][:top]
            cls = self.classes[task]
            out[task] = {"label": str(cls[order[0]]), "confidence": float(p[order[0]]),
                         "top": [{"label": str(cls[i]), "probability": float(p[i])} for i in order]}
        return out

    def save(self, path):
        joblib.dump({"pipes": self.pipes, "classes": self.classes, "shifts": self.shifts, "chosen": self.chosen}, path)

    @classmethod
    def load(cls, path):
        d = joblib.load(path)
        return cls(d["pipes"], d["classes"], d["shifts"], d["chosen"])
