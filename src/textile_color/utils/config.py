import os
from functools import lru_cache
from pathlib import Path
import yaml


def _config_dir() -> Path:
    env = os.environ.get("TEXTILE_CONFIG_DIR")
    return Path(env) if env else Path(__file__).resolve().parents[3] / "configs"


@lru_cache(maxsize=None)
def load_config(name: str) -> dict:
    """load_config('dyes') -> dict from configs/dyes.yaml"""
    with open(_config_dir() / f"{name}.yaml", encoding="utf-8") as f:
        return yaml.safe_load(f)
