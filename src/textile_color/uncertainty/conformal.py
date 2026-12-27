from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

MIN_FAMILY_POINTS = 60


def _quantile(scores: np.ndarray, alpha: float) -> float:
    s = np.sort(np.asarray(scores, float))
    n = len(s)
    if n == 0:
        raise ValueError("no calibration scores")
    k = int(np.ceil((n + 1) * (1.0 - alpha)))
    return float(s[min(k, n) - 1])


@dataclass
class ConformalCalibrator:
    alpha: float = 0.10
    q_norm: float = 1.0
    scores_norm: list[float] = field(default_factory=list)
    by_family_q: dict[str, float] = field(default_factory=dict)
    by_family_n: dict[str, int] = field(default_factory=dict)
    n_cal: int = 0
    nominal: float = 0.90
    family_level: float = 0.90
    source: str = "synthetic-split"

    @classmethod
    def fit(cls, sigma, de, family=None, alpha: float = 0.10, source: str = "synthetic-split"):
        sigma = np.asarray(sigma, float)
        de = np.asarray(de, float)
        scores = de / np.maximum(sigma, 1e-6)
        cal = cls(alpha=alpha, q_norm=_quantile(scores, alpha), scores_norm=scores.tolist(),
                  n_cal=int(len(scores)), nominal=1 - alpha, source=source)
        if family is not None:
            fam = np.asarray(family, dtype=object)
            for f in sorted(set(fam)):
                mask = fam == f
                if mask.sum() >= MIN_FAMILY_POINTS:
                    cal.by_family_q[str(f)] = _quantile(scores[mask], alpha)
                    cal.by_family_n[str(f)] = int(mask.sum())
        return cal

    def q_for(self, family: str | None = None) -> float:
        if family is not None and family in self.by_family_q:
            return self.by_family_q[family]
        return self.q_norm

    def bound(self, sigma, family=None):
        sigma = np.asarray(sigma, float)
        if family is None:
            q = self.q_norm
        elif isinstance(family, (list, tuple, np.ndarray)):
            q = np.asarray([self.q_for(str(f)) for f in family], float)
        else:
            q = self.q_for(str(family))
        return q * np.maximum(sigma, 1e-6)

    def p_pass(self, tolerance: float, sigma, family: str | None = None) -> float:
        if not self.scores_norm:
            return float("nan")
        s = np.asarray(self.scores_norm, float)
        if family is not None and str(family) in self.by_family_q:
            scale = self.by_family_q[str(family)] / max(self.q_norm, 1e-9)
            s = s / max(scale, 1e-9)
        sig = np.atleast_1d(np.asarray(sigma, float)).ravel()
        tol = float(np.asarray(tolerance, float).reshape(-1)[0])
        if sig.size == 0:
            return float("nan")
        if sig.size == 1:
            return float(np.mean(s <= tol / max(float(sig[0]), 1e-6)))
        probs = [float(np.mean(s <= tol / max(float(v), 1e-6))) for v in sig]
        return float(np.mean(probs))

    def p_pass_margin(self, margin, sigma, family=None) -> np.ndarray:
        margin = np.atleast_1d(np.asarray(margin, float))
        sigma = np.atleast_1d(np.asarray(sigma, float))
        s = np.asarray(self.scores_norm, float)
        if s.size == 0:
            return np.zeros(len(margin))
        out = np.zeros(len(margin))
        for i, (m, sg) in enumerate(zip(margin, sigma)):
            if m <= 0:
                out[i] = 0.0
                continue
            scale = 1.0
            if family is not None:
                f = family[i] if isinstance(family, (list, tuple, np.ndarray)) else family
                if str(f) in self.by_family_q:
                    scale = self.by_family_q[str(f)] / max(self.q_norm, 1e-9)
            out[i] = float(np.mean(s / max(scale, 1e-9) <= m / max(sg, 1e-6)))
        return out

    def to_dict(self) -> dict:
        return {
            "alpha": self.alpha, "nominal": self.nominal, "q_norm": self.q_norm,
            "n_cal": self.n_cal, "source": self.source,
            "by_family_q": self.by_family_q, "by_family_n": self.by_family_n,
            "scores_norm": [round(v, 6) for v in self.scores_norm],
        }

    def save(self, path) -> None:
        Path(path).write_text(json.dumps(self.to_dict(), indent=2), encoding="utf-8")

    @classmethod
    def load(cls, path):
        d = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls(alpha=d["alpha"], q_norm=d["q_norm"], scores_norm=d["scores_norm"],
                   by_family_q=d.get("by_family_q", {}), by_family_n=d.get("by_family_n", {}),
                   n_cal=d["n_cal"], nominal=d.get("nominal", 1 - d["alpha"]), source=d.get("source", ""))


def coverage_table(sigma, de, family, calibrator: ConformalCalibrator, levels=(0.80, 0.90, 0.95)) -> list[dict]:
    out = []
    for level in levels:
        alpha = 1 - level
        cal = ConformalCalibrator.fit(sigma, de, family, alpha=alpha, source=calibrator.source)
        bound = cal.bound(sigma, family)
        out.append({
            "nominal": level,
            "empirical": float(np.mean(np.asarray(de) <= bound)),
            "median_width": float(np.median(bound)),
            "p90_width": float(np.percentile(bound, 90)),
        })
    return out
