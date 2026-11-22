#!/usr/bin/env bash
# Build the frontend (if needed) and launch the Heart Risk Explorer.
# Usage: bash app/run.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY="${PYTHON:-python3}"

command -v "$PY" >/dev/null 2>&1 || {
  echo "ERROR: Python not found. Set PYTHON=/path/to/python or install Python 3.10+." >&2
  exit 1
}
command -v npm >/dev/null 2>&1 || {
  echo "ERROR: npm not found. Install Node.js 20.19+ and npm." >&2
  exit 1
}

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
