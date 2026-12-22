"""Train every model once (about a minute): colour hybrid, fabric GSM/thickness, Raman classifiers.
Run:  python scripts/train_all.py"""
import subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
for script in ("train_hybrid.py", "train_fabric.py", "train_raman.py"):
    print(f"\n=== {script} ===", flush=True)
    r = subprocess.run([sys.executable, str(ROOT / "scripts" / script)], cwd=ROOT)
    if r.returncode:
        sys.exit(f"{script} failed")
print("\nAll models trained.")
