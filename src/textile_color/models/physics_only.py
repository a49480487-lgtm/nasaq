import numpy as np
from .base import ForwardModel, as_array
from ..core.color import reflectance_to_lab
from ..core.kubelka_munk import km_reflectance


class PhysicsOnlyModel(ForwardModel):
    PLACEHOLDER_STD = 1.5

    def predict(self, X):
        X = as_array(X)
        return reflectance_to_lab(km_reflectance(X[:, :3]))

    def predict_with_uncertainty(self, X):
        mean = self.predict(X)
        return mean, np.full_like(mean, self.PLACEHOLDER_STD)
