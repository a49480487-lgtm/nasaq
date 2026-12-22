"""THE CONTRACT between the model person and the backend/search person.

Any forward model must:
  * accept X with columns in exactly FEATURES order (units as in data/train.csv)
  * return Lab as an (n, 3) array in TARGETS order
Do not change FEATURES/TARGETS without telling the other person.
"""
from abc import ABC, abstractmethod
import numpy as np

FEATURES = ["yellow_pct", "red_pct", "blue_pct",
            "salt_gL", "alkali_gL", "temp_C", "time_min", "liquor_ratio"]
TARGETS = ["L", "a", "b"]


def as_array(X) -> np.ndarray:
    """Accept DataFrame (reordered to FEATURES) or ndarray; return float (n, 8)."""
    if hasattr(X, "columns"):
        X = X[FEATURES].values
    X = np.atleast_2d(np.asarray(X, float))
    if X.shape[1] != len(FEATURES):
        raise ValueError(f"expected {len(FEATURES)} columns {FEATURES}, got {X.shape[1]}")
    return X


class ForwardModel(ABC):
    """recipe + process -> predicted colour."""

    @abstractmethod
    def predict(self, X) -> np.ndarray:
        """(n, 8) -> (n, 3) Lab."""

    def predict_with_uncertainty(self, X):
        """(n, 8) -> (mean (n,3), std (n,3)). Override in the Ensemble model."""
        mean = self.predict(X)
        return mean, np.zeros_like(mean)
