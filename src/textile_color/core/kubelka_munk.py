import numpy as np
from .color import WL

DYE_NAMES = ["yellow", "red", "blue"]


_CAL = {
    "yellow": (430, 53.0076, (14.9016, 70.4144, 3.9319, 0.00021)),
    "red":    (540, 42.1088, (97.7825, 31.5453, 9.9998, 0.01812)),
    "blue":   (620, 47.2693, (71.1019, 32.3330, 4.2015, 0.14664)),
}


def _calibrated(name):
    lam, slope, (wl, wr, p, beta) = _CAL[name]
    w = np.where(WL < lam, wl, wr)
    band = np.exp(-0.5 * np.abs((WL - lam) / w) ** p) + beta
    return slope * band / band.sum()


K_DYES = np.stack([_calibrated("yellow"), _calibrated("red"), _calibrated("blue")])
S_FABRIC = 1.0
K_FABRIC = 0.00297 * np.ones_like(WL, float)


def ks_to_reflectance(ks):
    return 1 + ks - np.sqrt(ks ** 2 + 2 * ks)


def km_reflectance(conc):
    conc = np.atleast_2d(np.asarray(conc, float))
    k = K_FABRIC + conc @ K_DYES
    return ks_to_reflectance(k / S_FABRIC)
