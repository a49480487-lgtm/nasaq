"""Calibrate a Kubelka-Munk dye model on REAL PolyU data (Levafix CA Red/Yellow/Blue on cotton, water, D65/10 deg)
using the 15 SINGLE-dye measurements, then PREDICT the 3 real MIXTURE samples (true out-of-sample test).

K/S is additive in concentration (Beer-Lambert-like): K/S(l) = K/S_fabric + sum_d c_d * k_d(l).
Each k_d(l) = a_d * [ band(l; lambda_max, width, shape) + beta ]  with a_d fixed so that sum_l k_d = measured K/S_sum slope.
Free params per dye: width, shape, baseline beta (+1 shared fabric K/S). lambda_max from the paper's calibration table."""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
from scipy.optimize import least_squares
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "src"))
from textile_color.core.color import WL, reflectance_to_lab, delta_e2000
from textile_color.core.kubelka_munk import ks_to_reflectance

d = pd.read_csv(ROOT / "data/real/polyu_water.csv")
LAM = {"blue": 620, "red": 540, "yellow": 430}
single = {k: d[d.dye_name == f"Levafix {k.title()} CA"].sort_values("total_dye_conc_%owf") for k in LAM}
mix = d[d.dye_name.str.contains("mix")].sort_values("total_dye_conc_%owf")
lab_of = lambda df: df[["L*", "a*", "b*"]].values

# K/S_sum slope per % owf: linear fit through the origin on c >= 0.5 (K/S is linear there)
slope = {}
for k, s in single.items():
    s2 = s[s["total_dye_conc_%owf"] >= 0.5]
    slope[k] = float(np.sum(s2["K/S_sum_400-700nm"] * s2["total_dye_conc_%owf"]) / np.sum(s2["total_dye_conc_%owf"] ** 2))

def kd(name, wl, wr, shape, beta):
    w = np.where(WL < LAM[name], wl, wr)
    b = np.exp(-0.5 * np.abs((WL - LAM[name]) / w) ** shape) + beta
    return slope[name] * b / b.sum()

def spectrum(conc: dict, P):
    ks = P["f0"] * np.ones_like(WL, float)
    for k, c in conc.items():
        ks = ks + c * kd(k, *P[k])
    return ks

def predict_lab(conc, P):
    return reflectance_to_lab(ks_to_reflectance(spectrum(conc, P)))[0]

names = list(LAM)
def unpack(x):
    P = {"f0": x[0]}
    for i, k in enumerate(names):
        P[k] = tuple(x[1 + 4 * i: 5 + 4 * i])
    return P

def residuals(x, items):
    P = unpack(x)
    r = []
    for conc, lab in items:
        r.extend(predict_lab(conc, P) - lab)
    return np.array(r)

def items_from_single(): 
    out = []
    for k, s in single.items():
        for c, lab in zip(s["total_dye_conc_%owf"], lab_of(s)): out.append(({k: c}, lab))
    return out
train = items_from_single()
x0 = [0.05] + [50, 50, 3, 0.05] * 3
lo = [0.0] + [10, 10, 1.2, 0.0] * 3; hi = [0.3] + [250, 250, 10, 1.0] * 3
fit = least_squares(residuals, x0, bounds=(lo, hi), args=(train,), x_scale="jac")
P = unpack(fit.x)

def report(items, tag):
    pr = np.array([predict_lab(c, P) for c, _ in items]); tr = np.array([l for _, l in items])
    de = delta_e2000(pr, tr)
    print(f"{tag}: n={len(items)}  mean dE2000={de.mean():.2f}  max={de.max():.2f}")
    return pr, tr, de
print("fitted:", {k: tuple(round(float(v), 2) for v in P[k]) for k in names}, "| fabric K/S", round(float(P['f0']), 3))
print("K/S_sum slopes per %owf:", {k: round(v, 1) for k, v in slope.items()})
_, _, _de = report(train, "TRAIN  single dyes (15)")
for (c, l), e in zip(train, _de):
    k = list(c)[0]; print(f"   {k:6s} {c[k]:>4}%  measured {np.round(l,1)}  predicted {np.round(predict_lab(c, P),1)}  dE2000 {e:.1f}")
# out-of-sample: the 3 real mixtures
mix_items = [({"red": r, "yellow": y, "blue": b}, l) for r, y, b, l in zip(mix["red_%owf"], mix["yellow_%owf"], mix["blue_%owf"], lab_of(mix))]
pr, tr, de = report(mix_items, "TEST   real mixtures  (3)")
for (c, _), p_, t_, e in zip(mix_items, pr, tr, de):
    print(f"   R{c['red']} Y{c['yellow']} B{c['blue']}  predicted {np.round(p_,1)}  measured {np.round(t_,1)}  dE2000 {e:.2f}")
# leave-one-concentration-out on single dyes (interpolation check)
cv = []
allitems = [(k, c, lab) for k, s in single.items() for c, lab in zip(s["total_dye_conc_%owf"], lab_of(s))]
for j in range(len(allitems)):
    tr_it = [({k: c}, l) for i, (k, c, l) in enumerate(allitems) if i != j]
    f = least_squares(residuals, x0, bounds=(lo, hi), args=(tr_it,), x_scale="jac")
    k, c, l = allitems[j]; cv.append(delta_e2000(predict_lab({k: c}, unpack(f.x)), l))
print(f"LOO-CV single-dye points (15): mean dE2000={np.mean(cv):.2f}  max={np.max(cv):.2f}")
json.dump({"slopes": slope, "lambda_max": LAM, "params": {k: [float(v) for v in P[k]] for k in names}, "fabric_ks": float(P["f0"])},
          open(ROOT / "configs/polyu_calibration.json", "w"), indent=2)
