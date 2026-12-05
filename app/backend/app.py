"""Heart Risk Explorer API — Flask + SQLite."""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

import model_utils as mu
from schema import DEFAULTS, FIELDS, GROUPS, REFERENCE

APP = Path(__file__).resolve().parents[1]
DB_PATH = Path(
    os.environ.get("SIMULATIONS_DB_PATH", APP / "data" / "simulations.db")
).expanduser()
DIST = APP / "frontend" / "dist"

app = Flask(__name__, static_folder=str(DIST), static_url_path="")
app.config["JSON_SORT_KEYS"] = False


def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS simulations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                source TEXT NOT NULL,
                model TEXT NOT NULL,
                input_json TEXT NOT NULL,
                probability REAL NOT NULL,
                alternate_probability REAL NOT NULL,
                risk_band TEXT NOT NULL,
                percentile REAL NOT NULL,
                test_id TEXT,
                actual INTEGER,
                revealed INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        conn.commit()


def api_error(message: str, status: int = 400):
    return jsonify({"error": message}), status


@app.after_request
def cors(response):
    # Useful when the Vite dev server is used without its proxy.
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS"
    return response


@app.route("/api/health")
def health():
    return jsonify({"ok": True, "models": list(mu.MODELS), "test_rows": len(mu.TEST_DF)})


@app.route("/api/schema")
def schema():
    return jsonify({
        "fields": FIELDS,
        "groups": GROUPS,
        "defaults": DEFAULTS,
        "reference": REFERENCE,
        "model_labels": mu.MODEL_LABELS,
        "test_rows": int(len(mu.TEST_DF)),
    })


@app.route("/api/meta")
def meta():
    return jsonify({
        **mu.META,
        "model_labels": mu.MODEL_LABELS,
        "test_rows": int(len(mu.TEST_DF)),
        "database": str(DB_PATH),
    })


@app.route("/api/sample")
def sample():
    return jsonify(mu.sample_test_row())


@app.route("/api/reveal/<test_id>")
def reveal(test_id: str):
    actual = mu.lookup_actual(test_id)
    if actual is None:
        return api_error("Unknown test record", 404)
    with db() as conn:
        conn.execute(
            "UPDATE simulations SET revealed = 1 WHERE test_id = ?", (test_id,)
        )
        conn.commit()
    return jsonify({"test_id": test_id, "actual": actual})


@app.route("/api/predict", methods=["POST", "OPTIONS"])
def predict():
    if request.method == "OPTIONS":
        return ("", 204)
    payload = request.get_json(silent=True) or {}
    model_key = payload.get("model", "logistic")
    if model_key not in mu.MODELS:
        return api_error("Unknown model")
    test_id = payload.get("test_id")
    try:
        form = mu.normalize_form(payload.get("fields", {}))
    except ValueError as exc:
        return api_error(str(exc))
    source = "test_set" if test_id else "manual"
    actual = mu.lookup_actual(test_id) if test_id else None
    if test_id and actual is None:
        return api_error("Unknown test record", 404)

    probability = mu.predict(model_key, form)
    alternate_key = "hgb" if model_key == "logistic" else "logistic"
    alternate = mu.predict(alternate_key, form)
    band = mu.risk_band(probability)
    pct = mu.percentile(probability, model_key)
    drivers = mu.impacts(model_key, form, probability)

    with db() as conn:
        revealed = 0
        if test_id:
            prior = conn.execute(
                "SELECT MAX(revealed) FROM simulations WHERE test_id = ?",
                (test_id,),
            ).fetchone()[0]
            revealed = int(prior or 0)
        cur = conn.execute(
            """
            INSERT INTO simulations
              (created_at, source, model, input_json, probability,
               alternate_probability, risk_band, percentile, test_id, actual,
               revealed)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                datetime.now(timezone.utc).isoformat(timespec="seconds"),
                source, model_key, json.dumps(form), probability,
                alternate, band["key"], pct, test_id, actual, revealed,
            ),
        )
        conn.commit()
        record_id = cur.lastrowid

    return jsonify({
        "record_id": record_id,
        "model": model_key,
        "model_label": mu.MODEL_LABELS[model_key],
        "probability": round(probability, 4),
        "alternate_model": alternate_key,
        "alternate_probability": round(alternate, 4),
        "risk_band": band,
        "percentile": round(pct, 1),
        "drivers": drivers,
        "source": source,
        "test_id": test_id,
        "actual_revealed": False,
        "note": (
            "Associational simulation from 2025 survey data; not a diagnosis "
            "or a future-risk prediction."
        ),
    })


@app.route("/api/history")
def history():
    limit = min(int(request.args.get("limit", 40)), 100)
    with db() as conn:
        rows = conn.execute(
            """
            SELECT id, created_at, source, model, input_json, probability,
                   risk_band, percentile, test_id, actual, revealed
            FROM simulations ORDER BY id DESC LIMIT ?
            """,
            (limit,),
        ).fetchall()
    out = []
    for row in rows:
        form = json.loads(row["input_json"])
        out.append({
            "id": row["id"],
            "created_at": row["created_at"],
            "source": row["source"],
            "model": row["model"],
            "model_label": mu.MODEL_LABELS.get(row["model"], row["model"]),
            "age_group": form.get("age_group"),
            "female": form.get("female"),
            "bmi": form.get("bmi"),
            "probability": round(row["probability"], 4),
            "band": row["risk_band"],
            "percentile": round(row["percentile"], 1),
            "test_id": row["test_id"],
            "actual": row["actual"] if row["revealed"] else None,
            "revealed": bool(row["revealed"]),
        })
    return jsonify({"items": out, "count": len(out)})


@app.route("/")
def index():
    if (DIST / "index.html").exists():
        return send_from_directory(DIST, "index.html")
    return (
        "<h1>Heart Risk Explorer API</h1>"
        "<p>The frontend has not been built yet. Run "
        "<code>cd app/frontend &amp;&amp; npm install &amp;&amp; npm run build</code>, "
        "or use <code>npm run dev</code> and open the Vite URL.</p>",
        200,
    )


if __name__ == "__main__":
    init_db()
    app.run(host="127.0.0.1", port=5000, debug=False, use_reloader=False)
