import joblib
import numpy as np
import pandas as pd
from xgboost import XGBRegressor

from .data import EXTRA_CAT, FEATURES

TARGETS = {"gsm": "gsm", "thickness_mm": "thickness_mm"}
GSM_MONOTONE = {"stitch_length_mm10": -1, "yarn_count_ne": -1, "tightness": 1}


def engineer(df: pd.DataFrame) -> pd.DataFrame:
    X = df[FEATURES].astype(float).copy()
    tex = 590.5 / X["yarn_count_ne"]
    X["tightness"] = np.sqrt(tex) / (X["stitch_length_mm10"] / 10.0)
    X["diameter_ratio"] = X["fabric_diameter_in"] / X["machine_diameter_in"]
    return X


def engineer_ext(df: pd.DataFrame, vocab: dict) -> pd.DataFrame:
    X = engineer(df)
    for c in EXTRA_CAT:
        col = df[c].astype(str).values
        for v in vocab[c]:
            X[f"{c}={v}"] = (col == v).astype(float)
    return X


class FabricModel:
    def __init__(self, members=None, domain=None, full_range=None, ext_members=None, vocab=None):
        self.members = members or {}
        self.domain = domain or {}
        self.full_range = full_range or {}
        self.ext_members = ext_members or []
        self.vocab = vocab or {}

    def fit(self, df: pd.DataFrame, n_members=5, seed=42):
        X = engineer(df)
        self.domain = {c: [float(df[c].quantile(0.01)), float(df[c].quantile(0.99))] for c in FEATURES}
        self.full_range = {c: [float(df[c].min()), float(df[c].max())] for c in FEATURES}
        rng = np.random.default_rng(seed)
        for t in TARGETS:
            y = df[t].values.astype(float)
            ms = []
            mono = tuple(GSM_MONOTONE.get(c, 0) for c in X.columns) if t == "gsm" else None
            for k in range(n_members):
                idx = rng.choice(len(X), size=len(X), replace=True)
                ms.append(XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8,
                                       colsample_bytree=0.9, n_jobs=1, random_state=seed + k,
                                       monotone_constraints=mono).fit(X.iloc[idx], y[idx]))
            self.members[t] = ms
        if all(c in df.columns and df[c].notna().all() for c in EXTRA_CAT):
            self.vocab = {c: sorted(df[c].astype(str).unique()) for c in EXTRA_CAT}
            Xe = engineer_ext(df, self.vocab)
            mono = tuple(GSM_MONOTONE.get(c, 0) for c in Xe.columns)
            y = df["gsm"].values.astype(float)
            self.ext_members = []
            for k in range(n_members):
                idx = rng.choice(len(Xe), size=len(Xe), replace=True)
                self.ext_members.append(XGBRegressor(n_estimators=350, max_depth=6, learning_rate=0.05, subsample=0.8,
                                                     colsample_bytree=0.9, n_jobs=1, random_state=seed + 100 + k,
                                                     monotone_constraints=mono).fit(Xe.iloc[idx], y[idx]))
        return self

    def predict(self, df: pd.DataFrame, extended: bool = False) -> dict:
        X = engineer(df)
        out = {}
        for t, ms in self.members.items():
            P = np.stack([m.predict(X) for m in ms])
            out[t] = (P.mean(axis=0), P.std(axis=0))
        if extended:
            if not self.ext_members:
                raise ValueError("extended model not available")
            Xe = engineer_ext(df, self.vocab)
            P = np.stack([m.predict(Xe) for m in self.ext_members])
            out["gsm"] = (P.mean(axis=0), P.std(axis=0))
        return out

    def out_of_range(self, row: dict) -> list:
        return [f for f in FEATURES if not (self.domain[f][0] <= row[f] <= self.domain[f][1])]

    def save(self, path):
        joblib.dump({"members": self.members, "domain": self.domain, "full_range": self.full_range,
                     "ext_members": self.ext_members, "vocab": self.vocab}, path)

    @classmethod
    def load(cls, path):
        d = joblib.load(path)
        return cls(d["members"], d["domain"], d.get("full_range"), d.get("ext_members"), d.get("vocab"))
