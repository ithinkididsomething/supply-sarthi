"""CLI runner for the CV-4 evaluation harness.

Usage:
    python scripts/evaluate_cv.py path/to/labelled_samples.jsonl
"""

import sys
from pathlib import Path

from app.evaluation import evaluate_jsonl_file


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/evaluate_cv.py <samples.jsonl>")
        return 1
    report = evaluate_jsonl_file(Path(sys.argv[1]))
    print(report.model_dump_json(indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
