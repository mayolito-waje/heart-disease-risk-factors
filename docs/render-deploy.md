# Deploying Heart Risk Explorer on Render

The repository is set up as a Render Blueprint. Render builds the React
frontend and the Flask runtime from one multi-stage [`Dockerfile`](../Dockerfile).
The trained model artifacts in `app/model/` are committed, so neither the raw
BRFSS data nor a training run is needed at deploy time.

## One-time setup

1. Push the repository to GitHub.
2. In the Render Dashboard choose **New → Blueprint**, connect the repository,
   and apply [`render.yaml`](../render.yaml). This creates the
   `heart-risk-explorer` web service (Docker, free plan) with health check
   `/api/health`.
3. Wait for the first build (several minutes), then open the service URL.
4. Save a deploy credential for the script:
   - **Deploy hook:** service **Settings → Deploy Hook**, then
     `export RENDER_DEPLOY_HOOK='https://api.render.com/deploy/srv-...'`
   - **API key:** create one under **Account Settings → API Keys**, then
     `export RENDER_API_KEY='rnd_...'` and
     `export RENDER_SERVICE_ID='srv-...'`.

## Deploy a new version

```bash
bash scripts/deploy_render.sh --push
```

The script builds the frontend locally, refuses to deploy a commit that is not
pushed to `origin`, triggers the Render deploy, and — when using the API key —
waits until the deploy is live. Useful flags:

| Flag | Effect |
|---|---|
| `--push` | `git push` the current branch first |
| `--local` | build only; no deploy |
| `--docker` | also build the image and health-check it locally |
| `--no-build` | skip `npm ci && npm run build` |
| `--hook URL` | override `RENDER_DEPLOY_HOOK` |
| `--service ID` | override `RENDER_SERVICE_ID` |

If neither credential is set, the script builds and prints setup instructions.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | Injected by Render; gunicorn binds it |
| `WEB_CONCURRENCY` | `1` | Gunicorn workers |
| `WEB_THREADS` | `8` | Gunicorn threads per worker |
| `SIMULATIONS_DB_PATH` | `app/data/simulations.db` | SQLite history location |

## Free plan caveats

- The free instance has 512 MB RAM and spins down after 15 minutes of
  inactivity; the next request takes a few seconds to wake it.
- Its filesystem is **ephemeral**: `simulations.db` (the History view) resets
  on every deploy and restart.
- To keep history, upgrade to a paid instance, uncomment the `disk:` block in
  `render.yaml` (mount `/var/data`) and the `SIMULATIONS_DB_PATH` env var, then
  redeploy. The image runs as uid 1001 (`appuser`) while Render mounts disks as
  root; if the service reports "unable to open database file", change the
  Dockerfile `USER` line to root or make the mount writable.

## Verify

```bash
curl -fsS https://<service>.onrender.com/api/health
curl -fsS -X POST https://<service>.onrender.com/api/predict \
  -H 'Content-Type: application/json' \
  -d '{"model":"logistic","fields":{}}'
```

Both should return JSON, and the root URL serves the built frontend.

## Manual Docker check

```bash
docker build -t heart-risk-explorer .
docker run --rm -p 5000:5000 heart-risk-explorer
# open http://127.0.0.1:5000
```
