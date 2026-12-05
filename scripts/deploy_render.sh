#!/usr/bin/env bash
# Build Heart Risk Explorer and deploy it to Render.
#
# First-time setup:
#   1. Push this repository to GitHub.
#   2. Render Dashboard -> New -> Blueprint -> select the repo (uses render.yaml).
#   3. Save the service's Deploy Hook (Settings -> Deploy Hook) and export it:
#        export RENDER_DEPLOY_HOOK='https://api.render.com/deploy/srv-...'
#      or use an API key + service ID:
#        export RENDER_API_KEY='rnd_...' RENDER_SERVICE_ID='srv-...'
#      Full instructions: docs/render-deploy.md
#
# Usage: bash scripts/deploy_render.sh [options]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PYTHON="${PYTHON:-python3}"
DO_BUILD=1
DO_PUSH=0
DO_DEPLOY=1
DO_DOCKER=0
HOOK="${RENDER_DEPLOY_HOOK:-}"
SERVICE_ID="${RENDER_SERVICE_ID:-}"
API_KEY="${RENDER_API_KEY:-}"
IMAGE="heart-risk-explorer:local"
CONTAINER=""
DEPLOY_TIMEOUT="${DEPLOY_TIMEOUT_SECONDS:-900}"

say() { printf '== %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Usage: bash scripts/deploy_render.sh [options]

Builds Heart Risk Explorer and deploys it to Render.

Options:
  --push            Push the current branch with git before deploying.
  --local           Build only; do not trigger a Render deploy.
  --docker          Build and health-check the production Docker image.
  --no-build        Skip the frontend build step.
  --hook URL        Render deploy hook URL (default: $RENDER_DEPLOY_HOOK).
  --service ID      Render service ID (default: $RENDER_SERVICE_ID).
  -h, --help        Show this help.

Environment:
  RENDER_DEPLOY_HOOK    Deploy hook URL from the Render dashboard.
  RENDER_API_KEY        Render API key (used with RENDER_SERVICE_ID).
  RENDER_SERVICE_ID     Render service ID, e.g. srv-abc123.
  PYTHON                Python interpreter for API JSON (default: python3).
EOF
}

cleanup() {
  if [[ -n "$CONTAINER" ]]; then
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

while [[ $# -gt 0 ]]; do
  case "$1" in
    --push) DO_PUSH=1; shift ;;
    --local) DO_DEPLOY=0; shift ;;
    --docker) DO_DOCKER=1; shift ;;
    --no-build) DO_BUILD=0; shift ;;
    --hook)
      [[ $# -ge 2 ]] || die "--hook needs a URL"
      HOOK="$2"; shift 2 ;;
    --service)
      [[ $# -ge 2 ]] || die "--service needs an ID"
      SERVICE_ID="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "Unknown option: $1 (try --help)" ;;
  esac
done

# ---------- Build ----------
if [[ "$DO_BUILD" == 1 ]]; then
  command -v npm >/dev/null 2>&1 || die "npm not found. Install Node.js 20.19+."
  say "Installing frontend dependencies"
  ( cd app/frontend && npm ci --no-audit --no-fund )
  say "Building frontend"
  ( cd app/frontend && npm run build )
fi

if [[ "$DO_DOCKER" == 1 ]]; then
  command -v docker >/dev/null 2>&1 || die "Docker not found."
  command -v curl >/dev/null 2>&1 || die "curl not found."

  say "Building production image ($IMAGE)"
  docker build -t "$IMAGE" .

  say "Starting container for a health check"
  CONTAINER="$(docker run -d --rm -P -e PORT=5000 "$IMAGE")"
  PORT="$(docker port "$CONTAINER" 5000/tcp | head -n1 | awk -F: '{print $NF}')"
  [[ -n "$PORT" ]] || die "Could not determine the container's mapped port."

  HEALTHY=0
  for (( attempt = 1; attempt <= 30; attempt++ )); do
    if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
      HEALTHY=1
      break
    fi
    sleep 1
  done
  if [[ "$HEALTHY" != 1 ]]; then
    docker logs "$CONTAINER" >&2 || true
    die "Container failed its /api/health check."
  fi
  say "Container healthy on http://127.0.0.1:${PORT}; stopping it"
  docker rm -f "$CONTAINER" >/dev/null
  CONTAINER=""
fi

# ---------- Deploy ----------
if [[ "$DO_DEPLOY" == 0 ]]; then
  say "Local build complete; skipping deploy (--local)."
  exit 0
fi

git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
  || die "Not a git repository; Render builds from a pushed commit."
git remote get-url origin >/dev/null 2>&1 \
  || die "No 'origin' remote; Render builds from the GitHub repository."

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[[ "$BRANCH" != "HEAD" ]] || die "Detached HEAD; check out a branch first."

if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  git status --short --untracked-files=no >&2
  die "Tracked files have uncommitted changes. Commit them so Render builds what you tested."
fi

if [[ "$DO_PUSH" == 1 ]]; then
  say "Pushing $BRANCH to origin"
  git push origin "$BRANCH"
fi

LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git ls-remote --heads origin "$BRANCH" 2>/dev/null | awk '{print $1}')"
[[ -n "$REMOTE_SHA" ]] || die "Branch '$BRANCH' is not on origin. Re-run with --push."
[[ "$LOCAL_SHA" == "$REMOTE_SHA" ]] \
  || die "HEAD ($LOCAL_SHA) is not pushed to origin/$BRANCH. Re-run with --push."

deploy_hook() {
  command -v curl >/dev/null 2>&1 || die "curl not found."
  say "Triggering Render deploy hook"
  curl -fsS -X POST "$HOOK" >/dev/null \
    || die "Render rejected the deploy hook request."
  say "Deploy triggered. Track it in the Render dashboard."
}

deploy_api() {
  command -v curl >/dev/null 2>&1 || die "curl not found."
  command -v "$PYTHON" >/dev/null 2>&1 || die "Python not found; set PYTHON."

  say "Triggering deploy for $SERVICE_ID"
  RESPONSE="$(curl -fsS -X POST \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    -d '{"clearCache":"do_not_clear"}' \
    "https://api.render.com/v1/services/${SERVICE_ID}/deploys")" \
    || die "Render API rejected the deploy request (check RENDER_API_KEY)."

  DEPLOY_ID="$(printf '%s' "$RESPONSE" \
    | "$PYTHON" -c 'import json,sys; print(json.load(sys.stdin).get("id",""))')"
  [[ -n "$DEPLOY_ID" ]] || die "Could not read a deploy id from the Render response."

  say "Deploy $DEPLOY_ID started; waiting for it to go live (timeout ${DEPLOY_TIMEOUT}s)"
  DEADLINE=$((SECONDS + DEPLOY_TIMEOUT))
  while (( SECONDS < DEADLINE )); do
    STATUS="$(curl -fsS -H "Authorization: Bearer $API_KEY" \
      "https://api.render.com/v1/services/${SERVICE_ID}/deploys/${DEPLOY_ID}" \
      | "$PYTHON" -c 'import json,sys; print(json.load(sys.stdin).get("status",""))')" \
      || die "Lost contact with the Render API."
    case "$STATUS" in
      live)
        say "Deploy is live: https://dashboard.render.com/web/$SERVICE_ID"
        return 0
        ;;
      build_failed|update_failed|canceled|deactivated|pre_deploy_failed)
        die "Deploy finished with status: $STATUS"
        ;;
      *)
        printf '   status: %s\n' "$STATUS"
        sleep 10
        ;;
    esac
  done
  die "Timed out after ${DEPLOY_TIMEOUT}s; check the Render dashboard."
}

if [[ -n "$API_KEY" && -n "$SERVICE_ID" ]]; then
  deploy_api
elif [[ -n "$HOOK" ]]; then
  deploy_hook
else
  cat >&2 <<'EOF'
Build succeeded, but no Render deploy credentials were found.

Enable one of these:
  A) Deploy hook (simplest)
     Render Dashboard -> your service -> Settings -> Deploy Hook
     export RENDER_DEPLOY_HOOK='https://api.render.com/deploy/srv-...'

  B) API key + service ID
     https://dashboard.render.com/u/settings#api-keys
     export RENDER_API_KEY='rnd_...'
     export RENDER_SERVICE_ID='srv-...'

Then re-run: bash scripts/deploy_render.sh --no-build
First deployment? See docs/render-deploy.md.
EOF
  exit 1
fi
