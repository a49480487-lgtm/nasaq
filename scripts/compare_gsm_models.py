"""Fair comparison of GSM models on the REAL knitting data (reproduces docs/gsm_model_comparison.md).
Run:  python scripts/compare_gsm_models.py /path/to/Raw_Data_cleaned.xlsx      (about 5 minutes on one CPU core)
Protocols: P1 random row split | P2 official Training->Testing files | P3 unseen input combinations (GroupKFold)."""
import sys, time, warnings; warnings.filterwarnings("ignore")
sys.path.insert(0, 'src')
import numpy as np, pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import GroupKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from xgboost import XGBRegressor
from textile_color.fabric.model import engineer, GSM_MONOTONE

d = pd.read_excel(sys.argv[1]); d.columns = [c.strip() for c in d.columns]
d = d.drop_duplicates().reset_index(drop=True)                      # exactly as in the notebook
d = d.rename(columns={"St.Len": "stitch_length_mm10", "Yarn Count (Ne)": "yarn_count_ne", "D (inches)": "machine_diameter_in", "F. Dia (inches)": "fabric_diameter_in", "GSM (Numerical)": "gsm"})
d["Comments"] = d["Comments"].fillna("none")
d["yarn_proc"] = d["Yarn Count"].str.split("-").str[3:].str.join("-")
top = d.yarn_proc.value_counts().head(12).index; d["yarn_proc"] = d.yarn_proc.where(d.yarn_proc.isin(top), "other")
NUM4 = ["stitch_length_mm10", "yarn_count_ne", "machine_diameter_in", "fabric_diameter_in"]
CAT_LOW = ["Fab Details", "Actual Type", "Comments", "yarn_proc"]
y = d.gsm.values.astype(float)
key = d[NUM4].round(2).astype(str).agg("|".join, axis=1); grp = key.factorize()[0]
print(f"{len(d)} unique rows | {grp.max()+1} distinct 4-input combinations | rows per combination: median {pd.Series(grp).value_counts().median():.0f}")

def xgb(mono, extra=False):
    def make(): 
        return XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8, colsample_bytree=0.9, n_jobs=1, random_state=0)
    return make
def feats_mine(df): return engineer(df.rename(columns={}))            # 4 numeric + tightness + diameter ratio
def fit_predict(name, tr, te):
    ytr = tr.gsm.values
    if name == "LinearRegression (their pipeline: all features, no Color)":
        ct = ColumnTransformer([("n", "passthrough", NUM4 + ["G"]), ("c", OneHotEncoder(handle_unknown="ignore"), CAT_LOW)])
        return Pipeline([("p", ct), ("m", LinearRegression())]).fit(tr, ytr).predict(te)
    if name == "LinearRegression (4 numeric only)":
        return LinearRegression().fit(tr[NUM4], ytr).predict(te[NUM4])
    if name == "RandomForest 150 (their model class, 4 numeric)":
        return RandomForestRegressor(150, random_state=0, n_jobs=1, min_samples_leaf=1).fit(tr[NUM4], ytr).predict(te[NUM4])
    if name == "RandomForest 150 (numeric + G + categorical)":
        ct = ColumnTransformer([("n", "passthrough", NUM4 + ["G"]), ("c", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT_LOW)])
        return Pipeline([("p", ct), ("m", RandomForestRegressor(150, random_state=0, n_jobs=1))]).fit(tr, ytr).predict(te)
    if name == "XGBoost monotone (MINE, 4 inputs)":
        Xtr = engineer(tr); mono = tuple(GSM_MONOTONE.get(c, 0) for c in Xtr.columns)
        m = XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8, colsample_bytree=0.9, n_jobs=1, random_state=0, monotone_constraints=mono)
        return m.fit(Xtr, ytr).predict(engineer(te))
    if name == "XGBoost free (4 inputs)":
        m = XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8, colsample_bytree=0.9, n_jobs=1, random_state=0)
        return m.fit(engineer(tr), ytr).predict(engineer(te))
    if name == "XGBoost free (4 inputs + G + categorical)":
        ct = ColumnTransformer([("n", "passthrough", NUM4 + ["G"]), ("c", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT_LOW)])
        m = XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8, colsample_bytree=0.9, n_jobs=1, random_state=0)
        return Pipeline([("p", ct), ("m", m)]).fit(tr, ytr).predict(te)
NAMES = ["LinearRegression (their pipeline: all features, no Color)", "LinearRegression (4 numeric only)", "RandomForest 150 (their model class, 4 numeric)",
         "RandomForest 150 (numeric + G + categorical)", "XGBoost monotone (MINE, 4 inputs)", "XGBoost free (4 inputs)", "XGBoost free (4 inputs + G + categorical)"]

print("\nP1  random 80/20 row split (the notebook's protocol; rows of the same input combination leak between train and test)")
tr, te = train_test_split(d, test_size=0.2, random_state=42)
for n in NAMES:
    p = fit_predict(n, tr, te); print(f"   {n:58s} MAE {mean_absolute_error(te.gsm, p):5.2f}  R2 {r2_score(te.gsm, p):.3f}", flush=True)
import time
res = {n: {"mae": [], "r2": []} for n in NAMES}
for k, (a, b) in enumerate(GroupKFold(5).split(d, y, grp)):
    tr, te = d.iloc[a], d.iloc[b]
    for n in NAMES:
        p = fit_predict(n, tr, te); res[n]["mae"].append(mean_absolute_error(te.gsm, p)); res[n]["r2"].append(r2_score(te.gsm, p))
print("\nP3  UNSEEN input combinations (GroupKFold 5, whole combinations held out)")
for n in NAMES: print(f"   {n:58s} MAE {np.mean(res[n]['mae']):5.2f} (+-{np.std(res[n]['mae']):.2f})  R2 {np.mean(res[n]['r2']):.3f}")
# P2: the official Training -> Testing files (only the 4 numeric inputs exist in the Testing file)
trf, tef = pd.read_csv('data/fabric/train.csv'), pd.read_csv('data/fabric/test.csv')
print(f"\nP2  official Training -> Testing files  ({len(trf)} -> {len(tef)} rows; test has NO extra columns, narrower range)")
for n in ["LinearRegression (4 numeric only)", "RandomForest 150 (their model class, 4 numeric)", "XGBoost monotone (MINE, 4 inputs)", "XGBoost free (4 inputs)"]:
    p = fit_predict(n, trf, tef); print(f"   {n:58s} MAE {mean_absolute_error(tef.gsm, p):5.2f}  R2 {r2_score(tef.gsm, p):.3f}")
# sparse-region behaviour: does the model respect physics outside the dense range?
probe = pd.DataFrame([{"stitch_length_mm10": s, "yarn_count_ne": 30, "machine_diameter_in": 34, "fabric_diameter_in": 72} for s in (26, 28.5, 30, 32, 36)])
print("\nPhysics probe (SL 26, 28.5, 30, 32, 36 -> GSM; should fall as the stitch gets longer):")
for n in ["RandomForest 150 (their model class, 4 numeric)", "XGBoost free (4 inputs)", "XGBoost monotone (MINE, 4 inputs)"]:
    print(f"   {n:58s}", np.round(fit_predict(n, d, probe), 1).tolist())
