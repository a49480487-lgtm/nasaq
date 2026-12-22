"""Cost per kilogram of dyed fabric, including water, energy and machine time.

The v1 cost function counted dyes, salt and alkali only. That made every process change
look free, so the optimiser had no reason to prefer 60 C over 80 C or 60 minutes over
90. This version prices what a dyehouse actually pays for:

    dyes        sum(c_pct / 100 * price_usd_per_kg_dye)
    salt        salt_gL * liquor_ratio / 1000 * price_salt
    alkali      alkali_gL * liquor_ratio / 1000 * price_alkali
    water       liquor_ratio * price_water              (litres per kg of fabric)
    energy      heating + holding, kWh per kg of fabric
    machine     machine time per kg of fabric

Default prices are typical figures, not quotes; the interface lets the user replace the
dye prices, and every cost in the API is returned with the price set it used.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

import numpy as np

from ..core.kubelka_munk import DYE_NAMES
from ..utils.config import load_config

#: litres of water per kg of fabric per unit of liquor ratio
WATER_L_PER_KG_PER_LR = 1.0
#: specific heat of water, kJ per kg per K
CP_WATER = 4.186
#: cold water inlet temperature, C
T_INLET = 25.0
#: holding loss factor, kWh per kg per minute per 40 K above inlet
HOLD_KWH_PER_MIN = 0.0006


@dataclass
class CostModel:
    dye_price: dict          # slot -> USD per kg of dye
    salt_price: float = 0.12      # USD per kg
    alkali_price: float = 0.35    # USD per kg (soda ash)
    water_price: float = 0.0015   # USD per litre (1.50 USD per m3)
    energy_price: float = 0.12    # USD per kWh
    machine_price: float = 0.02   # USD per kg of fabric per hour of machine time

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
        """conc (n,3) % owf, process dict or (n,5) array -> cost components per kg."""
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
            # numpy 2.3 refuses float() on arrays with ndim > 0, so take the elements explicitly
            arr = np.asarray(x, float).ravel()
            return float(arr[0]) if arr.size else 0.0

        if np.asarray(total).size == 1:
            return {"dye": _f(dye), "salt": _f(salt_c), "alkali": _f(alkali_c), "water": _f(water_c),
                    "energy": _f(energy_c), "machine": _f(machine_c), "total": _f(total)}
        # per-row breakdown: a list of dicts keeps every value a plain float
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
    """Dye-only cost, kept for backwards compatibility with v1 callers."""
    return np.atleast_2d(np.asarray(conc, float)) @ price_vector()
