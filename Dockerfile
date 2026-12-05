# syntax=docker/dockerfile:1
#
# Production image for Heart Risk Explorer (React + Vite frontend, Flask API).
# Render builds this image on every deploy; raw BRFSS data is not needed
# because the trained model artifacts are committed under app/model/.

# ---------- Stage 1: build the React frontend ----------
FROM node:22-slim AS frontend

# Playwright is only for local smoke tests; never download browsers in CI.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
WORKDIR /build
COPY app/frontend/package.json app/frontend/package-lock.json ./app/frontend/
RUN npm --prefix app/frontend ci --no-audit --no-fund

COPY app/frontend ./app/frontend
RUN npm --prefix app/frontend run build

# ---------- Stage 2: Python runtime ----------
FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=5000 \
    WEB_CONCURRENCY=1 \
    WEB_THREADS=8

WORKDIR /srv
COPY app/requirements.txt ./app/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r app/requirements.txt

COPY app/backend ./app/backend
COPY app/model ./app/model
COPY --from=frontend /build/app/frontend/dist ./app/frontend/dist

# SQLite lives here; appuser owns it so the server can write history.
RUN useradd --create-home --uid 1001 appuser \
    && mkdir -p app/data \
    && chown -R appuser:appuser /srv/app

USER appuser
EXPOSE 5000
WORKDIR /srv/app/backend

# Render injects $PORT. Preload loads the scikit-learn models once and shares
# them copy-on-write across workers. gthread workers keep SQLite + Flask happy.
CMD ["sh", "-c", "exec gunicorn wsgi:app --bind 0.0.0.0:${PORT:-5000} --workers ${WEB_CONCURRENCY:-1} --threads ${WEB_THREADS:-8} --timeout 120 --preload --access-logfile - --error-logfile -"]
