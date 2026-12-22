import numpy as np
from textile_color.core.color import reflectance_to_lab
from textile_color.core.kubelka_munk import km_reflectance


def L(conc):
    return reflectance_to_lab(km_reflectance(conc))[0, 0]


def test_undyed_fabric_is_near_white():
    assert L([[0, 0, 0]]) > 85


def test_more_dye_is_darker():
    assert L([[0, 0, 0.5]]) > L([[0, 0, 1.5]]) > L([[0, 0, 3.0]])


def test_reflectance_in_0_1():
    R = km_reflectance(np.random.default_rng(0).uniform(0, 3, (50, 3)))
    assert R.min() >= 0 and R.max() <= 1
