import numpy as np
from textile_color.models.registry import get_model
from textile_color.optimization.cost import recipe_cost
from textile_color.optimization.pareto import non_dominated
from textile_color.optimization.search import recommend
from textile_color.core.color import reflectance_to_lab
from textile_color.core.kubelka_munk import km_reflectance


def test_cost_is_linear_in_concentration():
    assert np.isclose(recipe_cost([[1, 0, 0]])[0], 8.0)
    assert np.isclose(recipe_cost([[2, 0, 0]])[0], 16.0)


def test_pareto_filter():
    pts = [[1, 5], [2, 3], [3, 4], [4, 1]]    # [3,4] is dominated by [2,3]
    assert non_dominated(pts).tolist() == [True, True, False, True]


def test_recommend_finds_reachable_color():
    target = reflectance_to_lab(km_reflectance([[1.0, 0.5, 0.8]]))[0]
    recs = recommend(target, get_model("physics"), seed=1)
    assert recs and recs[0].delta_e < 0.5
    assert all(r.cost > 0 for r in recs)


def test_unavailable_dye_is_not_used():
    target = reflectance_to_lab(km_reflectance([[1.0, 0.0, 1.0]]))[0]
    recs = recommend(target, get_model("physics"), available=("yellow", "blue"), seed=1)
    assert all(r.recipe["red"] == 0 for r in recs)
