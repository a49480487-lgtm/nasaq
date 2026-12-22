"""The calibrated physics must keep reproducing the REAL PolyU measurements (Levafix CA, cotton, water)."""
from pathlib import Path
import numpy as np, pandas as pd
from textile_color.core.color import delta_e2000, reflectance_to_lab
from textile_color.core.kubelka_munk import km_reflectance

d = pd.read_csv(Path(__file__).resolve().parents[2] / "data/real/polyu_water.csv")


def pred(df):
    conc = df[["yellow_%owf", "red_%owf", "blue_%owf"]].values
    return reflectance_to_lab(km_reflectance(conc))


def test_single_dyes_match_real_measurements():
    s = d[~d.dye_name.str.contains("mix")]
    de = delta_e2000(pred(s), s[["L*", "a*", "b*"]].values)
    assert len(s) == 15 and de.mean() < 2.5 and de.max() < 5.0


def test_real_mixtures_predicted_out_of_sample():
    m = d[d.dye_name.str.contains("mix")]
    de = delta_e2000(pred(m), m[["L*", "a*", "b*"]].values)
    assert len(m) == 3 and de.mean() < 3.0
