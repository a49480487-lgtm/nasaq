"""Merge the six per-colour Raman CSVs into one compressed file.  Run: python scripts/prepare_raman_data.py <dir with *_cleaned.csv>"""
import sys
from pathlib import Path
import pandas as pd
ROOT = Path(__file__).resolve().parents[1]
src = Path(sys.argv[1])
parts = [pd.read_csv(src / f"{c}_cleaned.csv", encoding="utf-8-sig") for c in ("Pink", "LightYellow", "LightBrown", "Grey", "DarkGreen", "DarkBlue")]
d = pd.concat(parts, ignore_index=True)
(ROOT / "data/raman").mkdir(parents=True, exist_ok=True)
d.to_csv(ROOT / "data/raman/raman_all.csv.gz", index=False, compression="gzip")
spec = [c for c in d.columns if c.startswith("raman_shift")]
print(len(d), "spectra,", len(spec), "points,", spec[0], "...", spec[-1])
