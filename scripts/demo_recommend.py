"""Pick a colour from test.csv as the 'requested' colour and show recommended recipes.
Run:  python scripts/demo_recommend.py --row 5"""
import argparse, time
import pandas as pd
from textile_color.models.registry import get_model
from textile_color.optimization.search import recommend
from textile_color.optimization.cost import recipe_cost

ap = argparse.ArgumentParser()
ap.add_argument("--row", type=int, default=0)
ap.add_argument("--max-de", type=float, default=1.5)
a = ap.parse_args()

df = pd.read_csv("data/test.csv")
r = df.iloc[a.row]
target = [r.L_km, r.a_km, r.b_km]       # a colour the physics model CAN reach
print(f"Target Lab = {[round(x, 1) for x in target]}  (true recipe: "
      f"Y {r.yellow_pct:.2f} R {r.red_pct:.2f} B {r.blue_pct:.2f}, "
      f"cost {recipe_cost([[r.yellow_pct, r.red_pct, r.blue_pct]])[0]:.1f})")
t = time.time()
recs = recommend(target, get_model(), max_delta_e=a.max_de)
print(f"search time: {time.time() - t:.1f}s\n")
for x in recs:
    rc = ", ".join(f"{k[0].upper()} {v:.2f}" for k, v in x.recipe.items())
    print(f"{x.label:12s} dE {x.delta_e:5.2f}  cost {x.cost:5.1f}  ok={x.meets_tolerance}  [{rc}]  {x.hex_target}->{x.hex_pred}")
