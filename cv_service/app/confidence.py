"""Unified confidence gate and correction summary helpers (CV-4).

Enforces the single 0.85 threshold from decision CV-D11 across every scan mode.
"""

from collections import Counter
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.contracts import DEFAULT_CONFIDENCE_THRESHOLD


class FieldGateEntry(BaseModel):
    """Per-field gate classification."""

    field: str
    confidence: float = Field(ge=0.0, le=1.0)
    status: Literal["confident", "needs_review"]


class ConfidenceGateResult(BaseModel):
    """Aggregated confidence decision for a CV scan."""

    threshold: float
    overall_confidence: float
    low_confidence_flag: bool
    flagged_fields: list[str]
    reasons: list[str]
    fields: list[FieldGateEntry]


def evaluate_confidence_gate(
    field_confidences: dict[str, float],
    *,
    threshold: float = DEFAULT_CONFIDENCE_THRESHOLD,
    extra_reasons: list[str] | None = None,
) -> ConfidenceGateResult:
    """Classify per-field confidences against `threshold` and collect review reasons."""
    entries: list[FieldGateEntry] = []
    flagged: list[str] = []
    reasons: list[str] = list(extra_reasons or [])

    for name, raw_conf in sorted(field_confidences.items()):
        clamped = round(max(0.0, min(1.0, float(raw_conf))), 4)
        is_low = clamped < threshold
        entries.append(
            FieldGateEntry(
                field=name,
                confidence=clamped,
                status="needs_review" if is_low else "confident",
            )
        )
        if is_low:
            flagged.append(name)

    if flagged:
        reasons.append(f"below_threshold:{','.join(flagged)}")

    overall = round(min((e.confidence for e in entries), default=0.0), 4)
    low_flag = bool(flagged or reasons or not entries)

    return ConfidenceGateResult(
        threshold=threshold,
        overall_confidence=overall,
        low_confidence_flag=low_flag,
        flagged_fields=flagged,
        reasons=reasons,
        fields=entries,
    )


def compute_correction_summary(scan_rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute honest correction & low-confidence stats from `public.cv_scans` rows."""
    total = len(scan_rows)
    flagged_count = 0
    corrected_count = 0
    by_field: Counter[str] = Counter()
    by_type: Counter[str] = Counter()

    for row in scan_rows:
        if row.get("low_confidence_flag"):
            flagged_count += 1
        scan_type = str(row.get("scan_type") or "unknown")
        by_type[scan_type] += 1
        corrections = row.get("user_corrections")
        if isinstance(corrections, dict) and corrections:
            corrected_count += 1
            for field_name in corrections:
                by_field[str(field_name)] += 1

    return {
        "total_scans": total,
        "flagged_count": flagged_count,
        "flagged_rate": round(flagged_count / total, 4) if total else 0.0,
        "corrected_scan_count": corrected_count,
        "correction_rate": round(corrected_count / total, 4) if total else 0.0,
        "corrections_by_field": dict(sorted(by_field.items())),
        "scans_by_type": dict(sorted(by_type.items())),
    }
