"""xlsx -> clean CSVs (+ synthetic thickness).  Run:  python scripts/prepare_fabric_data.py <Training.xlsx> <Testing.xlsx>"""
import sys
from pathlib import Path
import pandas as pd
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "src"))
from textile_color.fabric.data import synthetic_thickness

tr = pd.read_excel(sys.argv[1]).rename(columns={"St.Len": "stitch_length_mm10", "Yarn Count (Ne)": "yarn_count_ne",
      "D (inches)": "machine_diameter_in", "F. Dia (inches)": "fabric_diameter_in", "GSM (Numerical)": "gsm", "Color": "color_name",
      "G": "gauge", "Fab Details": "fabric_details", "Actual Type": "actual_type", "Comments": "comments", "Yarn Count": "yarn_raw"})
te = pd.read_excel(sys.argv[2]).rename(columns={"SL (mm for 10L)": "stitch_length_mm10", "YC (Ne, 100% Cotton)": "yarn_count_ne",
      "M/C D (inches)": "machine_diameter_in", "F. Dia (inches)": "fabric_diameter_in", "GSM": "gsm", "Color": "color_name"})
cols = ["stitch_length_mm10", "yarn_count_ne", "machine_diameter_in", "fabric_diameter_in", "gsm", "color_name"]
# extra columns exist ONLY in the Training file (the Testing file has no gauge / fabric details / yarn type / comments)
tr["comments"] = tr["comments"].fillna("none").astype(str)
tr["yarn_process"] = tr["yarn_raw"].astype(str).str.split("-").str[3:].str.join("-")
top = tr["yarn_process"].value_counts().head(12).index
tr["yarn_process"] = tr["yarn_process"].where(tr["yarn_process"].isin(top), "other")
EXTRA = ["gauge", "fabric_details", "actual_type", "yarn_process", "comments"]
(ROOT / "data/fabric").mkdir(parents=True, exist_ok=True)
for name, d, seed in (("train", tr[cols + EXTRA].dropna(subset=cols), 1), ("test", te[cols].dropna(), 2)):
    d = d.copy()
    d["thickness_mm"] = synthetic_thickness(d.stitch_length_mm10, d.yarn_count_ne, d.gsm, seed)
    d["thickness_source"] = "synthetic"
    d.to_csv(ROOT / f"data/fabric/{name}.csv", index=False)
    print(name, len(d), "rows | GSM", d.gsm.min(), "-", d.gsm.max(), "| thickness mm", d.thickness_mm.min(), "-", d.thickness_mm.max())
