#!/usr/bin/env python3
"""Convert the CDC BRFSS 2025 LLCP SAS XPORT file to CSV.

Writes two files in a single streaming pass:
  * full CSV with every variable in the XPORT file
  * analysis-ready heart-disease subset (26 columns, numeric CDC codes)

Run with an isolated interpreter, e.g.:
  /home/mayo/anaconda3/bin/python -I scripts/convert_brfss_2025.py \
      --xpt data/raw/llcp2025_xpt/extracted/LLCP2025.XPT \
      --full-out data/processed/brfss_2025_llcp_full.csv \
      --subset-out data/processed/brfss_2025_heart_subset.csv
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

EXPECTED_ROWS = 356_158

# Order matters for the output CSV. All names verified against the CDC 2025
# one-column variable layout.
SUBSET_COLUMNS = [
    # outcome
    "_MICHD",
    # target components (exclude from features when _MICHD is the target)
    "CVDINFR4",
    "CVDCRHD4",
    # alternative cardiovascular outcome
    "CVDSTRK3",
    # demographics
    "SEXVAR",
    "_AGEG5YR",
    "_RACEGR3",
    "EDUCA",
    "INCOME3",
    "MARITAL",
    "_STATE",
    # risk factors
    "_BMI5",
    "DIABETE4",
    "SMOKE100",
    "_SMOKER3",
    "_TOTINDA",
    "BPHIGH6",
    "_RFHYPE6",
    "TOLDHI3",
    "_RFCHOL3",
    # health status
    "GENHLTH",
    "PHYSHLTH",
    "MENTHLTH",
    # survey design
    "_LLCPWT",
    "_STSTR",
    "_PSU",
]

COUNTED_COLUMNS = ["_MICHD", "CVDINFR4", "CVDCRHD4", "CVDSTRK3"]


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--xpt", required=True, help="Path to LLCP2025.XPT")
    p.add_argument("--full-out", required=True, help="Full CSV output path")
    p.add_argument("--subset-out", required=True, help="Heart subset CSV output path")
    p.add_argument("--manifest-out", help="Conversion manifest JSON path")
    p.add_argument("--chunksize", type=int, default=50_000)
    p.add_argument("--expected-rows", type=int, default=EXPECTED_ROWS)
    return p.parse_args()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def value_counts_json(counter: Counter) -> dict[str, int]:
    out: dict[str, int] = {}
    for key, count in counter.items():
        # NaN keys are not equal to each other, so a Counter can hold several
        # of them (one per chunk); aggregate them explicitly by label.
        label = "missing" if pd.isna(key) else str(float(key))
        out[label] = out.get(label, 0) + int(count)
    return dict(sorted(out.items()))


def main() -> int:
    args = parse_args()
    xpt = Path(args.xpt).expanduser().resolve()
    full_out = Path(args.full_out).expanduser().resolve()
    subset_out = Path(args.subset_out).expanduser().resolve()
    manifest_out = (
        Path(args.manifest_out).expanduser().resolve()
        if args.manifest_out
        else full_out.with_name("conversion_manifest.json")
    )

    if not xpt.is_file():
        print(f"ERROR: XPT not found: {xpt}", file=sys.stderr)
        return 1

    for path in (full_out, subset_out, manifest_out):
        path.parent.mkdir(parents=True, exist_ok=True)

    full_tmp = full_out.with_name(full_out.name + ".tmp")
    subset_tmp = subset_out.with_name(subset_out.name + ".tmp")
    for path in (full_tmp, subset_tmp):
        path.unlink(missing_ok=True)

    print(f"Reading {xpt} ({xpt.stat().st_size:,} bytes)")
    started = time.time()
    counts: dict[str, Counter] = {c: Counter() for c in COUNTED_COLUMNS}
    total_rows = 0
    columns: list[str] | None = None
    first = True

    try:
        reader = pd.read_sas(
            xpt, format="xport", encoding="latin1", chunksize=args.chunksize
        )
        with full_tmp.open("w", encoding="utf-8", newline="") as ffull, \
             subset_tmp.open("w", encoding="utf-8", newline="") as fsubset:
            for i, chunk in enumerate(reader, start=1):
                if first:
                    columns = list(chunk.columns)
                    missing = [c for c in SUBSET_COLUMNS if c not in columns]
                    if missing:
                        raise SystemExit(
                            "ERROR: subset columns missing from XPT: "
                            + ", ".join(missing)
                        )
                    print(f"Columns in XPT: {len(columns)}")
                    print(f"Subset columns: {len(SUBSET_COLUMNS)}")
                    unknown = [c for c in COUNTED_COLUMNS if c not in columns]
                    if unknown:
                        raise SystemExit(
                            "ERROR: count columns missing from XPT: "
                            + ", ".join(unknown)
                        )

                chunk.to_csv(ffull, index=False, header=first)
                chunk.loc[:, SUBSET_COLUMNS].to_csv(
                    fsubset, index=False, header=first
                )
                for col in COUNTED_COLUMNS:
                    counts[col].update(
                        chunk[col].value_counts(dropna=False).to_dict()
                    )

                total_rows += len(chunk)
                first = False
                elapsed = time.time() - started
                rate = total_rows / elapsed if elapsed else 0.0
                print(
                    f"  chunk {i:>3}: rows {total_rows:>9,}  "
                    f"elapsed {elapsed:6.1f}s  ({rate:,.0f} rows/s)",
                    flush=True,
                )
    except Exception:
        # Leave the .tmp files in place only long enough to diagnose; a rerun
        # truncates them.
        print("ERROR during conversion; partial .tmp files left for inspection",
              file=sys.stderr)
        raise

    elapsed = time.time() - started

    if total_rows != args.expected_rows:
        print(
            f"ERROR: expected {args.expected_rows:,} rows, got {total_rows:,}. "
            "The CDC file may have been revised; outputs were not finalized.",
            file=sys.stderr,
        )
        return 1

    os.replace(full_tmp, full_out)
    os.replace(subset_tmp, subset_out)

    manifest = {
        "dataset": "CDC BRFSS 2025 LLCP",
        "converted_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source_xpt": {
            "path": str(xpt),
            "bytes": xpt.stat().st_size,
            "sha256": sha256_file(xpt),
        },
        "reader": "pandas.read_sas(format='xport', encoding='latin1')",
        "chunksize": args.chunksize,
        "rows": total_rows,
        "columns": len(columns or []),
        "column_names": columns,
        "subset_columns": SUBSET_COLUMNS,
        "full_csv": {
            "path": str(full_out),
            "bytes": full_out.stat().st_size,
        },
        "subset_csv": {
            "path": str(subset_out),
            "bytes": subset_out.stat().st_size,
        },
        "target_value_counts": {
            col: value_counts_json(counts[col]) for col in COUNTED_COLUMNS
        },
        "elapsed_seconds": round(elapsed, 1),
    }
    manifest_out.write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )

    print(f"Rows written: {total_rows:,}")
    print(f"Full CSV:   {full_out} ({full_out.stat().st_size:,} bytes)")
    print(f"Subset CSV: {subset_out} ({subset_out.stat().st_size:,} bytes)")
    print(f"Manifest:   {manifest_out}")
    print(
        "Value counts: "
        + "; ".join(
            f"{col}={value_counts_json(counts[col])}" for col in COUNTED_COLUMNS
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
