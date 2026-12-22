"""Kubelka-Munk physics model: dye concentrations -> reflectance spectrum.

Dye absorption bands are ILLUSTRATIVE (same constants used by the synthetic data
generator). Replace with measured values when real data is available.
"""
import numpy as np
from .color import WL

DYE_NAMES = ["yellow", "red", "blue"]


# Levafix Yellow / Red / Blue CA on cotton (water medium, D65/10 deg): spectra CALIBRATED on 15 REAL single-dye
# measurements from the PolyU 2025 dataset (see scripts/calibrate_polyu.py, configs/polyu_calibration.json).
# Validation on the 3 real RYB mixtures (never used in fitting): mean dE2000 = 2.2 (n = 3, equal-part mixtures only).
# Each K/S(l) per 1 % owf = slope * normalised asymmetric band; K/S is additive in concentration (Beer-Lambert-like).
_CAL = {  # lambda_max (nm), K/S_sum per % owf, (width_left, width_right, shape, baseline)
    "yellow": (430, 53.0076, (14.9016, 70.4144, 3.9319, 0.00021)),
    "red":    (540, 42.1088, (97.7825, 31.5453, 9.9998, 0.01812)),
    "blue":   (620, 47.2693, (71.1019, 32.3330, 4.2015, 0.14664)),
}


def _calibrated(name):
    lam, slope, (wl, wr, p, beta) = _CAL[name]
    w = np.where(WL < lam, wl, wr)
    band = np.exp(-0.5 * np.abs((WL - lam) / w) ** p) + beta
    return slope * band / band.sum()


# K/S per 1% owf, shape (3, 31): yellow, red, blue
K_DYES = np.stack([_calibrated("yellow"), _calibrated("red"), _calibrated("blue")])
S_FABRIC = 1.0
K_FABRIC = 0.00297 * np.ones_like(WL, float)   # fitted undyed-cotton K/S (PolyU calibration)


def ks_to_reflectance(ks):
    return 1 + ks - np.sqrt(ks ** 2 + 2 * ks)


def km_reflectance(conc):
    """conc: (n, 3) effective dye concentrations (% owf) -> (n, 31) reflectance."""
    conc = np.atleast_2d(np.asarray(conc, float))
    k = K_FABRIC + conc @ K_DYES
    return ks_to_reflectance(k / S_FABRIC)
