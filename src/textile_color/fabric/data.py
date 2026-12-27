import numpy as np
import pandas as pd

FEATURES = ["stitch_length_mm10", "yarn_count_ne", "machine_diameter_in", "fabric_diameter_in"]
EXTRA_CAT = ["fabric_details", "yarn_process", "comments"]
LABELS = {
    "stitch_length_mm10": ("Stitch length", "mm per 10 loops"),
    "yarn_count_ne": ("Yarn count", "Ne (cotton)"),
    "machine_diameter_in": ("Machine diameter", "inches"),
    "fabric_diameter_in": ("Fabric diameter", "inches"),
}


def synthetic_thickness(sl_mm10, ne, gsm, seed=42):
    rng = np.random.default_rng(seed)
    tex = 590.5 / np.asarray(ne, float)
    k = np.sqrt(tex) / (np.asarray(sl_mm10, float) / 10.0)
    rho = np.clip(0.20 + 0.10 * (k - 1.5), 0.10, 0.32) * rng.lognormal(0, 0.06, size=len(tex))
    return np.clip(np.asarray(gsm, float) / (1000.0 * rho), 0.25, 2.5).round(3)


def load_split(name: str, root) -> pd.DataFrame:
    return pd.read_csv(f"{root}/data/fabric/{name}.csv")
