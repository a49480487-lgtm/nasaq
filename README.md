# Nasaq: Textile Color Intelligence

A local web app for a dyehouse. Give it a target shade and it returns dye formulations with their cost and
how far each one is from the target, predicts the weight and thickness of a knitted fabric from the machine
and stitch settings, and classifies Raman spectra of dyed cotton.

Built for a real question in a dyehouse: which recipe do I run, what will it cost, and how wrong could it be.

```
frontend/ (Next.js)  --/api/*-->  api/ (FastAPI + SQLite)  -->  src/textile_color/ (the models)
```

## What it does

- **Color recommendation.** Pick a shade (palette, preset shades, or your own) and get three formulations:
  most accurate, balanced, cheapest, with a Pareto view across cost and color error. Every prediction carries
  its color difference (CIEDE2000) and a pass/fail against the tolerance in force.
- **Dyes and prices.** A dye inventory with prices, kept per account, feeding the cost model.
- **History.** Every recommendation you save, with its inputs, its recipe and its outcome.
- **Fabric properties.** GSM and thickness from stitch length, yarn count, machine diameter and fabric type.
- **Raman analysis.** A spectrum in, dye color family and weeks of exposure out.
- **Model information.** The metrics, the calibration coverage and the known limits of the color model, on a
  page inside the app rather than buried in a notebook.
- **Dashboard.** Cards from your own history plus clearly marked sample charts.

## What is real and what is simulated

This is the part most portfolio projects leave out, so it is on the first page here and inside the app: every
number has a `Real` or `Synthetic` badge next to it.

| Part | Status |
| --- | --- |
| Yellow / Red / Blue dye spectra (Levafix CA on cotton) | **Calibrated on real measurements** (PolyU): 15 single dyes, tested on 3 real mixtures, mean dE00 about 2.2 |
| Salt, alkali, temperature and time effects on color | **Simulated** by a documented simulator |
| Fabric GSM | **Real data** (24,590 records, cotton single jersey) |
| Fabric thickness | **Simulated** from a density relation; there is no thickness measurement in the data |
| Raman classification | **Real data** (1,200 spectra): dye color about 80% accuracy, exposure week about 65% |
| Fabric types | Cotton single jersey only |

The interface says the same thing on every page, and the thickness result is marked experimental.

**Live demo:** https://nasaq.prod.page — opens with a demo account, no setup and no sign-up.

## Quick start

Windows: unzip, open the folder, run `start.bat`. macOS / Linux: `bash start.sh`. The script creates the
Python environment, installs the packages, trains the models on first run, installs the interface packages,
builds it, and opens the app.

Manual, if you prefer two terminals:

```bash
python -m venv venv && source venv/bin/activate     # Windows: venv\Scripts\activate
pip install -e ".[dev,api]"
python scripts/train_all.py                          # about a minute, writes models/
pytest -q                                            # the test suite
uvicorn api.main:app --reload --port 8000            # terminal 1
cd frontend && cp .env.local.example .env.local && npm install && npm run dev   # terminal 2
```

Open http://localhost:3000, create an account, and the pages are there. A demo account is seeded:
`demo@nasaq.app` / `nasaq-demo-2026`.

## Tests

`pytest -q` covers the color science (Lab, CIEDE2000, Kubelka-Munk), the optimizer and its constraints, the
fabric and Raman models, the cost model, and the API end to end: auth, per-user isolation, validation and the
JWT handling. 45 tests.

## Structure

| Path | Contents |
| --- | --- |
| `src/textile_color/core` | Color (Lab, dE2000) and Kubelka-Munk over calibrated spectra |
| `src/textile_color/models` | The hybrid color model (physics plus XGBoost) |
| `src/textile_color/optimization` | Search, cost, Pareto |
| `src/textile_color/fabric` | GSM and thickness models with physical direction constraints |
| `src/textile_color/raman` | Raman classifiers |
| `api/` | FastAPI: auth, user state, every endpoint |
| `frontend/` | The Next.js interface, Arabic RTL with an English switch |
| `scripts/` | Training, data preparation, PolyU calibration |
| `data/` | Fabric, Raman and PolyU data; the synthetic color dataset |
| `models/` | Trained models shipped with the app |
| `docs/` | API shape, evaluation numbers, data budget |

## Security

Passwords are hashed with scrypt and the JWT lives in an httpOnly cookie, so JavaScript never sees it. Each
account's dyes and history are isolated. The dev build keeps the signing key in memory; for any real
deployment set `JWT_SECRET` yourself.

## Known limits

- Three dyes only: 3 of 8 customer shades are reachable (navy and burgundy are outside the gamut).
- Uncertainty in the color model is not calibrated (coverage at +-2 sigma is about 58%).
- Thickness is a simulation, not a measurement.
- One fabric family: cotton single jersey.

## Data and credits

- Dye spectra calibration: PolyU spectral dataset of reactive dyes on cotton, cited in `docs/`.
- Fabric GSM records: cotton single jersey dataset used for the GSM model.
- The color dataset (`data/train.csv`, `val.csv`, `test.csv`, `test_ood.csv`) is synthetic, generated by the
  documented simulator in `scripts/make_dataset.py`, seed 42, 4,000 samples.

The Arabic version of this document is in [README.ar.md](README.ar.md).
