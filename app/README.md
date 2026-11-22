# Heart Risk Explorer

A local web app for exploring the BRFSS 2025 heart-disease model with plain-language
inputs, a real held-out test set, and a SQLite run history.

## Requirements

- Python 3.10+
- Node.js 20.19+ and `npm`
- A Chromium-based browser for the optional Playwright smoke test

Install the Python dependencies from the project root, then the frontend
packages:

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cd app/frontend && npm install
```

## Run

```bash
bash app/run.sh
# open http://127.0.0.1:5000
```

`run.sh` trains the model if needed, installs frontend dependencies if needed,
builds the React app, and starts the Flask server. Set `PYTHON=/path/to/python`
if you prefer a specific interpreter.

The repository includes trained model artifacts. To retrain them, first run the
data pipeline described in the root README, then:

```bash
python app/scripts/train_ui_model.py
```

For frontend development:

```bash
cd app/frontend
npm run dev          # http://127.0.0.1:5173, proxies /api to :5000
npm run typecheck
npm run smoke        # Playwright end-to-end check
npm run screenshots  # Regenerate docs/images/ui-*.png for the README
```

The smoke test uses an installed Chrome/Chromium by default. If you do not have
one, run `npx playwright install chromium` and set
`PLAYWRIGHT_CHANNEL=chromium` before `npm run smoke`. Screenshots are written to
the system temporary directory.

## What it does

- **Simulator** — 15 easy inputs (age, sex, BMI, smoking, activity, diabetes,
  blood pressure, cholesterol, general health, bad days, income, education,
  race/ethnicity, marital status). Two models are available:
  - **Interpretable logistic** — exact one-at-a-time counterfactual drivers.
  - **Gradient boosting** — higher-AUC benchmark model.
- **Load a test-set person** — pulls a random complete record from the frozen
  held-out split (44,519 people). The person's survey answer stays hidden until
  you press **Reveal answer**.
- **History** — every simulation is stored in SQLite with inputs, model,
  probability, band, percentile, and (once revealed) the test-set answer.
- **Model card** — data provenance, held-out metrics, and limitations.

## Architecture

```
app/
├── backend/
│   ├── app.py             Flask API + static frontend serving + SQLite
│   ├── schema.py          UI labels, options, defaults, reference profile
│   └── model_utils.py     validation, prediction, counterfactual drivers
├── frontend/              React + Vite + TypeScript + Framer Motion
│   ├── src/components/    Simulator, FieldControl, RiskGauge, History, About
│   ├── src/styles.css     custom design system, responsive + reduced motion
│   └── scripts/ui-smoke.mjs  Playwright end-to-end UI check
├── model/
│   ├── heart_models.joblib
│   ├── test_set.csv
│   └── metadata.json
├── scripts/train_ui_model.py
├── data/simulations.db    created at runtime
└── run.sh
```

## API

| Endpoint | Purpose |
|---|---|
| `GET /api/schema` | Field labels/options/defaults and model labels |
| `GET /api/meta` | Dataset counts, held-out metrics, model card data |
| `GET /api/sample` | Random complete held-out record (answer hidden) |
| `POST /api/predict` | `{fields, model, test_id}` → probability, band, percentile, drivers |
| `GET /api/reveal/<test_id>` | Reveal the survey answer; marks saved rows revealed |
| `GET /api/history` | Recent simulations from SQLite |

## Model

Trained from `data/processed/brfss_2025_heart_subset.csv` with the same feature
engineering and stratified 80/20 split as the notebook:

- Target: `_MICHD` (ever told had MI or coronary heart disease).
- Logistic test AUC **0.833**, PR-AUC **0.331**, Brier **0.070**.
- Gradient boosting test AUC **0.837**, PR-AUC **0.335**, Brier **0.069**.
- Calibration slopes **0.991** / **0.998**.

Counterfactual drivers are computed by changing one field at a time to a
low-risk reference and re-running the selected model. They are directional,
one-at-a-time comparisons — not additive effects.

## Limitations

The target is a prevalent self-reported diagnosis, not incident disease. The
data are cross-sectional, complete-case samples are selective, and the model is
not externally validated. This is a research and teaching tool, not a medical
device or a substitute for clinical judgment.
