from textile_color.core.color import hex_to_lab
from textile_color.models.registry import get_model
from textile_color.optimization.explore import Process, cost_model_for, explore

PROC = Process(salt=50, alkali=10, temperature=60, time=60, liquorRatio=10)
PRICES = {"yellow": 18.4, "red": 21.6, "blue": 24.9, "salt": 0.14, "alkali": 0.36}


def test_cost_breakdown_includes_water_energy_and_machine():
    cm = cost_model_for(PRICES)
    b = cm.breakdown([[0, 0.468, 0]], PROC.as_dict())
    assert abs(b["dye"] - 0.101) < 0.001
    assert abs(b["salt"] - 0.070) < 1e-6
    assert b["water"] > 0 and b["energy"] > 0 and b["machine"] > 0
    assert abs(b["total"] - sum(v for k, v in b.items() if k != "total")) < 1e-9


def test_process_window_has_interior_optima():
    from textile_color.optimization.chance import process_bounds, process_defaults
    bounds, defaults = process_bounds(), process_defaults()
    for name in ("alkali_gL", "temp_C", "time_min"):
        lo, hi = bounds[name]
        assert lo < defaults[name] < hi


def test_explore_contract_shape():
    r = explore(hex_to_lab("#23345C"), get_model(), PROC, PRICES, max_delta_e=1.5)
    assert {"candidates", "front", "recommendations", "achievable"} <= r.keys()
    assert [x["kind"] for x in r["recommendations"]] == ["accuracy", "balanced", "cost"]
    c = r["candidates"][0]
    assert {"id", "recipe", "hex", "lab", "deltaE", "cost", "uncertainty", "onFront", "pPass"} <= c.keys()
    assert 0.0 <= c["pPass"] <= 1.0
