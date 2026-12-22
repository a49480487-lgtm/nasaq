"""Colour under more than one illuminant.

The forward model predicts CIELAB under D65 / 10 degrees, because that is how the
reference measurements were made. A shade can look acceptable under D65 and fail under
a warm white or a tri-band fluorescent lamp, so the protocol also reports each colour
under A and F11.

For a *measured* spectrum this is exact. For a predicted colour it needs a spectrum, and
the model does not produce one directly; we use the Kubelka-Munk reflectance of the same
recipe as the spectral proxy and say so wherever the number is shown. The illuminant
sensitivity of a recipe is therefore a property of the model spectrum, not a measured
metamerism index: a true metamerism index needs the target's measured spectrum as well.
"""
from __future__ import annotations

import numpy as np
import colour

from .color import WL, delta_e2000

_SHAPE = colour.SpectralShape(400, 700, 10)
_CMFS = colour.MSDS_CMFS["CIE 1964 10 Degree Standard Observer"].copy().align(_SHAPE)

#: display name -> colour-science illuminant key
ILLUMINANTS = {"D65": "D65", "F11": "FL11", "A": "A"}

_ILLUM = {k: colour.SDS_ILLUMINANTS[v].copy().align(_SHAPE) for k, v in ILLUMINANTS.items()}
_W = {k: (ill.values[:, None] * _CMFS.values) for k, ill in _ILLUM.items()}
_K = {k: 100.0 / w[:, 1].sum() for k, w in _W.items()}
_WHITE_XYZ = {k: _K[k] * w.sum(axis=0) / 100.0 for k, w in _W.items()}
_WHITE_XY = {k: colour.XYZ_to_xy(v) for k, v in _WHITE_XYZ.items()}


def reflectance_to_lab_under(R, illuminant: str = "D65") -> np.ndarray:
    """(n, 31) reflectance (0-1) -> (n, 3) CIELAB under the chosen illuminant."""
    if illuminant not in _W:
        raise ValueError(f"unknown illuminant {illuminant!r}; choose one of {list(_W)}")
    R = np.atleast_2d(np.asarray(R, float))
    xyz = _K[illuminant] * (R @ _W[illuminant]) / 100.0
    return colour.XYZ_to_Lab(xyz, _WHITE_XY[illuminant])


def delta_e_across_illuminants(R_a, R_b) -> dict[str, np.ndarray]:
    """CIEDE2000 between two reflectance sets, evaluated under each illuminant."""
    out = {}
    for name in _W:
        la = reflectance_to_lab_under(R_a, name)
        lb = reflectance_to_lab_under(R_b, name)
        out[name] = delta_e2000(la, lb)
    return out


def illuminant_sensitivity(R) -> np.ndarray:
    """How far a single spectrum moves when the illuminant changes: max over pairs, in dE00.

    This is the model's spectral proxy for metamerism. It says a recipe is risky under
    other light, not that it fails against a specific target.
    """
    labs = {k: reflectance_to_lab_under(R, k) for k in _W}
    pairs = [("D65", "F11"), ("D65", "A"), ("F11", "A")]
    return np.max(np.stack([delta_e2000(labs[a], labs[b]) for a, b in pairs]), axis=0)
