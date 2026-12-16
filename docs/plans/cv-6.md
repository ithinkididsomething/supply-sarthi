# CV-6 Plan — Digital Scale Display Reader (Multi-Frame)

## Scope
- Decode 7-segment LCD (dark digits on light background) and LED (bright digits on dark background) scale displays from multiple camera frames using OpenCV.
- Aggregate readings across frames via consensus (`weight_kg`, `raw_text`, `agreed_frames`, `total_frames`, `agreement_ratio`, `confidence`).
- Normalize `g` readings to `kg` when `unit_hint="g"`.

## Design Decisions
- Border median luminance (`< 128`) automatically selects dark-background (LED) vs light-background (LCD) binarization first so inverted frames decode cleanly.
- Confidence rules: 1 frame capped at `0.78` (`< 0.85`, always flagged `single_scale_frame`), 2 agreeing frames `0.86`, 3+ frames with `>= 75%` agreement `0.94`.
- `POST /v1/analyze` accepts up to 10 `files` per request.

## Acceptance Criteria
- Synthetic LCD and LED 7-segment PNG tests pass exact numeric decode.
- Multi-frame consensus & single-frame review-flag tests pass.
- Frontend `CvCapturePage` allows multi-image capture/upload and prefills quantity from consensus `weight_kg`.
