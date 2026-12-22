"""Unified SQLite persistence layer (8 tables):
1. users              - user accounts
2. user_state         - per-user JSON workspace state
3. reactive_dyes      - shared base catalog (user_id IS NULL) + per-user private dyes (user_id = uid)
4. dye_spectra        - measured K/S spectral curves per dye (required for model_supported = 1)
5. dyeing_recipes     - strictly user-isolated cotton dyeing formulations (user_id NOT NULL)
6. lab_measurements   - real spectrophotometer measurements linked to recipes and users
7. prediction_logs    - per-user audit log of forward & inverse AI predictions
8. model_versions     - model registry with architecture, honest data source, and metrics
"""
from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path

from textile_color.core.color import WL
from textile_color.core.kubelka_munk import K_DYES

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = Path(os.environ.get("DB_PATH", ROOT / "data" / "app.db"))


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(DB_PATH, check_same_thread=False)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


def _ensure_column(c: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {r["name"] for r in c.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        c.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


SEED_REACTIVE_DYES = [
    {
        "code": "RD-001",
        "commercial_name": "Levafix Yellow CA",
        "manufacturer": "DyStar",
        "ci_name": "C.I. Reactive Yellow 145",
        "dye_type": "Bifunctional (MCT/VS)",
        "color_family": "Yellow",
        "hex": "#F2B705",
        "shades": [
            {"label": "Light (0.2% owf)", "pct_owf": 0.2, "hex": "#FAE588"},
            {"label": "Medium (1.0% owf)", "pct_owf": 1.0, "hex": "#F2B705"},
            {"label": "Dark (2.5% owf)", "pct_owf": 2.5, "hex": "#C98F00"},
        ],
        "price_usd_kg": 18.4,
        "max_pct_owf": 3.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.0,
        "model_slot": "yellow",
        "model_supported": 1,
        "calibration_source": "PolyU 2025 real single-dye cotton reflectance measurements (D65/10°)",
        "notes": "Calibrated primary yellow supported by Kubelka-Munk + Hybrid AI model.",
    },
    {
        "code": "RD-002",
        "commercial_name": "Levafix Red CA",
        "manufacturer": "DyStar",
        "ci_name": "C.I. Reactive Red 195",
        "dye_type": "Bifunctional (MCT/VS)",
        "color_family": "Red",
        "hex": "#C1121F",
        "shades": [
            {"label": "Light (0.2% owf)", "pct_owf": 0.2, "hex": "#EFA0A8"},
            {"label": "Medium (1.0% owf)", "pct_owf": 1.0, "hex": "#C1121F"},
            {"label": "Dark (2.5% owf)", "pct_owf": 2.5, "hex": "#7D0A14"},
        ],
        "price_usd_kg": 21.6,
        "max_pct_owf": 3.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.0,
        "model_slot": "red",
        "model_supported": 1,
        "calibration_source": "PolyU 2025 real single-dye cotton reflectance measurements (D65/10°)",
        "notes": "Calibrated primary red supported by Kubelka-Munk + Hybrid AI model.",
    },
    {
        "code": "RD-003",
        "commercial_name": "Levafix Blue CA",
        "manufacturer": "DyStar",
        "ci_name": "C.I. Reactive Blue 222",
        "dye_type": "Bifunctional (MCT/VS)",
        "color_family": "Blue",
        "hex": "#1D3A8A",
        "shades": [
            {"label": "Light (0.2% owf)", "pct_owf": 0.2, "hex": "#8AA4D6"},
            {"label": "Medium (1.0% owf)", "pct_owf": 1.0, "hex": "#1D3A8A"},
            {"label": "Dark (2.5% owf)", "pct_owf": 2.5, "hex": "#0F1F4D"},
        ],
        "price_usd_kg": 24.9,
        "max_pct_owf": 3.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.0,
        "model_slot": "blue",
        "model_supported": 1,
        "calibration_source": "PolyU 2025 real single-dye cotton reflectance measurements (D65/10°)",
        "notes": "Calibrated primary blue supported by Kubelka-Munk + Hybrid AI model.",
    },
    {
        "code": "RD-004",
        "commercial_name": "Remazol Brilliant Orange 3R",
        "manufacturer": "DyStar",
        "ci_name": "C.I. Reactive Orange 16",
        "dye_type": "Vinyl Sulfone (VS)",
        "color_family": "Orange",
        "hex": "#E8590C",
        "shades": [
            {"label": "Light (0.25% owf)", "pct_owf": 0.25, "hex": "#F8B288"},
            {"label": "Medium (1.2% owf)", "pct_owf": 1.2, "hex": "#E8590C"},
            {"label": "Dark (2.8% owf)", "pct_owf": 2.8, "hex": "#A63705"},
        ],
        "price_usd_kg": 15.2,
        "max_pct_owf": 3.5,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.2,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; not yet calibrated in the forward AI model.",
    },
    {
        "code": "RD-005",
        "commercial_name": "Novacron Turquoise GN",
        "manufacturer": "Huntsman",
        "ci_name": "C.I. Reactive Blue 21",
        "dye_type": "Phthalocyanine VS",
        "color_family": "Green",
        "hex": "#0098A6",
        "shades": [
            {"label": "Light (0.3% owf)", "pct_owf": 0.3, "hex": "#8BD7DE"},
            {"label": "Medium (1.5% owf)", "pct_owf": 1.5, "hex": "#0098A6"},
            {"label": "Dark (3.0% owf)", "pct_owf": 3.0, "hex": "#005F69"},
        ],
        "price_usd_kg": 27.3,
        "max_pct_owf": 4.0,
        "recommended_temp_c": 80.0,
        "recommended_ph": 11.5,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; requires 80 °C fixation and spectral calibration.",
    },
    {
        "code": "RD-006",
        "commercial_name": "Remazol Brilliant Violet 5R",
        "manufacturer": "DyStar",
        "ci_name": "C.I. Reactive Violet 5",
        "dye_type": "Vinyl Sulfone (VS)",
        "color_family": "Purple",
        "hex": "#6B2D7B",
        "shades": [
            {"label": "Light (0.2% owf)", "pct_owf": 0.2, "hex": "#C8A2D4"},
            {"label": "Medium (1.0% owf)", "pct_owf": 1.0, "hex": "#6B2D7B"},
            {"label": "Dark (2.5% owf)", "pct_owf": 2.5, "hex": "#3E154A"},
        ],
        "price_usd_kg": 22.0,
        "max_pct_owf": 3.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.0,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; not yet calibrated in the forward AI model.",
    },
    {
        "code": "RD-007",
        "commercial_name": "Jakazol Black B",
        "manufacturer": "Jay Chemical",
        "ci_name": "C.I. Reactive Black 5",
        "dye_type": "Bifunctional VS",
        "color_family": "Charcoal",
        "hex": "#1F232B",
        "shades": [
            {"label": "Light Grey (0.4% owf)", "pct_owf": 0.4, "hex": "#8D939E"},
            {"label": "Charcoal (2.0% owf)", "pct_owf": 2.0, "hex": "#3F4552"},
            {"label": "Jet Black (5.5% owf)", "pct_owf": 5.5, "hex": "#1A1D24"},
        ],
        "price_usd_kg": 9.8,
        "max_pct_owf": 6.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.4,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; not yet calibrated in the forward AI model.",
    },
    {
        "code": "RD-008",
        "commercial_name": "Everzol Navy Blue GG",
        "manufacturer": "Everlight Chemical",
        "ci_name": "C.I. Reactive Blue 203",
        "dye_type": "Bifunctional (MCT/VS)",
        "color_family": "Navy",
        "hex": "#1B2A4A",
        "shades": [
            {"label": "Light (0.3% owf)", "pct_owf": 0.3, "hex": "#7D91B8"},
            {"label": "Medium (1.5% owf)", "pct_owf": 1.5, "hex": "#2A4373"},
            {"label": "Deep Navy (4.0% owf)", "pct_owf": 4.0, "hex": "#15213B"},
        ],
        "price_usd_kg": 14.5,
        "max_pct_owf": 5.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.3,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; not yet calibrated in the forward AI model.",
    },
    {
        "code": "RD-009",
        "commercial_name": "Procion Yellow H-EXL",
        "manufacturer": "DyStar",
        "ci_name": "C.I. Reactive Yellow 138:1",
        "dye_type": "High-Exhaustion (HE)",
        "color_family": "Olive",
        "hex": "#B59E2A",
        "shades": [
            {"label": "Light (0.2% owf)", "pct_owf": 0.2, "hex": "#E3D998"},
            {"label": "Medium (1.0% owf)", "pct_owf": 1.0, "hex": "#B59E2A"},
            {"label": "Dark (2.5% owf)", "pct_owf": 2.5, "hex": "#736214"},
        ],
        "price_usd_kg": 23.1,
        "max_pct_owf": 3.0,
        "recommended_temp_c": 80.0,
        "recommended_ph": 11.0,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; not yet calibrated in the forward AI model.",
    },
    {
        "code": "RD-010",
        "commercial_name": "Novacron Brown FN-R",
        "manufacturer": "Huntsman",
        "ci_name": "C.I. Reactive Brown 46",
        "dye_type": "Fluorotriazine (FN)",
        "color_family": "Brown",
        "hex": "#7A4933",
        "shades": [
            {"label": "Light (0.3% owf)", "pct_owf": 0.3, "hex": "#CCA491"},
            {"label": "Medium (1.4% owf)", "pct_owf": 1.4, "hex": "#7A4933"},
            {"label": "Dark (3.0% owf)", "pct_owf": 3.0, "hex": "#4A2A1B"},
        ],
        "price_usd_kg": 26.0,
        "max_pct_owf": 4.0,
        "recommended_temp_c": 60.0,
        "recommended_ph": 11.2,
        "model_slot": None,
        "model_supported": 0,
        "calibration_source": "Catalog only — requires measured K/S spectra & lab validation before AI use",
        "notes": "Reference catalog dye; not yet calibrated in the forward AI model.",
    },
]

SEED_MODEL_VERSIONS = [
    {
        "model_key": "color_hybrid",
        "version": "v1.0-polyu-hybrid",
        "architecture": "Kubelka-Munk Physics Prior + 5x XGBoost Residual Ensemble",
        "data_source": "PolyU 2025 real single-dye cotton spectra (15 pts, 3 real RYB mixtures mean dE2000=2.2) + synthetic process residual data",
        "metrics": {"polyu_mixture_deltaE": 2.2, "calibrated_dyes": 3, "uncertainty_method": "5-member bootstrap std"},
        "is_active": 1,
    },
    {
        "model_key": "fabric_gsm",
        "version": "v1.0-fabric",
        "architecture": "Ensemble Regressor (GSM: real labels; Thickness: synthetic labels)",
        "data_source": "Real knit fabric GSM dataset; thickness labels are synthetic (clearly flagged)",
        "metrics": {"gsm_label_source": "real", "thickness_label_source": "synthetic"},
        "is_active": 1,
    },
    {
        "model_key": "raman_classifier",
        "version": "v1.0-raman",
        "architecture": "Spectral Classifier (color_group + exposure_week)",
        "data_source": "Measured Raman spectra dataset (400-2050 cm-1)",
        "metrics": {"shifts_count": 1651},
        "is_active": 1,
    },
]


def init() -> None:
    with connect() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS user_state (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            key TEXT NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (user_id, key)
        );

        CREATE TABLE IF NOT EXISTS reactive_dyes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            code TEXT NOT NULL,
            commercial_name TEXT NOT NULL,
            manufacturer TEXT NOT NULL,
            ci_name TEXT NOT NULL DEFAULT '',
            dye_type TEXT NOT NULL DEFAULT 'Bifunctional (MCT/VS)',
            color_family TEXT NOT NULL DEFAULT 'Custom',
            hex TEXT NOT NULL DEFAULT '#4B5563',
            shades_json TEXT NOT NULL DEFAULT '[]',
            price_usd_kg REAL NOT NULL DEFAULT 20.0,
            max_pct_owf REAL NOT NULL DEFAULT 3.0,
            recommended_temp_c REAL NOT NULL DEFAULT 60.0,
            recommended_ph REAL,
            model_slot TEXT,
            model_supported INTEGER NOT NULL DEFAULT 0,
            calibration_source TEXT NOT NULL DEFAULT 'Catalog only — requires spectral calibration',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS dye_spectra (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            dye_id INTEGER NOT NULL REFERENCES reactive_dyes(id) ON DELETE CASCADE,
            wavelengths_json TEXT NOT NULL,
            ks_values_json TEXT NOT NULL,
            measurement_source TEXT NOT NULL DEFAULT 'Lab spectrophotometer (D65/10°)',
            verified_for_model INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(dye_id)
        );

        CREATE TABLE IF NOT EXISTS dyeing_recipes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            code TEXT NOT NULL,
            name TEXT NOT NULL,
            color_family TEXT NOT NULL DEFAULT 'Custom',
            shade_level TEXT NOT NULL DEFAULT 'Medium',
            fabric_type TEXT NOT NULL DEFAULT 'Cotton Single Jersey',
            fabric_gsm REAL NOT NULL DEFAULT 180.0,
            fabric_weight_kg REAL NOT NULL DEFAULT 100.0,
            dye_count INTEGER NOT NULL DEFAULT 3,
            dyes_json TEXT NOT NULL DEFAULT '[]',
            liquor_ratio REAL NOT NULL DEFAULT 10.0,
            water_liters REAL NOT NULL DEFAULT 1000.0,
            salt_gL REAL NOT NULL DEFAULT 55.0,
            salt_kg REAL NOT NULL DEFAULT 55.0,
            alkali_gL REAL NOT NULL DEFAULT 15.0,
            alkali_kg REAL NOT NULL DEFAULT 15.0,
            temperature_c REAL NOT NULL DEFAULT 60.0,
            time_min REAL NOT NULL DEFAULT 60.0,
            ph REAL,
            target_hex TEXT NOT NULL,
            target_lab_json TEXT NOT NULL,
            predicted_hex TEXT NOT NULL,
            predicted_lab_json TEXT NOT NULL,
            predicted_delta_e REAL NOT NULL,
            uncertainty REAL,
            model_version TEXT NOT NULL DEFAULT 'HybridModel',
            data_source TEXT NOT NULL DEFAULT 'PolyU 2025 calibrated K/S + Hybrid AI',
            actual_hex TEXT,
            actual_lab_json TEXT,
            actual_delta_e REAL,
            status TEXT NOT NULL DEFAULT 'Planned',
            lab_notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS lab_measurements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recipe_id INTEGER NOT NULL REFERENCES dyeing_recipes(id) ON DELETE CASCADE,
            measured_hex TEXT NOT NULL,
            measured_lab_json TEXT NOT NULL,
            delta_e_vs_target REAL NOT NULL,
            delta_e_vs_predicted REAL,
            measured_ph REAL,
            instrument TEXT NOT NULL DEFAULT 'Spectrophotometer D65/10°',
            operator_notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS prediction_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            endpoint TEXT NOT NULL,
            input_json TEXT NOT NULL,
            predicted_hex TEXT NOT NULL,
            predicted_lab_json TEXT NOT NULL,
            target_hex TEXT,
            delta_e REAL,
            uncertainty REAL,
            model_version TEXT NOT NULL,
            data_source TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS model_versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            model_key TEXT NOT NULL UNIQUE,
            version TEXT NOT NULL,
            architecture TEXT NOT NULL,
            data_source TEXT NOT NULL,
            metrics_json TEXT NOT NULL DEFAULT '{}',
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        """)

        # Safe schema upgrades for any pre-existing SQLite DB
        _ensure_column(c, "reactive_dyes", "user_id", "INTEGER REFERENCES users(id) ON DELETE CASCADE")
        _ensure_column(c, "reactive_dyes", "model_supported", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(c, "reactive_dyes", "calibration_source", "TEXT NOT NULL DEFAULT 'Catalog only'")
        _ensure_column(c, "dyeing_recipes", "user_id", "INTEGER REFERENCES users(id) ON DELETE CASCADE")
        _ensure_column(c, "dyeing_recipes", "uncertainty", "REAL")
        _ensure_column(c, "dyeing_recipes", "model_version", "TEXT NOT NULL DEFAULT 'HybridModel'")
        _ensure_column(c, "dyeing_recipes", "data_source", "TEXT NOT NULL DEFAULT 'PolyU 2025 calibrated K/S + Hybrid AI'")

        # Ensure indexes for fast isolated queries
        c.executescript("""
        CREATE INDEX IF NOT EXISTS idx_reactive_dyes_user ON reactive_dyes(user_id);
        CREATE INDEX IF NOT EXISTS idx_dyeing_recipes_user ON dyeing_recipes(user_id);
        CREATE INDEX IF NOT EXISTS idx_lab_measurements_user ON lab_measurements(user_id, recipe_id);
        CREATE INDEX IF NOT EXISTS idx_prediction_logs_user ON prediction_logs(user_id, created_at);
        """)

        # Seed shared base reactive dyes (user_id IS NULL) once
        shared_count = c.execute("SELECT COUNT(*) FROM reactive_dyes WHERE user_id IS NULL").fetchone()[0]
        if shared_count == 0:
            for d in SEED_REACTIVE_DYES:
                c.execute(
                    """INSERT INTO reactive_dyes
                       (user_id, code, commercial_name, manufacturer, ci_name, dye_type, color_family, hex,
                        shades_json, price_usd_kg, max_pct_owf, recommended_temp_c, recommended_ph,
                        model_slot, model_supported, calibration_source, notes)
                       VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        d["code"], d["commercial_name"], d["manufacturer"], d["ci_name"],
                        d["dye_type"], d["color_family"], d["hex"], json.dumps(d["shades"]),
                        d["price_usd_kg"], d["max_pct_owf"], d["recommended_temp_c"],
                        d["recommended_ph"], d["model_slot"], d["model_supported"],
                        d["calibration_source"], d["notes"],
                    ),
                )
        else:
            # Ensure model_supported flags on existing seeded dyes are accurate
            c.execute("UPDATE reactive_dyes SET model_supported = 1, calibration_source = 'PolyU 2025 real single-dye cotton reflectance measurements (D65/10°)' WHERE user_id IS NULL AND model_slot IN ('yellow', 'red', 'blue')")
            c.execute("UPDATE reactive_dyes SET model_supported = 0, calibration_source = 'Catalog only — requires measured K/S spectra & lab validation before AI use' WHERE user_id IS NULL AND (model_slot IS NULL OR model_slot NOT IN ('yellow', 'red', 'blue'))")

        # Seed calibrated K/S spectra ONLY for the 3 PolyU-verified primary dyes
        slot_index = {"yellow": 0, "red": 1, "blue": 2}
        wl_list = [int(w) for w in WL]
        for slot, idx in slot_index.items():
            row = c.execute(
                "SELECT id FROM reactive_dyes WHERE user_id IS NULL AND model_slot = ?",
                (slot,),
            ).fetchone()
            if row:
                ks_list = [round(float(v), 5) for v in K_DYES[idx]]
                c.execute(
                    """INSERT OR IGNORE INTO dye_spectra
                       (dye_id, wavelengths_json, ks_values_json, measurement_source, verified_for_model)
                       VALUES (?, ?, ?, ?, 1)""",
                    (row["id"], json.dumps(wl_list), json.dumps(ks_list), "PolyU 2025 calibrated cotton reflectance (D65/10°)"),
                )

        # Seed model_versions registry, with the live metrics when the trained model is present
        live = Path(__file__).resolve().parents[1] / "models" / "v1" / "metrics.json"
        seed_versions = [dict(mv) for mv in SEED_MODEL_VERSIONS]
        if live.exists():
            try:
                m = json.loads(live.read_text(encoding="utf-8"))
                cal = m.get("calibration", {})
                t = m.get("metrics", {}).get("test", {})
                for mv in seed_versions:
                    if mv["model_key"] == "color_hybrid":
                        mv["version"] = m.get("version", mv["version"])
                        mv["data_source"] = m.get("data_source", mv["data_source"])
                        mv["metrics"] = {
                            "test_mean_de00": round(float(t.get("mean_de", 0)), 3),
                            "test_p90_de00": round(float(t.get("p90_de", 0)), 3),
                            "within_1_de": round(float(t.get("within_1_de", 0)), 3),
                            "conformal_nominal": cal.get("nominal"),
                            "conformal_coverage": round(float(t.get("calibration", {}).get("empirical", 0)), 3),
                            "conformal_median_bound": round(float(t.get("calibration", {}).get("median_width", 0)), 3),
                            "polyu_mixture_deltaE": 2.21,
                            "dataset_version": m.get("dataset_version"),
                        }
            except Exception:
                pass
        for mv in seed_versions:
            c.execute(
                """INSERT OR IGNORE INTO model_versions
                   (model_key, version, architecture, data_source, metrics_json, is_active)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (mv["model_key"], mv["version"], mv["architecture"], mv["data_source"], json.dumps(mv["metrics"]), mv["is_active"]),
            )
