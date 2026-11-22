#!/usr/bin/env python3
"""Convert a saved Colab MCP `get_cells` JSON payload into an .ipynb file.

Usage:
  python -I scripts/export_colab_notebook.py --cells-json payload.json \
      --out heart_disease_brfss_2025.ipynb


The payload is the JSON object returned by the Colab MCP `get_cells` tool, i.e.
{"cells": [{"cell_type": ..., "id": ..., "source": [...], "outputs": [...]}, ...]}.
The converter preserves source, cell type, ids, and outputs, and writes a
clean nbformat 4.5 notebook.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cells-json", required=True)
    p.add_argument("--out", required=True)
    return p.parse_args()


def main() -> int:
    args = parse_args()
    payload = json.loads(Path(args.cells_json).read_text(encoding="utf-8"))
    cells_in = payload.get("cells", payload if isinstance(payload, list) else [])
    if not cells_in:
        raise SystemExit("No cells found in payload")

    cells = []
    for i, cell in enumerate(cells_in):
        cell_type = cell.get("cell_type", "code")
        out = {
            "cell_type": cell_type,
            "metadata": cell.get("metadata", {}),
            "source": cell.get("source", []),
        }
        cell_id = cell.get("id") or f"cell-{i:03d}"
        out["id"] = cell_id
        if cell_type == "code":
            out["execution_count"] = cell.get("execution_count")
            out["outputs"] = cell.get("outputs", [])
        cells.append(out)

    notebook = {
        "cells": cells,
        "metadata": {
            "kernelspec": {
                "display_name": "Python 3",
                "language": "python",
                "name": "python3",
            },
            "language_info": {
                "name": "python",
                "version": "3.13",
                "mimetype": "text/x-python",
                "codemirror_mode": {"name": "ipython", "version": 3},
                "pygments_lexer": "ipython3",
                "nbconvert_exporter": "python",
                "file_extension": ".py",
            },
            "colab": {"provenance": []},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }

    out_path = Path(args.out)
    out_path.write_text(json.dumps(notebook, indent=1, ensure_ascii=False) + "\n",
                        encoding="utf-8")
    print(f"Wrote {out_path} ({len(cells)} cells)")

    try:
        import nbformat  # type: ignore
        nbformat.validate(notebook)
        print("nbformat validation: OK")
    except ImportError:
        print("nbformat not installed; skipped validation")
    except Exception as exc:
        print(f"nbformat validation failed: {exc}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
