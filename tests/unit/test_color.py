import numpy as np
from textile_color.core.color import reflectance_to_lab, delta_e2000, lab_to_hex


def test_perfect_white_is_L100():
    lab = reflectance_to_lab(np.ones(31))
    assert abs(lab[0, 0] - 100) < 0.5 and abs(lab[0, 1]) < 0.5 and abs(lab[0, 2]) < 0.5


def test_delta_e_same_color_is_zero():
    lab = np.array([[50.0, 10.0, -20.0]])
    assert delta_e2000(lab, lab)[0] == 0


def test_hex_format():
    h = lab_to_hex([50, 0, 0])
    assert h.startswith("#") and len(h) == 7
