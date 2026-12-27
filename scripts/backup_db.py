import sqlite3
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / "backups" / f"app-{time.strftime('%Y%m%d-%H%M%S')}.db"
target.parent.mkdir(exist_ok=True)
with sqlite3.connect(root / "data" / "app.db") as source, sqlite3.connect(target) as copy:
    source.backup(copy)
print(target)
