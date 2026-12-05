# Heart Disease Risk Factors — BRFSS 2025

This project analyzes heart-disease risk factors and builds an ML model to
identify likely heart disease. This stage acquires the CDC Behavioral Risk
Factor Surveillance System (BRFSS) **2025** public-use data and converts it from
the published SAS transport file to CSV.

## Data source

- Dataset: BRFSS 2025 annual data, LLCP (landline + cell phone combined),
  released August/September 2026.
- Landing page: <https://www.cdc.gov/brfss/annual_data/annual_2025.html>
- Data file: <https://www.cdc.gov/brfss/annual_data/2025/files/LLCP2025XPT.zip>
  (64,642,184 bytes; SHA-256 `d26a8b39…8f98`; full hash in
  `data/raw/manifest.json`)
- 356,158 records × 283 variables, 2,065-character fixed-width layout.
- 2025 coverage: **47 states, DC, Guam, and Puerto Rico** (50 FIPS codes in the
  public file). California and the U.S. Virgin Islands collected no data;
  Mississippi and Nevada did not meet CDC's inclusion thresholds. The CDC
  overview's "49 states" text is inconsistent with the public file's 50 FIPS
  codes; the 47-state count is verified directly from `_STATE`.
- All values in the CSVs are numeric CDC codes (no label decoding). The
  downloaded codebook is the authoritative code reference.

## Outputs

| File | Size | Contents |
|---|---:|---|
| `data/processed/brfss_2025_llcp_full.csv` | 353,647,480 bytes (337 MiB) | All 283 variables, 356,158 rows |
| `data/processed/brfss_2025_heart_subset.csv` | 48,762,461 bytes (46.5 MiB) | 26 analysis-ready columns, 356,158 rows |
| `data/processed/conversion_manifest.json` | — | Row/column counts, source hash, value counts |
| `data/raw/manifest.json` | — | URLs, sizes, SHA-256, retrieval timestamp for every download |

The heart subset contains `_MICHD` (ever had MI or CHD) as the primary target:

| `_MICHD` | Records |
|---|---:|
| 1 = Yes (MI or CHD) | 31,687 (9.00% unweighted; 6.75% weighted) |
| 2 = No | 320,458 |
| missing | 4,013 |

See [`docs/brfss_2025_heart_subset.md`](docs/brfss_2025_heart_subset.md) for
the full data dictionary, CDC coding, sentinel-value handling, and a **leakage
warning** (`CVDINFR4`/`CVDCRHD4` are the inputs used to build `_MICHD`).

## Requirements and setup

- Python 3.10+ with `pip`
- `curl` and `unzip` for the CDC download
- Node.js 20.19+ and `npm` for the interactive simulator (optional for the data
  pipeline and notebook)

From the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

The simulator's backend uses `app/requirements.txt`. Its frontend dependencies
are installed with `npm install` (or automatically by `app/run.sh`).

## Reproduce

```bash
cd path/to/heart_disease_factors_computational_science

# 1. Download + verify archives, extract, write data/raw/manifest.json
bash scripts/download_brfss_2025.sh

# 2. Stream XPT -> full CSV + heart subset CSV (single pass)
python -I scripts/convert_brfss_2025.py \
  --xpt data/raw/llcp2025_xpt/extracted/LLCP2025.XPT \
  --full-out data/processed/brfss_2025_llcp_full.csv \
  --subset-out data/processed/brfss_2025_heart_subset.csv

# 3. Verify row/column counts, headers, value domains, weights
python -I scripts/verify_brfss_2025.py \
  --full data/processed/brfss_2025_llcp_full.csv \
  --subset data/processed/brfss_2025_heart_subset.csv \
  --manifest data/processed/conversion_manifest.json
```

The `-I` flag is optional but recommended for scripts that read downloaded files:
it prevents the interpreter from importing modules from the current or script
directory. Scripts live in `scripts/`; each download lives in its own directory
under `data/raw/`.

## Verification performed

All checks passed on 2026-11-22:

- ZIP CRC checks pass; SHA-256 hashes recorded for all 7 downloads.
- XPT header read: **283 variables**, reconciling the CDC page's "284 variables"
  text (the actual file and variable layout both have 283).
- Full CSV: 356,158 rows, 283 columns, header order matches the XPT.
- Subset CSV: 356,158 rows, 26 columns in documented order.
- `_MICHD` ∈ {1, 2, missing}; `CVDINFR4`/`CVDCRHD4`/`CVDSTRK3` ∈ {1, 2, 7, 9, missing}.
- `_LLCPWT` positive for all 356,158 records.
- `_BMI5` range 1202–9843 (BMI 12.02–98.43, two implied decimals).

## Notes for analysis

- **Weights:** `_LLCPWT` is the final raking weight. Use it for representative
  prevalence estimates and `_STSTR` for stratified design-based variance. In the
  2025 public file `_PSU` equals `SEQNO` (one respondent per PSU), so naive PSU
  clustering is not appropriate; the modeling notebook uses stratified Taylor
  linearization instead.
- **Sentinel codes:** 7/9 (don't know/refused), 77/99 (don't know/refused for
  two-digit items), 88 = "none" for `PHYSHLTH`/`MENTHLTH`, `_AGEG5YR` = 14 for
  missing age. Recode these before modeling; see the data dictionary.
- **Inverted coding:** `_RFHYPE6` and `_RFCHOL3` use 1 = No, 2 = Yes, unlike
  `CVDINFR4`/`DIABETE4` (1 = Yes).
- **Derived variables:** `_BMI5` is BMI × 100; `_RFHYPE6`, `_RFCHOL3`,
  `_SMOKER3`, and `_TOTINDA` are calculated from raw items that are also present
  in the full file. Choose one representation per model.
- **Split questionnaires:** the 2025 field period used up to three questionnaire
  versions for optional modules and state-added questions. Core items, including
  the CVD questions in Core Section 7, are unaffected.

## Modeling notebook

`heart_disease_brfss_2025.ipynb` (Jupyter or Google Colab) documents and runs
the empirical model and ML benchmark end to end. Every code cell is preceded by
a markdown cell with its purpose, inputs/outputs, method, formulas, and caveats.
Formulas use standard Markdown math (`$...$` inline, `$$...$$` display), which
renders in Jupyter and Colab; literal currency amounts are wrapped in backticks
so they are not parsed as math.

- **Empirical model:** nested survey-weighted logistic regressions on 222,679
  complete cases, with stratified Taylor-linearization standard errors by
  `_STSTR`. Model 1 is demographics/SES; Model 2 adds behavioral factors; Model 3
  adds clinical diagnoses. Key results: women OR ≈ 0.53; obesity (Model 2) OR
  ≈ 1.41; current smoking (Model 2) OR ≈ 1.76; diabetes OR ≈ 1.55;
  hypertension OR ≈ 1.87; high cholesterol OR ≈ 1.72. The attenuation of
  obesity/inactivity in Model 3 is interpreted as over-adjustment for clinical
  mediators.
- **ML benchmark:** 80/20 stratified split on 352,145 target-known records;
  logistic regression and histogram gradient boosting with imputation,
  missingness indicators, and one-hot encoding. Five-fold CV AUC **0.835**
  (logistic) and **0.837** (boosting); test AUC **0.833** and **0.837**; PR-AUC
  **0.331** and **0.335**; Brier **0.070** and **0.069**; test calibration slopes
  **0.991** and **0.998**. State-grouped CV for boosting is **0.837 ± 0.006**,
  essentially unchanged from the random split.
- **Artifacts:** the notebook exports the OR table, AME table, Table 1,
  diagnostics, sensitivity results, ML metrics, and permutation importance to
  `brfss_2025_*.csv` and `.json` in its working directory (the current directory
  in Jupyter; `/content` in Colab).
- **Portable copy:** `heart_disease_brfss_2025.ipynb` is a self-contained copy
  exported with `scripts/export_colab_notebook.py`. Open it in Jupyter or upload
  it to Colab; in Colab, use **File → Save a copy in Drive** if you want it
  persisted.

## Interactive simulator

`app/` contains **Heart Risk Explorer**, a local web app for simulating the
model with plain-language inputs:

```bash
bash app/run.sh
# open http://127.0.0.1:5000
```

- React + Vite + TypeScript frontend, custom responsive design with Framer
  Motion animations.
- Flask API with scikit-learn pipelines; SQLite stores every simulation in
  `app/data/simulations.db`.
- **Load a test-set person** pulls a random complete record from the 44,519-person
  held-out split. The survey answer stays hidden until **Reveal answer**.
- Two models: interpretable logistic and gradient boosting, with per-input
  counterfactual drivers vs a low-risk reference.
- History and model-card views; full details in
  [`app/README.md`](app/README.md).

## Deploying to Render

The repository includes a multi-stage [`Dockerfile`](Dockerfile), a
[`render.yaml`](render.yaml) Blueprint, and `scripts/deploy_render.sh`:

```bash
bash scripts/deploy_render.sh --push
```

Render builds the React frontend and serves it from Flask via gunicorn; the
committed model artifacts mean no BRFSS data is needed at deploy time. See
[`docs/render-deploy.md`](docs/render-deploy.md) for the one-time Blueprint
setup and deploy-hook configuration. Free instances sleep when idle and have
ephemeral storage, so simulation history resets on redeploy.

## Screenshots

| Simulator | Result and drivers |
|---|---|
| ![Heart Risk Explorer simulator](docs/images/ui-home.png) | ![Prediction result and counterfactual drivers](docs/images/ui-result.png) |
| **History** | **Model card** |
| ![Simulation history stored in SQLite](docs/images/ui-history.png) | ![Model card with held-out metrics](docs/images/ui-model-card.png) |

## Project layout

```
├── data/
│   ├── raw/
│   │   ├── llcp2025_xpt/        # zip + extracted/LLCP2025.XPT
│   │   ├── codebook25/          # zip + extracted HTML codebook
│   │   ├── docs/                # questionnaire, overview, calculated vars, DQR, layout
│   │   └── manifest.json
│   └── processed/
│       ├── brfss_2025_llcp_full.csv
│       ├── brfss_2025_heart_subset.csv
│       └── conversion_manifest.json
├── docs/
│   ├── brfss_2025_heart_subset.md
│   └── render-deploy.md             # Render setup + deploy instructions
├── scripts/
│   ├── download_brfss_2025.sh
│   ├── convert_brfss_2025.py
│   ├── verify_brfss_2025.py
│   ├── export_colab_notebook.py
│   └── deploy_render.sh             # build + deploy helper
├── app/                             # Heart Risk Explorer (React + Flask)
│   ├── backend/                     # API, schema, prediction utilities
│   ├── frontend/                    # Vite/React UI + Playwright smoke test
│   ├── model/                       # joblib models, test set, metadata
│   ├── data/simulations.db          # SQLite history (created at runtime)
│   ├── scripts/train_ui_model.py
│   ├── run.sh
│   └── README.md
├── heart_disease_brfss_2025.ipynb   # exported notebook
├── requirements.txt                 # data pipeline + notebook + app backend
├── Dockerfile                       # production image (frontend + gunicorn)
├── render.yaml                      # Render Blueprint
└── README.md
```

## Implementation notes

- The CDC archive stores the data file as `LLCP2025.XPT ` with a trailing space;
  the downloader trims trailing whitespace from extracted names.
- The file named `2025-calculated-variables-version4-508.pdf` on the CDC site is
  internally labeled "Version #5 – Revised: June 26, 2026"; the filename is
  stale, the content is current.
- The converter uses `pandas.read_sas(format="xport", encoding="latin1",
  chunksize=50000)`, writing both CSVs in one streaming pass through
  `.csv.tmp` files that are renamed only after the row-count check passes.
