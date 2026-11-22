#!/usr/bin/env bash
# Build the frontend (if needed) and launch the Heart Risk Explorer.
# Usage: bash app/run.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY="${PYTHON:-/home/mayo/anaconda3/bin/python}"

if [[ ! -f "$ROOT/model/heart_models.joblib" ]]; then
  echo "== Training the UI models"
  "$PY" -I "$ROOT/scripts/train_ui_model.py"
fi

cd "$ROOT/frontend"
if [[ ! -d node_modules ]]; then
  echo "== Installing frontend dependencies"
  npm install --no-audit --no-fund
fi
echo "== Building frontend"
npm run build

echo "== Starting Heart Risk Explorer at http://127.0.0.1:5000"
cd "$ROOT/backend"
exec "$PY" app.py
