"""Physics baseline (Kubelka-Munk, assumes 100% fixation). Used as a MOCK by the
backend until the real Hybrid model is ready, and later as the comparison baseline.
It ignores process columns, so it cannot optimise process conditions."""
import numpy as np
from .base import ForwardModel, as_array
from ..core.color import reflectance_to_lab
from ..core.kubelka_munk import km_reflectance


class PhysicsOnlyModel(ForwardModel):
    PLACEHOLDER_STD = 1.5   # fake uncertainty so the UI can be built now

    def predict(self, X):
        X = as_array(X)
        return reflectance_to_lab(km_reflectance(X[:, :3]))

    def predict_with_uncertainty(self, X):
        mean = self.predict(X)
        return mean, np.full_like(mean, self.PLACEHOLDER_STD)
