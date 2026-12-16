# CV-4 Evidence — Confidence Gate, Corrections Logging & Evaluation Harness

## Status: AWAITING_REVIEW

## Implemented
- `cv_service/app/confidence.py` (`evaluate_confidence_gate` with single threshold `0.85`, `compute_correction_summary`).
- `cv_service/app/evaluation.py` + `cv_service/scripts/evaluate_cv.py` (offline JSONL exact-match accuracy, mean confidence, calibration gap, confusion matrices).
- `POST /v1/scans/{scan_id}/confirm` logs `suggested` vs `confirmed` diffs in `cv_scans.user_corrections` across all 4 scan modes.
- `GET /v1/scans` and `GET /v1/metrics/corrections` exposed with JWT/RLS scoping.
- `src/features/capture/CvCapturePage.tsx` displays `ConfidenceGate` badge, `gateReasons` chips, `Recent Scans & Corrections` summary card.

## Verification Output (`scripts/verify.sh`, 2026-12-16)
- `cv-pytest`: `tests\test_confidence_and_eval.py ...` (3/3 passed) and `tests\test_analyze_and_confirm.py ........` (8/8 passed); total `78 passed, 1 warning in 3.35s`.
- `src/features/capture/CvCapturePage.test.tsx`: 3/3 passed (verifies barcode correction logging to `confirmCvScan` and `Needs Review` gating).

## Honest Limitations / Notes
- Evaluation harness is implemented and tested on synthetic fixtures; **no real-world accuracy percentage is claimed yet** until real labelled photos are evaluated in CV-9.
