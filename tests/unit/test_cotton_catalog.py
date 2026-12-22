"""Unit tests for the 10-color cotton catalog, 1/2/3-dye prediction, and technical process recommendations."""
from textile_color.core.cotton_catalog import (
    BASE_COLORS_SPEC,
    COTTON_FABRICS,
    SHADE_LEVELS,
    build_cotton_palette,
    predict_cotton_recipe,
    recommend_process_conditions,
)
from textile_color.models.physics_only import PhysicsOnlyModel


def test_palette_has_10_base_colors_and_ascending_depth_shades():
    model = PhysicsOnlyModel()
    palette = build_cotton_palette(model)
    assert len(palette) == 10
    assert len(BASE_COLORS_SPEC) == 10
    for color in palette:
        assert len(color["shades"]) == len(SHADE_LEVELS) == 6
        # Very Light should have higher L* than Deep
        assert color["shades"][0]["lab"]["L"] > color["shades"][-1]["lab"]["L"]
        for shade in color["shades"]:
            assert shade["hex"].startswith("#") and len(shade["hex"]) == 7
            assert set(shade["rgb"].keys()) == {"r", "g", "b"}
            assert set(shade["lab"].keys()) == {"L", "a", "b"}


def test_process_recommendation_scales_with_depth_gsm_and_weight():
    light = recommend_process_conditions(0.3, fabric_type="cotton_poplin", gsm=130, fabric_weight_kg=50)
    dark = recommend_process_conditions(3.2, fabric_type="cotton_fleece", gsm=310, fabric_weight_kg=200)
    assert light["shade_depth"] == "Light"
    assert dark["shade_depth"] == "Deep"
    assert dark["salt"] > light["salt"]
    assert dark["alkali"] > light["alkali"]
    assert dark["liquor_ratio"] > light["liquor_ratio"]
    assert dark["water_liters"] == dark["fabric_weight_kg"] * dark["liquor_ratio"]
    assert 10.5 <= light["ph"] <= dark["ph"] <= 11.6


def test_predict_cotton_recipe_supports_1_2_and_3_dyes():
    model = PhysicsOnlyModel()
    palette = build_cotton_palette(model)

    # Pure Yellow shade should be matched closely with 1 dye when target_lab is passed
    yellow_med = palette[0]["shades"][3]
    res_1 = predict_cotton_recipe(
        target_hex=None,
        target_lab=yellow_med["lab"],
        model=model,
        fabric_type="cotton_single_jersey",
        gsm=180,
        fabric_weight_kg=100,
        max_dyes=3,
    )
    assert res_1["dye_count"] == 1
    assert res_1["deltaE"] < 0.5
    assert len(res_1["dyes"]) == 1
    assert res_1["dyes"][0]["quantity_g"] > 0

    # Brown medium shade (3 dyes)
    brown_med = next(c for c in palette if c["id"] == "brown")["shades"][3]
    res_3 = predict_cotton_recipe(
        target_hex=brown_med["hex"],
        target_lab=None,
        model=model,
        fabric_type="cotton_twill",
        gsm=250,
        fabric_weight_kg=50,
        max_dyes=3,
    )
    assert 1 <= res_3["dye_count"] <= 3
    assert res_3["deltaE"] < 2.0
    assert res_3["process"]["water_liters"] == res_3["process"]["fabric_weight_kg"] * res_3["process"]["liquor_ratio"]
    assert len(COTTON_FABRICS) >= 5
