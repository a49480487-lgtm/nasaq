from __future__ import annotations

from dataclasses import dataclass, asdict

import numpy as np

from ..core.kubelka_munk import DYE_NAMES
from ..utils.config import load_config

WATER_L_PER_KG_PER_LR = 1.0
CP_WATER = 4.186
T_INLET = 25.0
HOLD_KWH_PER_MIN = 0.0006


@dataclass
class CostModel:
    dye_price: dict
    salt_price: float = 0.12
    alkali_price: float = 0.35
    water_price: float = 0.0015
    energy_price: float = 0.12
    machine_price: float = 0.02

    @classmethod
    def default(cls) -> "CostModel":
        cfg = load_config("costs") if _has("costs") else {}
        dyes = load_config("dyes")["dyes"]
        prices = {k: float(cfg.get("dye_price", {}).get(k, dyes[k]["price"])) for k in DYE_NAMES}
        return cls(dye_price=prices,
                   salt_price=float(cfg.get("salt_price", 0.12)),
                   alkali_price=float(cfg.get("alkali_price", 0.35)),
                   water_price=float(cfg.get("water_price", 0.0015)),
                   energy_price=float(cfg.get("energy_price", 0.12)),
                   machine_price=float(cfg.get("machine_price", 0.02)))

    def breakdown(self, conc, process) -> dict:
        conc = np.atleast_2d(np.asarray(conc, float))
        if isinstance(process, dict):
            def g(*names):
                for n in names:
                    if n in process:
                        return float(process[n])
                raise KeyError(names[0])
            salt = g("salt", "salt_gL"); alkali = g("alkali", "alkali_gL")
            temp = g("temperature", "temp_C"); time_min = g("time", "time_min")
            lr = g("liquorRatio", "liquor_ratio")
        else:
            arr = np.atleast_2d(np.asarray(process, float))
            salt, alkali, temp, time_min, lr = (arr[:, 0], arr[:, 1], arr[:, 2], arr[:, 3], arr[:, 4])
        dye = conc / 100.0 @ np.array([self.dye_price[k] for k in DYE_NAMES])
        salt_c = salt * lr / 1000.0 * self.salt_price
        alkali_c = alkali * lr / 1000.0 * self.alkali_price
        water_c = lr * WATER_L_PER_KG_PER_LR * self.water_price
        energy_kwh = lr * CP_WATER * np.maximum(temp - T_INLET, 0) / 3600.0 \
            + HOLD_KWH_PER_MIN * time_min * np.maximum(temp - T_INLET, 0) / 40.0
        energy_c = energy_kwh * self.energy_price
        machine_c = self.machine_price * time_min / 60.0
        total = dye + salt_c + alkali_c + water_c + energy_c + machine_c

        def _f(x):
            arr = np.asarray(x, float).ravel()
            return float(arr[0]) if arr.size else 0.0

        if np.asarray(total).size == 1:
            return {"dye": _f(dye), "salt": _f(salt_c), "alkali": _f(alkali_c), "water": _f(water_c),
                    "energy": _f(energy_c), "machine": _f(machine_c), "total": _f(total)}
        return {
            "dye": [_f(v) for v in np.ravel(dye)],
            "salt": [_f(v) for v in np.ravel(salt_c)],
            "alkali": [_f(v) for v in np.ravel(alkali_c)],
            "water": [_f(v) for v in np.ravel(water_c)],
            "energy": [_f(v) for v in np.ravel(energy_c)],
            "machine": [_f(v) for v in np.ravel(machine_c)],
            "total": [_f(v) for v in np.ravel(total)],
        }

    def per_kg(self, conc, process):
        total = self.breakdown(conc, process)["total"]
        return np.atleast_1d(np.asarray(total, float))

    def to_dict(self) -> dict:
        return asdict(self)


def _has(name: str) -> bool:
    from pathlib import Path
    return (Path(__file__).resolve().parents[3] / "configs" / f"{name}.yaml").exists()


def price_vector() -> np.ndarray:
    d = load_config("dyes")["dyes"]
    return np.array([d[n]["price"] for n in DYE_NAMES], float)


def recipe_cost(conc) -> np.ndarray:
    return np.atleast_2d(np.asarray(conc, float)) @ price_vector()
