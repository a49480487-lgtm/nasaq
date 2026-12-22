"""Knitted-fabric data: stitch length, yarn count, machine and fabric diameter -> GSM (real) and thickness (SYNTHETIC).

Source: Training_Data_cleaned.xlsx / Testing_Data_cleaned.xlsx (100 % cotton single jersey, gauge 24).
The real files have NO thickness column. `thickness_mm` is generated from a simple packing-density model and is
flagged `thickness_source = synthetic`; replace it with measured thickness when the data arrives.
"""
import numpy as np
import pandas as pd

FEATURES = ["stitch_length_mm10", "yarn_count_ne", "machine_diameter_in", "fabric_diameter_in"]
# optional inputs of the EXTENDED GSM model. Excluded on purpose: gauge (a single value, 24, in the data) and
# "Actual Type" (contains a "LOW GSM" tag that may be derived from the weight itself = label leakage).
EXTRA_CAT = ["fabric_details", "yarn_process", "comments"]
LABELS = {  # feature -> (human label, unit)
    "stitch_length_mm10": ("Stitch length", "mm per 10 loops"),
    "yarn_count_ne": ("Yarn count", "Ne (cotton)"),
    "machine_diameter_in": ("Machine diameter", "inches"),
    "fabric_diameter_in": ("Fabric diameter", "inches"),
}


def synthetic_thickness(sl_mm10, ne, gsm, seed=42):
    """thickness_mm = GSM / (1000 x bulk density in g/cm3). Bulk density rises with fabric tightness K = sqrt(tex) / loop length.
    ASSUMPTION (typical single jersey: K ~ 1.5, density ~ 0.20 g/cm3, thickness ~ 0.7 mm). Not measured."""
    rng = np.random.default_rng(seed)
    tex = 590.5 / np.asarray(ne, float)
    k = np.sqrt(tex) / (np.asarray(sl_mm10, float) / 10.0)
    rho = np.clip(0.20 + 0.10 * (k - 1.5), 0.10, 0.32) * rng.lognormal(0, 0.06, size=len(tex))
    return np.clip(np.asarray(gsm, float) / (1000.0 * rho), 0.25, 2.5).round(3)


def load_split(name: str, root) -> pd.DataFrame:
    return pd.read_csv(f"{root}/data/fabric/{name}.csv")
