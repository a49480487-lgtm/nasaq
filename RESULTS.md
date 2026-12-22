# Nasaq v2: what changed, what it measures now

This document accompanies the code in this folder. Every number in it is produced by a script in `scripts/` and stored as JSON under `models/v1/` or `docs/`. Nothing here is typed by hand.

Date: 2026-12-21. Dataset version `v2-2026-12`. Model `Hybrid Forward Shade Predictor v2.0-calibrated`.

---

## 1. Before and after

| | Before (as shipped) | After (this build) |
|---|---|---|
| README headline error | mean dE00 ~10.5 (README) vs **0.41 measured** on the shipped code and old dataset | mean dE00 **0.59** on held-out test, n=567, and it reproduces |
| Provenance | numbers in README, no script, no hashes | `scripts/train_hybrid.py` writes `metrics.json`, `calibration.json`, `claims.json` (11 claims, each with the script and data hash that backs it), `manifest.json` |
| Uncertainty | single Gaussian +-2 sigma band, **49.7% actual coverage** | split-conformal, **92.2% coverage at the 90% level**, median interval width 1.30 dE00 |
| Per-shade coverage | none reported | table per shade family, all 88-97% at the 90% level |
| Process optimiser | monotone simulator, so the optimiser drove salt, alkali, temperature and time to their **upper bounds** | simulator has interior optima (measured fixation curves), optimiser works inside physical ranges and says when a target is unreachable |
| Optimiser objective | point prediction + a cost tiebreak | chance-constrained: maximise P(dE00 <= tolerance), report the 90% worst case, then minimise cost |
| Cost | single flat cost term | six-component cost model (dye, salt, alkali, water, energy, machine), `configs/costs.yaml`, per-candidate breakdown |
| Colour inconstancy | D65 only | D65, F11 (triphosphor FL), A (incandescent), reported separately |
| Evaluation | one random split | four regimes (random, recipe-grouped, out-of-distribution, leave-dye-out), three baselines (physics-only, SVR, XGBoost), coverage and p90 alongside the mean |
| Data budget | none | how many calibration points are needed for 80/90/95/99% coverage, on real and simulated data |
| Demo content | empty app | seeded demo account, 8 recipes, 2 lab dips, prediction history |
| Tests | 34 passing, 6 failing | **40 passing** |

Measured on this machine, dataset v2. Regenerate with the commands in section 6.

---

## 2. Model accuracy (held-out test)

| Split | n | mean dE00 | median | p90 | % <= 1.0 | R^2 |
|---|---|---|---|---|---|---|
| Test (random) | 567 | **0.59** | 0.47 | 1.09 | 88.0% | 0.999 |
| Out-of-distribution (green region held out) | 223 | 0.69 | - | 1.24 | - | 0.985 |
| Physics-only baseline, test | 567 | 5.72 | - | - | - | - |

The physics-only baseline is the Kubelka-Munk forward model with no learned correction. The gap between 5.72 and 0.59 is the value the ML residual adds; it is also the number that would collapse first if the synthetic process model were wrong, which is why section 5 matters.

### Under different evaluation regimes

| Regime | Hybrid mean dE00 | Physics | SVR | XGBoost | Conformal 90% coverage |
|---|---|---|---|---|---|
| Random split | 0.637 | 5.72 | 6.7 | 5.1 | - |
| Recipe-grouped (no recipe leaks across folds) | **0.889** | - | - | - | 82.2% |
| Out-of-distribution (green) | 0.679 | 7.01 | - | - | 88.8% |
| Leave-dye-out | 2.132 | 3.030 | **37.83** | **35.6** | 62.5% |

Two findings worth carrying into the write-up:

1. Recipe-grouped CV costs about 40% more error than a random split (0.889 vs 0.637). Random-split numbers in colour-matching papers are optimistic; this is the honest figure.
2. Leave-dye-out destroys the pure-ML baselines (SVR 37.8, XGBoost 35.6 dE00) while the hybrid degrades gracefully (2.13). The physics prior is what makes the model usable on a dye it has not seen. That is the argument for keeping the hybrid architecture, and it is now measured rather than asserted.

---

## 3. Uncertainty that is actually calibrated

Split conformal, calibrated on the validation split, nonconformity score = absolute dE00 residual.

- Nominal 90%: **empirical coverage 92.2%** on test, median bound 1.30 dE00.
- The old +-2 sigma band covered 49.7% where it claimed ~95%. That is the single most misleading number in the shipped build, and it is gone.

Per shade family at the 90% level (families with >= 60 points are reported separately; smaller ones pool):

| Shade family | n | Coverage |
|---|---|---|
| Blue / Navy | 76 | 95% |
| Green / Olive | 78 | 97% |
| Greys | 74 | 93% |
| Orange / Brown | 81 | 90% |
| Pastels | 69 | 90% |
| Purple / Violet | 62 | 89% |
| Red / Burgundy | 78 | 95% |
| Yellow / Gold | 66 | 88% |

Minimum calibration points needed (bootstrap, `docs/data_budget.json`):

| Target coverage | Real PolyU points | Simulated points |
|---|---|---|
| 80% | 4 | 4 |
| 90% | 9 | 10 |
| 95% | 19 | 15 |
| 99% | 99 | 99 |

---

## 4. Chance-constrained inverse design

The optimiser now solves: maximise P(dE00 <= tolerance) over the process window, subject to physical bounds, then minimise cost among the recipes that clear the target.

- Process window (`configs/process_ranges.yaml`): salt 20-80 g/L, alkali 5-20 g/L, temperature 50-80 C, time 30-90 min, liquor 1:6-1:20. The simulator was rebuilt so each of these has an interior optimum where the measured data says it does (alkali peak 10-12.5 g/L, temperature peak 60-62 C, salt monotone-saturating, time nearly flat above 60 min). The old model was monotone in all four and therefore pushed every factor to its maximum, which is not what a dyehouse does.
- Output per candidate: recipe, predicted dE00, P(pass), 90% worst case, cost per kg with a six-line breakdown.
- Unreachable targets are reported as unreachable, with the closest achievable point and the shortfall. With three primaries (yellow/red/blue) a good part of a real shade card, navy, burgundy, deep green, is genuinely outside the gamut at tolerance 1.0, and the app says so instead of inventing a recipe.

Cost model: dye 18.4 / 21.6 / 24.9 USD per kg, salt 0.14, alkali 0.36, water 0.0015 per L, energy 0.12 per kWh, machine 0.02 per kg. All in `configs/costs.yaml`, all editable.

---

## 5. What cannot be claimed honestly with the data available

This is the part that matters for a thesis defence, so it is stated plainly rather than buried.

1. **There is no real process data.** The only real measurements in this project are 18 PolyU reflectance points: 15 single-dye and 3 equal-part mixtures, all at 70 C, 5 g/L Na2CO3, liquor 1:10, with salt co-varying with concentration. That is enough to calibrate dye spectra. It is not enough to validate any statement about how salt, alkali, temperature or time affect shade. Every process claim in this build rests on a simulator whose *shape* is taken from published fixation curves, not on measurements made here. The dataset is labelled `simulated process` everywhere for that reason.
2. **Transfer from simulated to real is measured and poor.** Calibrating on the 18 real points and testing on them gives mean dE00 **5.06** (median 3.97, max 10.89). A real lab would need its own calibration set of roughly 10-20 dips per dyehouse before the intervals mean anything (section 3 table). This is a data-budget finding, not a bug.
3. **Multi-illuminant results use a spectral proxy.** The model predicts tristimulus, not a full spectrum, so F11 and A are computed through a reconstructed spectrum. The relative ordering (D65 0.54, F11 0.53, A 0.53 mean dE00) is trustworthy as a comparison; the absolute metamerism for a specific match is not. A spectro-photometric head would fix this.
4. **The 0.59 mean dE00 is not a colour-matching accuracy claim.** It is the accuracy of the hybrid on a synthetic dataset with realistic noise. The number that speaks to reality is the 5.06 in point 2.
5. **Raman and fabric models are unchanged** apart from being retrained so the integration tests run: GSM unseen-combination MAE 1.80 (base 2.40), exposure-week Raman classifier 65.0% accuracy vs 12% chance. Both are outside the dye-matching claim and are reported here only so nobody thinks they were quietly dropped.

---

## 6. Reproduce everything

```bash
cd textile-color-intelligence
pip install -e ".[dev,api]"

python scripts/make_dataset.py          # data/dataset_meta.json (version, seed, hashes)
python scripts/train_hybrid.py          # models/v1/{metrics,calibration,claims,manifest}.json
python scripts/evaluate_protocol.py     # docs/evaluation.json  (4 regimes x 4 models)
python scripts/data_budget.py           # docs/data_budget.json (coverage vs n, real + simulated)
python scripts/train_fabric.py          # models/fabric_v1
python scripts/train_raman.py           # models/raman_v1
python scripts/seed_demo.py             # demo account + 8 recipes + 2 lab dips

python -m pytest -q                     # 40 passed
python -m uvicorn api.main:app --port 8000
cd frontend && npm install && npm run dev
```

`scripts/train_hybrid.py` prints a per-claim check and writes `claims.json` with a SHA-256 for each input file it used, so a reviewer can confirm the numbers came from the data in the zip and not from an earlier run.

---

## 7. What a dyer or examiner sees

Changes made for the person using the app, not for the person installing it:

- **Recommend screen**: each recipe card shows four things in plain words: predicted dE00, **chance of passing** the tolerance, the **90% worst case**, and **cost per kg**. Previously a single error number and a colour swatch.
- **Unreachable targets** say "closest achievable" with the shortfall in dE00, instead of a recipe that will not match.
- **Model screen**: coverage table (does 90% mean 90%?), per-shade-family coverage, the data-budget table ("how many dips do I need before I trust this?"), and a provenance section listing each claim with the script behind it.
- **Seeded demo**: a new visitor lands on a working account with 8 saved recipes, 2 lab dips and prediction history, so no screen is empty and nothing needs the README.
- **Demo sign-in**: `GET /api/auth/demo` (enabled with `DEMO_AUTOLOGIN=1`) drops a visitor straight into the app.

---

## 8. The screens, as rendered

The app was built and run for this delivery: Next.js production build, FastAPI backend, the seeded demo account signed in through `/api/auth/demo`, screenshots taken with headless Chrome at 1440 px and 390 px wide.

- **Model screen** (`/model`): four KPI cards (mean dE00 0.59, 88% within 1.0, 92% measured coverage at the 90% level, 90% worst case 1.30), prediction-error histogram, accuracy by shade family, the model card, the calibration table (88.2 / 90.3 / 95.2 measured against 80 / 90 / 95 nominal), coverage by shade family, the data-budget panel ("What real dyeings would buy"), and the claims-and-sources table.
- **Recommend screen** (`/recommend`): runs on open. Each recipe card shows predicted dE00, chance of passing, the 90% worst case and cost per kg, plus a plain verdict ("May pass, confirm with a lab dip" / "Outside tolerance"). The forward-prediction panel above it shows the manual recipe against the target swatch with its own interval.
- **Landing** after demo sign-in: the model screen with real numbers, no empty state.

Two faults the screenshots exposed, both fixed here: the "accuracy by shade family" card was empty because `/api/model/info` never published per-family means, and the demo sign-in redirected to `localhost` while the reviewer might be on `127.0.0.1`, which dropped the cookie and bounced to the login screen.

Mobile (390 px): the pill navigation collapses to a menu button, the recommendation stack becomes one column, and the target-shade panel, the swatches and the recipe cards stay readable.

Not verified: Safari and Firefox, and the saved-colour and history flows beyond what the seeded account shows.
