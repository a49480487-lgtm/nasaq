"""Evaluation helpers shared by the training script and (later) notebooks."""
import numpy as np
from ..core.color import delta_e2000
from ..models.base import FEATURES, TARGETS

BINS = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, np.inf]
BIN_LABELS = ["0–0.25", "0.25–0.5", "0.5–0.75", "0.75–1.0", "1.0–1.25",
              "1.25–1.5", "1.5–2.0", "2.0–3.0", ">3.0"]


def hue_family(L, a, b) -> str:
    C = float(np.hypot(a, b))
    if C < 8:
        return "Greys / neutrals"
    if L > 70:
        return "Pastels (L* > 70)"
    h = float(np.degrees(np.arctan2(b, a)) % 360)
    if h >= 340 or h < 40:
        return "Red / Burgundy"
    if h < 75:
        return "Orange / Brown"
    if h < 110:
        return "Yellow / Gold"
    if h < 200:
        return "Green / Olive"
    if h < 300:
        return "Blue / Navy"
    return "Purple / Violet"


def evaluate(model, df) -> dict:
    X = df[FEATURES].values
    Y = df[TARGETS].values
    mean, std = model.predict_with_uncertainty(X)
    de = delta_e2000(mean, Y)
    err = mean - Y
    ss_res = (err ** 2).sum(axis=0)
    ss_tot = ((Y - Y.mean(axis=0)) ** 2).sum(axis=0)
    channels = [{"channel": f"{c}*", "mae": float(np.abs(err[:, i]).mean()),
                 "rmse": float(np.sqrt((err[:, i] ** 2).mean())),
                 "r2": float(1 - ss_res[i] / ss_tot[i])} for i, c in enumerate("Lab")]
    hist = np.histogram(de, bins=BINS)[0]
    fam: dict[str, list] = {}
    for d, (L, a, b) in zip(de, Y):
        fam.setdefault(hue_family(L, a, b), []).append(d)
    # fraction of channel errors inside +-2 sigma of the ensemble spread (honest coverage)
    coverage = float((np.abs(err) <= 2 * np.maximum(std, 1e-9)).mean())
    return {
        "n": int(len(df)),
        "mean_de": float(de.mean()), "median_de": float(np.median(de)),
        "p90_de": float(np.percentile(de, 90)),
        "within_1_de": float((de <= 1.0).mean()),
        "r2_mean": float(np.mean([c["r2"] for c in channels])),
        "coverage_2sigma": coverage,
        "channels": channels,
        "error_distribution": [{"bin": l, "count": int(c)} for l, c in zip(BIN_LABELS, hist)],
        "hue_accuracy": sorted(
            [{"family": k, "deltaE": float(np.mean(v)), "samples": len(v)} for k, v in fam.items()],
            key=lambda r: r["family"]),
    }
