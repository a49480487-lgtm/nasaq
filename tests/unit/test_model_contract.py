import numpy as np, pandas as pd, pytest
from textile_color.core.color import delta_e2000
from textile_color.models.base import FEATURES, TARGETS, as_array
from textile_color.models.registry import get_model

df = pd.read_csv("data/test.csv")


def test_columns_in_data_match_contract():
    assert all(c in df.columns for c in FEATURES + TARGETS)


def test_physics_matches_km_columns_in_dataset():
    pred = get_model("physics").predict(df[FEATURES])
    de = delta_e2000(pred, df[["L_km", "a_km", "b_km"]].values)
    assert de.mean() < 0.15            # same physics as the data generator


def test_shapes_and_uncertainty():
    m = get_model("physics")
    X = df[FEATURES].values[:7]
    assert m.predict(X).shape == (7, 3)
    mean, std = m.predict_with_uncertainty(X)
    assert mean.shape == std.shape == (7, 3)


def test_wrong_columns_rejected():
    with pytest.raises(ValueError):
        as_array(np.zeros((3, 5)))
