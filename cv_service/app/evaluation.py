"""Evaluation harness for labelled CV JSONL datasets (CV-4).

Computes real exact-match accuracy, mean confidence, calibration gap, and
confusion matrices. Never invents sample counts or accuracy numbers.
"""

import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field


class FieldMetric(BaseModel):
    """Measured accuracy and confidence calibration for one field."""

    field: str
    n_samples: int
    correct: int
    exact_match_accuracy: float
    mean_confidence: float | None = None
    calibration_gap: float | None = None


class EvaluationReport(BaseModel):
    """Complete evaluation report across a labelled sample set."""

    total_samples: int
    fields: list[FieldMetric] = Field(default_factory=list)
    confusion_matrices: dict[str, dict[str, dict[str, int]]] = Field(default_factory=dict)


def _normalize(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float):
        return f"{value:.3f}"
    return str(value).strip().lower()


def evaluate_records(
    records: list[dict[str, Any]],
    *,
    categorical_fields: tuple[str, ...] = ("fruit", "ripeness", "expiry_status"),
) -> EvaluationReport:
    """Evaluate expected vs predicted dicts from labelled JSONL records."""
    field_total: Counter[str] = Counter()
    field_correct: Counter[str] = Counter()
    field_conf_sum: defaultdict[str, float] = defaultdict(float)
    field_conf_n: Counter[str] = Counter()
    confusion: dict[str, dict[str, Counter[str]]] = defaultdict(lambda: defaultdict(Counter))

    for rec in records:
        expected = rec.get("expected")
        predicted = rec.get("predicted")
        confidences = rec.get("confidences") or {}
        if not isinstance(expected, dict) or not isinstance(predicted, dict):
            continue

        for field_name, exp_val in expected.items():
            pred_val = predicted.get(field_name)
            exp_norm = _normalize(exp_val)
            pred_norm = _normalize(pred_val)
            field_total[field_name] += 1
            if exp_norm == pred_norm:
                field_correct[field_name] += 1
            raw_conf = confidences.get(field_name)
            if isinstance(raw_conf, (int, float)):
                field_conf_sum[field_name] += float(raw_conf)
                field_conf_n[field_name] += 1
            if field_name in categorical_fields:
                confusion[field_name][exp_norm][pred_norm] += 1

    metrics: list[FieldMetric] = []
    for field_name in sorted(field_total):
        n = field_total[field_name]
        c = field_correct[field_name]
        acc = round(c / n, 4) if n else 0.0
        mean_conf: float | None = None
        cal_gap: float | None = None
        if field_conf_n[field_name]:
            mean_conf = round(field_conf_sum[field_name] / field_conf_n[field_name], 4)
            cal_gap = round(mean_conf - acc, 4)
        metrics.append(
            FieldMetric(
                field=field_name,
                n_samples=n,
                correct=c,
                exact_match_accuracy=acc,
                mean_confidence=mean_conf,
                calibration_gap=cal_gap,
            )
        )

    matrices = {
        fname: {exp: dict(preds) for exp, preds in sorted(rows.items())}
        for fname, rows in sorted(confusion.items())
    }
    return EvaluationReport(
        total_samples=len(records),
        fields=metrics,
        confusion_matrices=matrices,
    )


def evaluate_jsonl_file(path: Path) -> EvaluationReport:
    """Load a UTF-8 JSONL dataset file and return its EvaluationReport."""
    records: list[dict[str, Any]] = []
    if path.exists():
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if line:
                parsed = json.loads(line)
                if isinstance(parsed, dict):
                    records.append(parsed)
    return evaluate_records(records)
