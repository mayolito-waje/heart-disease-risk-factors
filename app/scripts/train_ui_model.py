#!/usr/bin/env python3
"""Train the models used by the Heart Risk Explorer UI.

The script mirrors the feature engineering and split used in
heart_disease_brfss_2025.ipynb, then saves:
  app/model/heart_models.joblib        logistic + gradient-boosting pipelines
  app/model/test_set.csv               held-out complete records for UI sampling
  app/model/metadata.json              metrics, counts, provenance

Run:
  /home/mayo/anaconda3/bin/python -I app/scripts/train_ui_model.py
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parents[2]
APP = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/processed/brfss_2025_heart_subset.csv"
MODEL_DIR = APP / "model"
SEED = 42

AGE_LABELS = ["18-24", "25-29", "30-34", "35-39", "40-44", "45-49",
              "50-54", "55-59", "60-64", "65-69", "70-74", "75-79", "80+"]
AGE_NUM = {a: i + 1 for i, a in enumerate(AGE_LABELS)}
EDUC_LABELS = ["Never/K", "Grades 1-8", "Grades 9-11", "HS/GED",
               "Some college", "College 4+"]
EDUC_NUM = {a: i + 1 for i, a in enumerate(EDUC_LABELS)}
INCOME_LABELS = ["<$25k", "$25-50k", "$50-75k", "$75-100k",
                 "$100-150k", "$150k+"]
INCOME_NUM = {a: i + 1 for i, a in enumerate(INCOME_LABELS)}
GENHLTH_LABELS = ["Excellent", "Very good", "Good", "Fair", "Poor"]
GENHLTH_NUM = {a: i + 1 for i, a in enumerate(GENHLTH_LABELS)}

UI_FIELDS = ["age_group", "female", "bmi", "smoking", "diabetes",
             "hypertension", "high_chol", "inactive", "genhlth",
             "phys_days", "ment_days", "income", "education", "race", "marital"]
NUMERIC = ["female", "age_num", "bmi", "educ_num", "income_num",
           "genhlth_num", "phys_days", "ment_days", "any_phys_bad",
           "any_ment_bad", "inactive", "hypertension", "high_chol"]
CATEGORICAL = ["race", "marital", "bmi_cat", "diabetes", "smoking"]


def recode(raw: pd.DataFrame) -> pd.DataFrame:
    d = pd.DataFrame(index=raw.index)
    d["y"] = raw["_MICHD"].map({1.0: 1, 2.0: 0})
    d["female"] = raw["SEXVAR"].map({1.0: 0.0, 2.0: 1.0})
    d["age_group"] = raw["_AGEG5YR"].map(dict(enumerate(AGE_LABELS, start=1)))
    d["age_num"] = d["age_group"].map(AGE_NUM)
    d["race"] = raw["_RACEGR3"].map({
        1.0: "White NH", 2.0: "Black NH", 3.0: "Other NH",
        4.0: "Multiracial NH", 5.0: "Hispanic",
    })
    d["education"] = raw["EDUCA"].map(dict(enumerate(EDUC_LABELS, start=1)))
    d["educ_num"] = d["education"].map(EDUC_NUM)
    d["income"] = pd.cut(
        raw["INCOME3"], bins=[0, 4, 6, 7, 8, 9, 11], labels=INCOME_LABELS
    ).astype(object)
    d["income_num"] = d["income"].map(INCOME_NUM)
    d["marital"] = raw["MARITAL"].map({
        1.0: "Married", 2.0: "Previously married", 3.0: "Previously married",
        4.0: "Previously married", 5.0: "Never married",
        6.0: "Unmarried couple",
    })
    bmi = raw["_BMI5"] / 100.0
    d["bmi"] = bmi.where(bmi < 99.99)
    d["bmi_cat"] = pd.cut(
        d["bmi"], bins=[-np.inf, 25, 30, np.inf],
        labels=["<25", "25-<30", ">=30"], right=False,
    ).astype(object)
    d["diabetes"] = raw["DIABETE4"].map({
        1.0: "Yes", 2.0: "No", 3.0: "No", 4.0: "Prediabetes",
    })
    d["smoking"] = raw["_SMOKER3"].map({
        1.0: "Current", 2.0: "Current", 3.0: "Former", 4.0: "Never",
    })
    d["inactive"] = raw["_TOTINDA"].map({1.0: 0.0, 2.0: 1.0})
    d["hypertension"] = raw["_RFHYPE6"].map({1.0: 0.0, 2.0: 1.0})
    d["high_chol"] = raw["_RFCHOL3"].map({1.0: 0.0, 2.0: 1.0})
    d["genhlth"] = raw["GENHLTH"].map(dict(enumerate(GENHLTH_LABELS, start=1)))
    d["genhlth_num"] = d["genhlth"].map(GENHLTH_NUM)
    phys = raw["PHYSHLTH"].replace({88.0: 0.0, 77.0: np.nan, 99.0: np.nan})
    ment = raw["MENTHLTH"].replace({88.0: 0.0, 77.0: np.nan, 99.0: np.nan})
    d["phys_days"] = phys
    d["ment_days"] = ment
    d["any_phys_bad"] = (phys > 0).astype(float).where(phys.notna())
    d["any_ment_bad"] = (ment > 0).astype(float).where(ment.notna())
    return d


def make_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("num", Pipeline([
                ("impute", SimpleImputer(strategy="median", add_indicator=True)),
                ("scale", StandardScaler()),
            ]), NUMERIC),
            ("cat", Pipeline([
                ("impute", SimpleImputer(strategy="most_frequent", add_indicator=True)),
                ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
            ]), CATEGORICAL),
        ],
        sparse_threshold=0,
        verbose_feature_names_out=True,
    )


def metrics(pipe: Pipeline, X: pd.DataFrame, y: pd.Series) -> dict:
    p = pipe.predict_proba(X)[:, 1]
    logit_p = np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))
    calib = LogisticRegression(C=1e6, solver="lbfgs").fit(
        logit_p.reshape(-1, 1), y
    )
    return {
        "auc": float(roc_auc_score(y, p)),
        "pr_auc": float(average_precision_score(y, p)),
        "brier": float(brier_score_loss(y, p)),
        "calibration_slope": float(calib.coef_[0, 0]),
        "calibration_intercept": float(calib.intercept_[0]),
        "n": int(len(y)),
        "positives": int(y.sum()),
    }


def main() -> None:
    t0 = time.time()
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    raw = pd.read_csv(DATA, low_memory=False)
    d = recode(raw)

    mask = d["y"].notna()
    features = d.loc[mask, NUMERIC + CATEGORICAL].copy()
    target = d.loc[mask, "y"].astype(int).copy()
    ui_raw = d.loc[mask, UI_FIELDS].copy()

    X_train, X_test, y_train, y_test = train_test_split(
        features, target, test_size=0.20, stratify=target, random_state=SEED
    )

    logistic = Pipeline([
        ("prep", make_preprocessor()),
        ("model", LogisticRegression(max_iter=2000, C=1.0, solver="lbfgs",
                                     random_state=SEED)),
    ])
    hgb = Pipeline([
        ("prep", make_preprocessor()),
        ("model", HistGradientBoostingClassifier(
            max_iter=300, learning_rate=0.05, max_leaf_nodes=31,
            min_samples_leaf=50, l2_regularization=1.0,
            early_stopping=True, validation_fraction=0.1, random_state=SEED)),
    ])

    print(f"Training rows: {len(X_train):,}; test rows: {len(X_test):,}")
    for name, pipe in (("logistic", logistic), ("hgb", hgb)):
        t1 = time.time()
        pipe.fit(X_train, y_train)
        print(f"  {name}: fitted in {time.time()-t1:.1f}s")

    full_metrics = {
        "logistic": metrics(logistic, X_test, y_test),
        "hgb": metrics(hgb, X_test, y_test),
    }

    # Held-out, fully populated records used by the UI's "load a real person".
    test_raw = ui_raw.loc[X_test.index].copy()
    test_raw["test_id"] = [f"BRFSS-{i:06d}" for i in range(len(test_raw))]
    test_raw["actual"] = y_test.astype(int).values
    complete = test_raw.dropna(subset=UI_FIELDS).copy()
    complete = complete[["test_id"] + UI_FIELDS + ["actual"]]
    complete.to_csv(MODEL_DIR / "test_set.csv", index=False)

    # Complete-case test indices, used for UI percentile and metrics.
    complete_ids = set(complete["test_id"])
    complete_mask = test_raw["test_id"].isin(complete_ids)
    X_test_complete = X_test.loc[test_raw.index[complete_mask]]
    y_test_complete = y_test.loc[test_raw.index[complete_mask]]
    complete_metrics = {
        "logistic": metrics(logistic, X_test_complete, y_test_complete),
        "hgb": metrics(hgb, X_test_complete, y_test_complete),
    }
    probs_logistic = logistic.predict_proba(X_test_complete)[:, 1]
    probs_hgb = hgb.predict_proba(X_test_complete)[:, 1]

    metadata = {
        "dataset": "CDC BRFSS 2025 LLCP",
        "source_file": "data/processed/brfss_2025_heart_subset.csv",
        "created_utc": pd.Timestamp.utcnow().isoformat(),
        "seed": SEED,
        "target": "_MICHD (ever told had MI or CHD)",
        "total_records": int(len(raw)),
        "target_known": int(mask.sum()),
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "ui_test_rows": int(len(complete)),
        "prevalence_unweighted": float(target.mean()),
        "feature_columns": NUMERIC + CATEGORICAL,
        "numeric": NUMERIC,
        "categorical": CATEGORICAL,
        "ui_fields": UI_FIELDS,
        "test_metrics": full_metrics,
        "complete_case_test_metrics": complete_metrics,
        "model_notes": {
            "logistic": "Interpretable L2 logistic regression; exact one-at-a-time counterfactual drivers.",
            "hgb": "Histogram gradient boosting; primary discrimination benchmark.",
        },
    }
    (MODEL_DIR / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n")
    joblib.dump({
        "logistic": logistic,
        "hgb": hgb,
        "numeric": NUMERIC,
        "categorical": CATEGORICAL,
        "ui_fields": UI_FIELDS,
        "test_probs_logistic": probs_logistic,
        "test_probs_hgb": probs_hgb,
        "metadata": metadata,
    }, MODEL_DIR / "heart_models.joblib")

    print(f"UI test records: {len(complete):,}")
    print("Test metrics (full holdout):")
    print(json.dumps(full_metrics, indent=2))
    print(f"Artifacts written to {MODEL_DIR} in {time.time()-t0:.1f}s")


if __name__ == "__main__":
    main()
