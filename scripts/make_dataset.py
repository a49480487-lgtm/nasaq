"""Generate the synthetic dataset and write data/{train,val,test,test_ood,all}.csv.
Run:  python scripts/make_dataset.py --n 4000"""
import argparse, hashlib, json, sys
from datetime import datetime, timezone
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from textile_color.data.generate import DATASET_VERSION, F_REF, generate, split

ap = argparse.ArgumentParser()
ap.add_argument("--n", type=int, default=4000)
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args()
df = generate(a.n, a.seed)
(ROOT / "data").mkdir(exist_ok=True)
parts = split(df, a.seed)
for name, part in parts.items():
    part.to_csv(ROOT / "data" / f"{name}.csv", index=False)
    print(f"{name:9s} {len(part)} rows")
df.to_csv(ROOT / "data" / "all.csv", index=False)

meta = {
    "dataset_version": DATASET_VERSION,
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "n": int(a.n), "seed": int(a.seed), "fixation_reference": round(float(F_REF), 4),
    "splits": {k: int(len(v)) for k, v in parts.items()},
    "note": "Synthetic process effects from a documented simulator; dye spectra calibrated on real PolyU data.",
}
(ROOT / "data" / "dataset_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
print(json.dumps(meta, indent=2))
