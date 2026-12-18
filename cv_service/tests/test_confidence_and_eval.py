"""Tests for CV-4 unified confidence gate, correction summary, and evaluation harness."""

from pathlib import Path

from app.confidence import compute_correction_summary, evaluate_confidence_gate
from app.evaluation import evaluate_jsonl_file, evaluate_records


def test_confidence_gate_enforces_0_85_and_extra_reasons() -> None:
    clean = evaluate_confidence_gate({"barcode": 0.96, "product_match": 1.0})
    assert clean.low_confidence_flag is False
    assert clean.flagged_fields == []
    assert clean.overall_confidence == 0.96

    flagged = evaluate_confidence_gate(
        {"barcode": 0.80, "product_match": 1.0},
        extra_reasons=["duplicate_barcode"],
    )
    assert flagged.low_confidence_flag is True
    assert flagged.flagged_fields == ["barcode"]
    assert "duplicate_barcode" in flagged.reasons
    assert "below_threshold:barcode" in flagged.reasons


def test_correction_summary_aggregates_honestly() -> None:
    summary = compute_correction_summary(
        [
            {"scan_type": "barcode", "low_confidence_flag": False, "user_corrections": {}},
            {
                "scan_type": "packaging",
                "low_confidence_flag": True,
                "user_corrections": {"batch_number": {"suggested": "B1", "confirmed": "B2"}},
            },
            {
                "scan_type": "barcode",
                "low_confidence_flag": True,
                "user_corrections": {
                    "barcode": {"suggested": "111", "confirmed": "222"},
                    "batch_number": {"suggested": "B3", "confirmed": "B4"},
                },
            },
        ]
    )

    assert summary["total_scans"] == 3
    assert summary["flagged_count"] == 2
    assert summary["corrected_scan_count"] == 2
    assert summary["corrections_by_field"] == {"barcode": 1, "batch_number": 2}
    assert summary["scans_by_type"] == {"barcode": 2, "packaging": 1}


def test_evaluation_harness_computes_accuracy_calibration_and_confusion(tmp_path: Path) -> None:
    records = [
        {
            "expected": {"barcode_format": "Code128", "expiry_status": "ok"},
            "predicted": {"barcode_format": "Code128", "expiry_status": "ok"},
            "confidences": {"barcode_format": 0.80, "expiry_status": 0.70},
        },
        {
            "expected": {"barcode_format": "Code128", "expiry_status": "expired"},
            "predicted": {"barcode_format": "Code128", "expiry_status": "ok"},
            "confidences": {"barcode_format": 0.80, "expiry_status": 0.70},
        },
    ]
    report = evaluate_records(records)
    assert report.total_samples == 2
    by_field = {m.field: m for m in report.fields}
    assert by_field["barcode_format"].exact_match_accuracy == 1.0
    assert by_field["expiry_status"].exact_match_accuracy == 0.5
    assert by_field["expiry_status"].calibration_gap == 0.2
    assert report.confusion_matrices["expiry_status"]["expired"]["ok"] == 1

    jsonl = tmp_path / "empty.jsonl"
    jsonl.write_text("", encoding="utf-8")
    assert evaluate_jsonl_file(jsonl).total_samples == 0
