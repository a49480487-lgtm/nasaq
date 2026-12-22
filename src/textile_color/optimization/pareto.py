import numpy as np


def non_dominated(points) -> np.ndarray:
    """points (n, k), all minimised -> boolean mask of non-dominated rows."""
    p = np.asarray(points, float)
    keep = np.ones(len(p), bool)
    for i in range(len(p)):
        if not keep[i]:
            continue
        dom = np.all(p <= p[i], axis=1) & np.any(p < p[i], axis=1)
        if dom.any():
            keep[i] = False
    return keep
