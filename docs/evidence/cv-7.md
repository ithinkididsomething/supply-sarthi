# CV-7 Evidence — Fruit & Ripeness Baseline Classifier

## Status: AWAITING_REVIEW (baseline HSV heuristic; RTX 5050 GPU neural model deferred to CV-9)

## Implemented
- `cv_service/app/fruit_ripeness.py`: `FruitRipenessModel` protocol + `HeuristicFruitRipenessModel` (`hsv_baseline_heuristic`) for `banana`, `apple`, `tomato`, `mango`, `orange` and ripeness `unripe | ripe | overripe | spoiled | unknown`.
- Confidence capped at `0.82` (`< 0.85`), `is_estimate: true`, explicit `estimate_notice` (never overwrites real `batches.expiry_date` per `CV-D15`).
- `POST /v1/analyze` accepts `scan_type=fruit` and optional `fruit_hint`.
- `src/features/capture/CvCapturePage.tsx` displays amber `ESTIMATE` badge, `estimateNotice`, `modelLabel`, and shelf-life estimate days.

## Verification Output (`scripts/verify.sh`, 2026-12-16)
- `cv-pytest`: `tests\test_fruit_ripeness.py ...` (3/3 passed); total `78 passed, 1 warning in 3.35s`.
- `src/features/capture/CvCapturePage.test.tsx`: verifies `ESTIMATE` badge, `hsv_baseline_heuristic` label, and safe error alert rendering.

## Honest Limitations / Notes
- Baseline HSV heuristic is intentionally conservative and flagged `estimate_only` — **not a trained deep-learning classifier**. Real labelled fruit photos (kept outside public git) and RTX 5050 GPU training/ONNX export are planned for CV-9.
