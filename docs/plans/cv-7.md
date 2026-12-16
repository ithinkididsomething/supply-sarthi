# CV-7 Plan — Fruit & Ripeness Baseline Classifier

## Scope
- Identify 5 demo fruits (`banana`, `apple`, `tomato`, `mango`, `orange`) and ripeness (`unripe`, `ripe`, `overripe`, `spoiled`, `unknown`) behind a pluggable `FruitRipenessModel` protocol.
- Map `(fruit, ripeness)` to an **estimated** shelf life in days and `estimated_expiry_date`.
- Strictly enforce `CV-D15`: `is_estimate: true`, explicit `estimate_notice`, confidence capped at `0.82` (`< 0.85`), never overwrites real `batches.expiry_date`.

## Design Decisions
- Baseline implementation: `HeuristicFruitRipenessModel` (`hsv_baseline_heuristic`) using HSV color histograms and dark-spot ratio — zero fake claims of neural accuracy.
- Designed behind `FruitRipenessModel` so a trained PyTorch/ONNX model running on the laptop RTX 5050 GPU can drop in during CV-9 once real labelled fruit photos are collected (kept out of git).

## Acceptance Criteria
- Unit tests cover fruit detection, ripeness ordering, shelf-life estimation, confidence cap `< 0.85`, and `is_estimate: true`.
- Frontend `CvCapturePage` displays a prominent amber `ESTIMATE` badge and notice.
