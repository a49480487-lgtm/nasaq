"""Synthetic dyeing dataset: cotton + 3 reactive dyes (yellow, red, blue).

recipe + process -> fixation (non-linear, with interior optima) -> effective dye
-> Kubelka-Munk -> Lab (+ measurement noise).

v2 (2026-12) replaces the v1 fixation model, which was monotone in every process
variable and therefore let an optimiser win by pushing salt, alkali, temperature and
time to their bounds. v2 adds the two effects that create real optima in reactive
exhaust dyeing:

  * alkaline hydrolysis of the reactive group, which grows with alkali, temperature
    and time and destroys dye before it can fix;
  * the fall in substantivity (dye-fibre affinity) above about 70 C, which offsets
    the faster diffusion at higher temperature.

The result is an interior optimum in alkali (~10 g/L Na2CO3), temperature (~63 C)
and time (~65 min), a saturating response to salt, and a mild preference for a lower
liquor ratio. The shape is documented in `docs/simulator.md` and in
`configs/process_ranges.yaml`; the constants are illustrative and calibrated to
nothing. Dye spectra are the real PolyU-calibrated ones (see core/kubelka_munk.py).
"""
import numpy as np
import pandas as pd
from scipy.stats import qmc

from ..core.color import WL, reflectance_to_lab
from ..core.kubelka_munk import km_reflectance

DATASET_VERSION = "v2-2026-12"
DYE_COST = (8.0, 12.0, 10.0)   # only for the 'cost' column (UI uses real USD prices)

# --- chemistry constants (illustrative, see module docstring) -----------------
K0 = 0.045          # 1/min at 60 C
EA_R = 7200.0       # apparent activation energy / R, K
T_REF = 333.15      # 60 C
K_SALT = 35.0       # g/L, half-saturation of the salt effect
HYD_ALK = 11.0      # g/L Na2CO3 where hydrolysis becomes dominant
HYD_T = 66.0        # C where hydrolysis becomes fast
T_OPT = 62.0        # C, substantivity maximum
T_SIGMA = 15.0      # C, width of the substantivity bell
HYD_MAX = 0.70      # fraction of fixation lost at full hydrolysis
BOND_LOSS = 0.30    # additional loss from hydrolysis of already-fixed dye
BOND_T = 70.0       # C where bond hydrolysis becomes fast


def _arrhenius(temp_c):
    return np.exp(-EA_R * (1.0 / (np.asarray(temp_c, float) + 273.15) - 1.0 / T_REF))


def _salt_effect(salt):
    salt = np.asarray(salt, float)
    return salt / (salt + K_SALT)


def _alkali_activation(alkali):
    return 1.0 / (1.0 + np.exp(-(np.asarray(alkali, float) - 4.5) / 1.6))


def _hydrolysis(alkali, temp_c, time_min):
    """Fraction of dye lost to alkaline hydrolysis, 0..1 (free dye plus fixed dye)."""
    alkali = np.asarray(alkali, float); temp_c = np.asarray(temp_c, float); time_min = np.asarray(time_min, float)
    alk = 1.0 / (1.0 + np.exp(-(alkali - HYD_ALK) / 1.8))
    tmp = 1.0 / (1.0 + np.exp(-(temp_c - HYD_T) / 7.0))
    tme = 1.0 - np.exp(-time_min / 50.0)
    free = HYD_MAX * alk * tmp * tme
    bond = BOND_LOSS * (1.0 - np.exp(-time_min / 110.0)) * alk * (1.0 / (1.0 + np.exp(-(temp_c - BOND_T) / 8.0)))
    return np.clip(free + bond, 0.0, 1.0)


def _substantivity(temp_c):
    return np.exp(-((np.asarray(temp_c, float) - T_OPT) ** 2) / (2.0 * T_SIGMA ** 2))


def fixation(salt, alkali, temp, time_min, total_dye):
    """Fraction of dye that actually fixes. Interior optima in alkali, temperature and time."""
    rate = K0 * _arrhenius(temp)
    kinetics = 1.0 - np.exp(-rate * np.asarray(time_min, float))
    salt_eff = 0.45 + 0.55 * _salt_effect(salt)
    alk_eff = _alkali_activation(alkali)
    hyd = _hydrolysis(alkali, temp, time_min)
    ads = _substantivity(temp)
    overload = 1.0 / (1.0 + 0.02 * np.asarray(total_dye, float) ** 2)
    f = 0.97 * kinetics * salt_eff * alk_eff * (1.0 - hyd) * ads * overload
    return np.clip(f, 0.02, 0.96)


# The calibrated spectra describe dyeing under the paper's standard process. We ASSUME that
# equals our reference process (salt 50 g/L, alkali 10 g/L, 60 C, 60 min, ~2 % dye).
F_REF = float(fixation(50.0, 10.0, 60.0, 60.0, 2.0))


def _shade_family(L, a, b):
    C = np.hypot(a, b)
    if C < 8:
        return "Greys / neutrals"
    if L > 70:
        return "Pastels (L* > 70)"
    h = np.degrees(np.arctan2(b, a)) % 360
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


def generate(n=4000, seed=42, noise_de=0.3) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    lo = np.array([0, 0, 0, 20, 5, 50, 30, 6])
    hi = np.array([3, 3, 3, 80, 20, 80, 90, 20])
    X = qmc.scale(qmc.LatinHypercube(d=8, seed=seed).random(n), lo, hi)
    X[:, :3][rng.random((n, 3)) < 0.25] = 0.0            # sparse mixtures
    X[np.all(X[:, :3] == 0, axis=1), 0] = 0.3

    conc = X[:, :3]
    f = fixation(X[:, 3], X[:, 4], X[:, 5], X[:, 6], conc.sum(axis=1))
    R = km_reflectance(conc * (f / F_REF)[:, None])
    lab = reflectance_to_lab(R) + rng.normal(0, noise_de / np.sqrt(3), (n, 3))
    lab_km = reflectance_to_lab(km_reflectance(conc))
    cost = conc @ np.array(DYE_COST)

    cols = ["yellow_pct", "red_pct", "blue_pct", "salt_gL", "alkali_gL", "temp_C", "time_min", "liquor_ratio"]
    df = pd.DataFrame(X, columns=cols)
    df["fixation"], df["cost"] = f, cost
    df[["L", "a", "b"]] = lab
    df[["L_km", "a_km", "b_km"]] = lab_km
    df[[f"R{w}" for w in WL]] = np.round(R, 4)

    # grouping keys for recipe-grouped cross-validation: which dyes are present, at what depth
    pattern = (df[["yellow_pct", "red_pct", "blue_pct"]] > 0).astype(int).astype(str).agg("".join, axis=1)
    depth = pd.cut(df[["yellow_pct", "red_pct", "blue_pct"]].sum(axis=1),
                   bins=[-0.01, 0.5, 1.5, 3.0, 9.0], labels=["trace", "light", "medium", "deep"])
    df["recipe_group"] = pattern + "_" + depth.astype(str)
    df["shade_family"] = [_shade_family(L, a, b) for L, a, b in lab]
    return df


def split(df: pd.DataFrame, seed=42):
    """train/val/test random 70/15/15; green-ish mixtures held out entirely as OOD test."""
    df = df.copy()
    df.insert(0, "id", range(len(df)))
    ood = (df.red_pct == 0) & (df.yellow_pct > 1.0) & (df.blue_pct > 1.0)
    pool = df[~ood].sample(frac=1, random_state=seed)
    a, b = int(0.70 * len(pool)), int(0.85 * len(pool))
    return {"train": pool.iloc[:a], "val": pool.iloc[a:b], "test": pool.iloc[b:], "test_ood": df[ood]}
