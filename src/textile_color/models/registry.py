"""Single place the backend gets its model from.
TEXTILE_MODEL=physics|hybrid. Default: hybrid if models/v1/hybrid.joblib exists, else physics."""
import os
from pathlib import Path
from .base import ForwardModel
from .physics_only import PhysicsOnlyModel

MODEL_DIR = Path(os.environ.get("TEXTILE_MODEL_DIR",
                                Path(__file__).resolve().parents[3] / "models" / "v1"))


def hybrid_available() -> bool:
    return (MODEL_DIR / "hybrid.joblib").exists()


def get_calibrator():
    """The split-conformal calibrator that ships with the trained model.

    Falls back to a deliberately conservative multiplier when no calibration file exists,
    so a missing file can never make an interval look tighter than it is.
    """
    from ..uncertainty.conformal import ConformalCalibrator
    f = MODEL_DIR / "calibration.json"
    if f.exists():
        return ConformalCalibrator.load(f)
    return ConformalCalibrator(alpha=0.10, q_norm=2.8, scores_norm=[], n_cal=0,
                               nominal=0.90, source="uncalibrated fallback (2.8 sigma)")


def get_model(name: str | None = None) -> ForwardModel:
    name = name or os.environ.get("TEXTILE_MODEL") or ("hybrid" if hybrid_available() else "physics")
    if name == "physics":
        return PhysicsOnlyModel()
    if name == "hybrid":
        from .hybrid import HybridModel
        return HybridModel.load(MODEL_DIR / "hybrid.joblib")
    raise ValueError(f"unknown model '{name}'")
