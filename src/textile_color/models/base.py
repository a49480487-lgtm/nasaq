from abc import ABC, abstractmethod
import numpy as np

FEATURES = ["yellow_pct", "red_pct", "blue_pct",
            "salt_gL", "alkali_gL", "temp_C", "time_min", "liquor_ratio"]
TARGETS = ["L", "a", "b"]


def as_array(X) -> np.ndarray:
    if hasattr(X, "columns"):
        X = X[FEATURES].values
    X = np.atleast_2d(np.asarray(X, float))
    if X.shape[1] != len(FEATURES):
        raise ValueError(f"expected {len(FEATURES)} columns {FEATURES}, got {X.shape[1]}")
    return X


class ForwardModel(ABC):

    @abstractmethod
    def predict(self, X) -> np.ndarray:
        pass

    def predict_with_uncertainty(self, X):
        mean = self.predict(X)
        return mean, np.zeros_like(mean)
