"""Model loading, validation, prediction, and counterfactual explanations."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from schema import FIELDS, FIELDS_BY_KEY, REFERENCE

APP = Path(__file__).resolve().parents[1]
MODEL_DIR = APP / "model"
MODEL_PATH = MODEL_DIR / "heart_models.joblib"
TEST_PATH = MODEL_DIR / "test_set.csv"
META_PATH = MODEL_DIR / "metadata.json"

AGE_OPTIONS = FIELDS_BY_KEY["age_group"]["options"]
AGE_NUM = {v: i + 1 for i, v in enumerate(AGE_OPTIONS)}
EDUC_NUM = {v: i + 1 for i, v in enumerate(FIELDS_BY_KEY["education"]["options"])}
INCOME_NUM = {v: i + 1 for i, v in enumerate(FIELDS_BY_KEY["income"]["options"])}
GENHLTH_NUM = {o["value"]: i + 1
               for i, o in enumerate(FIELDS_BY_KEY["genhlth"]["options"])}

if not MODEL_PATH.exists():
    raise RuntimeError(
        f"Model not found at {MODEL_PATH}. Run "
        "`/home/mayo/anaconda3/bin/python -I app/scripts/train_ui_model.py` first."
    )

BUNDLE = joblib.load(MODEL_PATH)
MODELS = {"logistic": BUNDLE["logistic"], "hgb": BUNDLE["hgb"]}
MODEL_LABELS = {"logistic": "Interpretable logistic", "hgb": "Gradient boosting"}
NUMERIC = BUNDLE["numeric"]
CATEGORICAL = BUNDLE["categorical"]
UI_FIELDS = BUNDLE["ui_fields"]
METADATA = BUNDLE["metadata"]
TEST_PROBS = {
    "logistic": np.asarray(BUNDLE["test_probs_logistic"], dtype=float),
    "hgb": np.asarray(BUNDLE["test_probs_hgb"], dtype=float),
}
TEST_DF = pd.read_csv(TEST_PATH)
META = json.loads(META_PATH.read_text())


def normalize_form(payload: dict) -> dict:
    """Validate a UI payload and return a clean, typed form dictionary."""
    clean: dict = {}
    for field in FIELDS:
        key = field["key"]
        raw = payload.get(key, field["default"])
        if field["type"] in ("select", "segmented"):
            allowed = [o["value"] if isinstance(o, dict) else o for o in field["options"]]
            if raw not in allowed:
                # Accept numeric strings from form controls.
                for candidate in allowed:
                    if str(candidate) == str(raw):
                        raw = candidate
                        break
                else:
                    raise ValueError(f"Invalid value for {field['label']}: {raw!r}")
            clean[key] = raw
        else:
            try:
                value = float(raw)
            except (TypeError, ValueError):
                raise ValueError(f"{field['label']} must be a number")
            if value < field["min"] or value > field["max"]:
                raise ValueError(
                    f"{field['label']} must be between {field['min']} and {field['max']}"
                )
            clean[key] = int(round(value)) if field["step"] == 1 else round(value, 1)
    return clean


def to_features(form: dict) -> pd.DataFrame:
    bmi = float(form["bmi"])
    bmi_cat = "<25" if bmi < 25 else ("25-<30" if bmi < 30 else ">=30")
    phys = int(round(form["phys_days"]))
    ment = int(round(form["ment_days"]))
    row = {
        "female": float(form["female"]),
        "age_num": AGE_NUM[form["age_group"]],
        "bmi": bmi,
        "educ_num": EDUC_NUM[form["education"]],
        "income_num": INCOME_NUM[form["income"]],
        "genhlth_num": GENHLTH_NUM[form["genhlth"]],
        "phys_days": float(phys),
        "ment_days": float(ment),
        "any_phys_bad": 1.0 if phys > 0 else 0.0,
        "any_ment_bad": 1.0 if ment > 0 else 0.0,
        "inactive": float(form["inactive"]),
        "hypertension": float(form["hypertension"]),
        "high_chol": float(form["high_chol"]),
        "race": form["race"],
        "marital": form["marital"],
        "bmi_cat": bmi_cat,
        "diabetes": form["diabetes"],
        "smoking": form["smoking"],
    }
    return pd.DataFrame([row], columns=NUMERIC + CATEGORICAL)


def predict(model_key: str, form: dict) -> float:
    features = to_features(form)
    return float(MODELS[model_key].predict_proba(features)[0, 1])


def display_value(key: str, value) -> str:
    field = FIELDS_BY_KEY[key]
    if field["type"] == "segmented":
        for option in field["options"]:
            if option["value"] == value:
                return option["label"]
    if field["type"] == "select":
        return str(value)
    if key == "bmi":
        return f"{float(value):.1f} kg/m²"
    if key in ("phys_days", "ment_days"):
        n = int(round(float(value)))
        return "No bad days" if n == 0 else f"{n} bad day{'s' if n != 1 else ''}"
    return str(value)


def impacts(model_key: str, form: dict, probability: float) -> list[dict]:
    """One-at-a-time counterfactual comparison with a low-risk reference."""
    rows = []
    for field in FIELDS:
        key = field["key"]
        if form[key] == REFERENCE[key]:
            continue
        reference_form = dict(form)
        reference_form[key] = REFERENCE[key]
        p_ref = predict(model_key, reference_form)
        delta = (probability - p_ref) * 100
        if abs(delta) < 0.05:
            continue
        rows.append({
            "field": key,
            "label": field["label"],
            "value_label": display_value(key, form[key]),
            "reference_label": display_value(key, REFERENCE[key]),
            "impact_pp": round(delta, 1),
            "direction": "up" if delta > 0 else "down",
        })
    rows.sort(key=lambda r: abs(r["impact_pp"]), reverse=True)
    return rows[:5]


def percentile(probability: float, model_key: str) -> float:
    probs = TEST_PROBS[model_key]
    return float(np.mean(probs < probability) * 100)


def risk_band(probability: float) -> dict:
    pct = probability * 100
    if pct < 5:
        return {"key": "low", "label": "Lower likelihood"}
    if pct < 15:
        return {"key": "moderate", "label": "Moderate likelihood"}
    return {"key": "high", "label": "Higher likelihood"}


def sample_test_row() -> dict:
    row = TEST_DF.sample(n=1).iloc[0]
    fields = {}
    for key in UI_FIELDS:
        value = row[key]
        if key in ("female", "inactive", "hypertension", "high_chol"):
            value = int(value)
        elif key == "bmi":
            value = round(float(value), 1)
        elif key in ("phys_days", "ment_days"):
            value = int(round(float(value)))
        fields[key] = value
    return {"test_id": str(row["test_id"]), "fields": fields}


def lookup_actual(test_id: str) -> int | None:
    hit = TEST_DF.loc[TEST_DF["test_id"] == test_id, "actual"]
    return int(hit.iloc[0]) if len(hit) else None


def test_ids() -> set[str]:
    return set(TEST_DF["test_id"].astype(str))
