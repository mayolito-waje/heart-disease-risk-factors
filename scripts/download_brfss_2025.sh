#!/usr/bin/env bash
# Download the CDC BRFSS 2025 public-use data file and reference documentation.
#
# Usage:  bash scripts/download_brfss_2025.sh
#         FORCE=1 bash scripts/download_brfss_2025.sh   # re-download everything
#
# Downloads are untrusted input: each file lives in its own directory, archives
# are integrity-checked and inspected for unsafe paths before extraction, and
# no script is ever executed from a download directory.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RAW="$ROOT/data/raw"
PY="${PYTHON:-/home/mayo/anaconda3/bin/python}"

DATA_DIR="$RAW/llcp2025_xpt"
CODEBOOK_DIR="$RAW/codebook25"
DOCS_DIR="$RAW/docs"

# CDC's CDN returns 403 for a bare browser UA without a full browser
# fingerprint, but accepts a neutral client UA.
UA="Wget/1.21.4"

mkdir -p "$DATA_DIR/extracted" "$CODEBOOK_DIR/extracted" \
         "$DOCS_DIR/questionnaire" "$DOCS_DIR/overview" \
         "$DOCS_DIR/calculated_variables" "$DOCS_DIR/dqr" "$DOCS_DIR/varlayout"

SOURCES="$RAW/.sources.jsonl"
: > "$SOURCES"

record() { printf '{"path":"%s","url":"%s","kind":"%s"}\n' "$1" "$2" "$3" >> "$SOURCES"; }

fetch() {
  local url="$1" out="$2" kind="$3"
  mkdir -p "$(dirname "$out")"
  record "$out" "$url" "$kind"
  if [[ -s "$out" && "${FORCE:-0}" != "1" ]]; then
    echo "  [skip] $(basename "$out") already present"
    return 0
  fi
  # A failed earlier attempt can leave a zero-byte placeholder; remove it so
  # curl does not try to resume from nothing.
  [[ -f "$out" && ! -s "$out" ]] && rm -f "$out"
  echo "  [get ] $url"
  curl --fail --location --retry 3 --retry-delay 5 --retry-all-errors \
       --connect-timeout 30 --max-time 900 --continue-at - \
       --user-agent "$UA" --output "$out" "$url"
}

echo "== Downloading BRFSS 2025 data file"
fetch "https://www.cdc.gov/brfss/annual_data/2025/files/LLCP2025XPT.zip" \
      "$DATA_DIR/LLCP2025XPT.zip" "data-xpt"

echo "== Downloading codebook"
fetch "https://www.cdc.gov/brfss/annual_data/2025/zip/codebook25_llcp-v2-508.zip" \
      "$CODEBOOK_DIR/codebook25_llcp-v2-508.zip" "codebook"

echo "== Downloading reference documentation"
fetch "https://www.cdc.gov/brfss/questionnaires/pdf-ques/2025-BRFSS-Questionnaire-508.pdf" \
      "$DOCS_DIR/questionnaire/2025-BRFSS-Questionnaire-508.pdf" "doc"
fetch "https://www.cdc.gov/brfss/annual_data/2025/pdf/Overview_2025-508.pdf" \
      "$DOCS_DIR/overview/Overview_2025-508.pdf" "doc"
fetch "https://www.cdc.gov/brfss/annual_data/2025/pdf/2025-calculated-variables-version4-508.pdf" \
      "$DOCS_DIR/calculated_variables/2025-calculated-variables-version4-508.pdf" "doc"
fetch "https://www.cdc.gov/brfss/annual_data/2025/pdf/2025-DQR-508.pdf" \
      "$DOCS_DIR/dqr/2025-DQR-508.pdf" "doc"
fetch "https://www.cdc.gov/brfss/annual_data/2025/llcp_varlayout_25_onecolumn.html" \
      "$DOCS_DIR/varlayout/llcp_varlayout_25_onecolumn.html" "doc"

check_zip() {
  local zip="$1" dest="$2"
  echo "== Checking $(basename "$zip")"
  unzip -t "$zip" > /dev/null
  # Reject absolute paths or parent-directory traversal in archive entries.
  local entry
  while IFS= read -r entry; do
    case "$entry" in
      /*|../*|*/../*) echo "ERROR: unsafe archive entry in $zip: $entry" >&2; return 1 ;;
    esac
  done < <(unzip -Z1 "$zip")
  rm -rf "$dest"
  mkdir -p "$dest"
  unzip -o -q "$zip" -d "$dest"
}

check_zip "$DATA_DIR/LLCP2025XPT.zip" "$DATA_DIR/extracted"
check_zip "$CODEBOOK_DIR/codebook25_llcp-v2-508.zip" "$CODEBOOK_DIR/extracted"

# CDC's archive stores the data file as "LLCP2025.XPT " (trailing space).
# Trim trailing whitespace from extracted filenames so normal globs work.
trim_trailing_space() {
  local dir="$1" f path base trimmed
  while IFS= read -r -d '' f; do
    path="$(dirname "$f")"
    base="$(basename "$f")"
    trimmed="${base%"${base##*[![:space:]]}"}"
    if [[ "$base" != "$trimmed" ]]; then
      mv -- "$f" "$path/$trimmed"
    fi
  done < <(find "$dir" -type f -print0)
}
trim_trailing_space "$DATA_DIR/extracted"
trim_trailing_space "$CODEBOOK_DIR/extracted"

mapfile -t xpts < <(find "$DATA_DIR/extracted" -type f -iname '*.xpt')
if [[ ${#xpts[@]} -ne 1 ]]; then
  echo "ERROR: expected exactly one .XPT after extraction, found ${#xpts[@]}" >&2
  exit 1
fi
echo "== Data file: ${xpts[0]}"
ls -lh "${xpts[0]}"

echo "== Writing provenance manifest"
"$PY" -I - "$SOURCES" "$RAW/manifest.json" <<'PY'
import hashlib
import json
import os
import sys
from datetime import datetime, timezone

sources_path, out_path = sys.argv[1], sys.argv[2]
entries = []
with open(sources_path, encoding="utf-8") as fh:
    for line in fh:
        line = line.strip()
        if line:
            entries.append(json.loads(line))

files = []
for e in entries:
    path = e["path"]
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    files.append({
        "path": os.path.relpath(path, os.path.dirname(out_path)),
        "url": e["url"],
        "kind": e["kind"],
        "bytes": os.path.getsize(path),
        "sha256": h.hexdigest(),
    })

manifest = {
    "dataset": "CDC BRFSS 2025 LLCP",
    "retrieved_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "files": files,
}
with open(out_path, "w", encoding="utf-8") as fh:
    json.dump(manifest, fh, indent=2)
    fh.write("\n")
print(f"  wrote {out_path} ({len(files)} files)")
PY

rm -f "$SOURCES"
echo "== Done. Data file and docs are under $RAW"
