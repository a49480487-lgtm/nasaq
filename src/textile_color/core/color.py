"""Spectrum -> CIE L*a*b* (D65, 10-degree observer) and colour difference. Vectorised."""
import numpy as np
import colour

WL = np.arange(400, 701, 10)  # 31 wavelengths
_SHAPE = colour.SpectralShape(400, 700, 10)
_ILLUM = colour.SDS_ILLUMINANTS["D65"].copy().align(_SHAPE)
_CMFS = colour.MSDS_CMFS["CIE 1964 10 Degree Standard Observer"].copy().align(_SHAPE)
_W = _ILLUM.values[:, None] * _CMFS.values          # (31, 3)
_K = 100.0 / _W[:, 1].sum()
WHITE_XYZ = _K * _W.sum(axis=0) / 100.0              # perfect reflector, 0-1 scale
WHITE_XY = colour.XYZ_to_xy(WHITE_XYZ)


def reflectance_to_lab(R):
    """R: (n, 31) or (31,) reflectance 0-1 -> (n, 3) Lab."""
    R = np.atleast_2d(np.asarray(R, float))
    xyz = _K * (R @ _W) / 100.0
    return colour.XYZ_to_Lab(xyz, WHITE_XY)


def delta_e2000(lab1, lab2):
    """Colour difference (CIEDE2000). Inputs broadcastable (n, 3)."""
    return np.asarray(colour.delta_E(np.asarray(lab1, float), np.asarray(lab2, float),
                                     method="CIE 2000"))


def lab_to_rgb(lab):
    """Single Lab triple -> {'r': int, 'g': int, 'b': int} in 0..255."""
    xyz = colour.Lab_to_XYZ(np.asarray(lab, float), WHITE_XY)
    rgb = np.clip(colour.XYZ_to_sRGB(xyz, illuminant=WHITE_XY), 0, 1)
    r, g, b = (int(round(v * 255)) for v in rgb)
    return {"r": r, "g": g, "b": b}


def hex_to_rgb(hex_color: str):
    """'#rrggbb' -> {'r': int, 'g': int, 'b': int} in 0..255."""
    h = hex_color.lstrip("#")
    if len(h) != 6:
        raise ValueError("expected #rrggbb")
    return {"r": int(h[0:2], 16), "g": int(h[2:4], 16), "b": int(h[4:6], 16)}


def lab_to_hex(lab):
    """Single Lab triple -> '#rrggbb' for UI swatches (approximate, display only)."""
    rgb = lab_to_rgb(lab)
    return f"#{rgb['r']:02x}{rgb['g']:02x}{rgb['b']:02x}".upper()


def hex_to_lab(hex_color: str):
    """'#rrggbb' -> Lab in the SAME colour space the models use (relative to WHITE_XY)."""
    h = hex_color.lstrip("#")
    if len(h) != 6:
        raise ValueError("expected #rrggbb")
    rgb = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255.0
    xyz = colour.sRGB_to_XYZ(rgb, illuminant=WHITE_XY)
    return np.asarray(colour.XYZ_to_Lab(xyz, WHITE_XY), float)


def shade_family(L, a, b) -> str:
    """Coarse hue family used for per-family calibration reporting."""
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
