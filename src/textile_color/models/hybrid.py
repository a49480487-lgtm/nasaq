"""Hybrid forward model: Kubelka-Munk physics + XGBoost residual ensemble.

  Lab_pred = Lab_KM(conc, 100% fixation)  +  mean_k residual_k(recipe, process, Lab_KM)

The ensemble spread (std across members) is the uncertainty estimate.
v1 baseline written to unblock the API/UI; the model owner is expected to improve it.
"""
import joblib
import numpy as np
from xgboost import XGBRegressor

from .base import ForwardModel, as_array
from ..core.color import reflectance_to_lab
from ..core.kubelka_munk import km_reflectance


def km_lab(X: np.ndarray) -> np.ndarray:
    return reflectance_to_lab(km_reflectance(X[:, :3]))


class HybridModel(ForwardModel):
    def __init__(self, members=None):
        self.members = members or []

    @staticmethod
    def _features(X, km):
        return np.column_stack([X, km])

    def fit(self, X, Y, n_members=5, seed=42, **xgb_params):
        X = as_array(X)
        Y = np.asarray(Y, float)
        km = km_lab(X)
        F, R = self._features(X, km), Y - km
        rng = np.random.default_rng(seed)
        params = dict(n_estimators=300, max_depth=5, learning_rate=0.05,
                      subsample=0.8, colsample_bytree=0.8, n_jobs=1)
        params.update(xgb_params)
        self.members = []
        for k in range(n_members):
            idx = rng.choice(len(F), size=len(F), replace=True)      # bootstrap -> diversity
            m = XGBRegressor(random_state=seed + k, **params)
            m.fit(F[idx], R[idx])
            self.members.append(m)
        return self

    def _member_preds(self, X):
        X = as_array(X)
        km = km_lab(X)
        F = self._features(X, km)
        return km, np.stack([m.predict(F) for m in self.members])    # (k, n, 3)

    def predict(self, X):
        km, P = self._member_preds(X)
        return km + P.mean(axis=0)

    def predict_with_uncertainty(self, X):
        km, P = self._member_preds(X)
        return km + P.mean(axis=0), P.std(axis=0)

    def save(self, path):
        joblib.dump(self.members, path)

    @classmethod
    def load(cls, path):
        return cls(joblib.load(path))
