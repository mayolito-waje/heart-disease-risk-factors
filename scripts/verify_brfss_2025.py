#!/usr/bin/env python3
"""Verify the BRFSS 2025 CSV outputs against the conversion manifest.

Checks row/column counts, header order, target coding, and missingness.
Exits non-zero if any check fails.

Run with an isolated interpreter:
  /home/mayo/anaconda3/bin/python -I scripts/verify_brfss_2025.py \
      --full data/processed/brfss_2025_llcp_full.csv \
      --subset data/processed/brfss_2025_heart_subset.csv \
      --manifest data/processed/conversion_manifest.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd

EXPECTED_ROWS = 356_158
ALLOWED = {
    "_MICHD": {1.0, 2.0},
    "CVDINFR4": {1.0, 2.0, 7.0, 9.0},
    "CVDCRHD4": {1.0, 2.0, 7.0, 9.0},
    "CVDSTRK3": {1.0, 2.0, 7.0, 9.0},
}


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--full", required=True)
    p.add_argument("--subset", required=True)
    p.add_argument("--manifest", required=True)
    p.add_argument("--expected-rows", type=int, default=EXPECTED_ROWS)
    return p.parse_args()


def main() -> int:
    args = parse_args()
    full = Path(args.full).expanduser().resolve()
    subset = Path(args.subset).expanduser().resolve()
    manifest_path = Path(args.manifest).expanduser().resolve()

    failures: list[str] = []

    def check(ok: bool, label: str, detail: str = "") -> None:
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {label}" + (f" — {detail}" if detail else ""))
        if not ok:
            failures.append(label)

    for path in (full, subset, manifest_path):
        check(path.is_file() and path.stat().st_size > 0, f"exists: {path.name}",
              f"{path.stat().st_size:,} bytes" if path.is_file() else "missing")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    expected_cols = manifest["column_names"]
    subset_cols = manifest["subset_columns"]

    full_header = pd.read_csv(full, nrows=0).columns.tolist()
    subset_header = pd.read_csv(subset, nrows=0).columns.tolist()

    check(len(full_header) == len(expected_cols) == manifest["columns"],
          "full header column count",
          f"{len(full_header)} (manifest says {manifest['columns']})")
    check(full_header == expected_cols, "full header matches manifest order")
    check(subset_header == subset_cols,
          "subset header matches manifest order",
          f"{len(subset_header)} columns")

    # Count full rows reading only the first column.
    full_rows = 0
    for chunk in pd.read_csv(full, usecols=[0], chunksize=200_000,
                             low_memory=False):
        full_rows += len(chunk)
    check(full_rows == args.expected_rows, "full row count",
          f"{full_rows:,} (expected {args.expected_rows:,})")
    check(full_rows == manifest["rows"], "full row count matches manifest")

    # Subset: row count, value domains, missingness, and weight sanity.
    subset_rows = 0
    value_counts: dict[str, dict[object, int]] = {c: {} for c in ALLOWED}
    bmi_min = bmi_max = None
    weight_positive = weight_total = 0

    for chunk in pd.read_csv(
        subset,
        chunksize=100_000,
        low_memory=False,
    ):
        subset_rows += len(chunk)
        for col in ALLOWED:
            for key, count in chunk[col].value_counts(dropna=False).items():
                k = "missing" if pd.isna(key) else float(key)
                value_counts[col][k] = value_counts[col].get(k, 0) + int(count)
        bmi = chunk["_BMI5"].dropna()
        if len(bmi):
            lo, hi = float(bmi.min()), float(bmi.max())
            bmi_min = lo if bmi_min is None else min(bmi_min, lo)
            bmi_max = hi if bmi_max is None else max(bmi_max, hi)
        w = chunk["_LLCPWT"].dropna()
        weight_total += len(w)
        weight_positive += int((w > 0).sum())

    check(subset_rows == args.expected_rows, "subset row count",
          f"{subset_rows:,} (expected {args.expected_rows:,})")
    check(subset_rows == full_rows, "subset and full row counts agree")

    for col, allowed in ALLOWED.items():
        vc = value_counts[col]
        observed = {k for k in vc if k != "missing"}
        extra = observed - allowed
        check(not extra, f"{col} value domain", f"observed {sorted(observed)}")
        if extra:
            print(f"       unexpected values: {sorted(extra)}")
        parts = [f"{k:g}={vc[k]:,}" for k in sorted(observed)]
        parts.append(f"missing={vc.get('missing', 0):,}")
        print(f"       {col} counts: " + ", ".join(parts))

    check(weight_total == subset_rows and weight_positive == weight_total,
          "survey weight _LLCPWT positive for all rows",
          f"{weight_positive:,}/{weight_total:,}")

    if bmi_min is not None:
        check(1000 <= bmi_min and bmi_max <= 9999, "_BMI5 plausible range",
              f"{bmi_min:.0f}–{bmi_max:.0f} (BMI×100)")

    print()
    if failures:
        print(f"FAILED: {len(failures)} check(s): " + "; ".join(failures))
        return 1
    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
