# CV-6 Evidence — Digital Scale Display Reader (Multi-Frame)

## Status: AWAITING_REVIEW (synthetic 7-segment verification only; real scale photos deferred to CV-9)

## Implemented
- `cv_service/app/scale_reader.py`: OpenCV 7-segment LCD & LED reader with automatic border-median luminance background detection (`is_dark_bg`), multi-frame consensus (`1` frame capped at `0.78`, `2` agreeing `0.86`, `3+` w/ `>=75%` agreement `0.94`), and `g` → `kg` normalization.
- `POST /v1/analyze` accepts `scan_type=scale` with up to 10 `files` and `unit_hint` (`kg` | `g`).
- `src/features/capture/CvCapturePage.tsx`: multi-frame picker, `singleFrameHint`, `Frames agreed` readout, and auto-filled confirmation quantity from consensus `weight_kg`.

## Verification Output (`scripts/verify.sh`, 2026-12-16)
- `cv-pytest`: `tests\test_scale_reader.py ...` (3/3 passed on synthetic LCD & LED 7-segment PNGs, including `"2.500"` dark-background LED fix after initial `otsu_inv` issue); total `78 passed, 1 warning in 3.35s`.
- `CvCapturePage.test.tsx`: verifies Scale tab and `singleFrameHint` display.

## Honest Limitations / Notes
- Tested on synthetic clean 7-segment images only; glare, angled perspective, flicker, and non-7-segment dot-matrix scales require real photos in CV-9.
