"""Multi-frame seven-segment digital scale display reader (CV-6).

Reads LCD (dark-on-light) or LED (light-on-dark) 7-segment digits using OpenCV
connected-component analysis and geometric segment activation masks. Multiple
frames are aggregated by consensus to reject glare, flicker, and motion blur.
"""

import statistics
from typing import Literal

import cv2
import numpy as np
from pydantic import BaseModel, Field

from app.barcode import DEFAULT_MAX_UPLOAD_BYTES, validate_image_upload
from app.errors import CvServiceError

# Standard 7-segment bitmask: (top, top_left, top_right, middle, bot_left, bot_right, bottom)
_SEGMENT_MASKS: dict[tuple[int, ...], str] = {
    (1, 1, 1, 0, 1, 1, 1): "0",
    (0, 0, 1, 0, 0, 1, 0): "1",
    (1, 0, 1, 1, 1, 0, 1): "2",
    (1, 0, 1, 1, 0, 1, 1): "3",
    (0, 1, 1, 1, 0, 1, 0): "4",
    (1, 1, 0, 1, 0, 1, 1): "5",
    (1, 1, 0, 1, 1, 1, 1): "6",
    (1, 0, 1, 0, 0, 1, 0): "7",
    (1, 1, 1, 1, 1, 1, 1): "8",
    (1, 1, 1, 1, 0, 1, 1): "9",
}


class ScaleFrameReading(BaseModel):
    """Decoded weight candidate from a single camera frame."""

    frame_index: int
    raw_text: str | None = None
    weight_value: float | None = None
    weight_kg: float | None = None
    unit: Literal["kg", "g"] = "kg"
    mode: str | None = None


class ScaleConsensus(BaseModel):
    """Consensus weight across 1 or more scale display frames."""

    weight_kg: float | None = None
    raw_text: str | None = None
    unit: Literal["kg", "g"] = "kg"
    total_frames: int
    valid_frames: int
    agreed_frames: int
    agreement_ratio: float = Field(ge=0.0, le=1.0)
    confidence: float = Field(ge=0.0, le=1.0)
    frame_readings: list[ScaleFrameReading] = Field(default_factory=list)


def _classify_digit_roi(roi: np.ndarray) -> str | None:
    """Decode one binary digit ROI (white foreground=255 on black=0)."""
    h, w = roi.shape
    if h < 12 or w < 4:
        return None

    # Narrow strokes correspond to digit "1"
    if h / max(w, 1) > 2.35:
        fill = float(np.count_nonzero(roi)) / float(h * w)
        return "1" if fill > 0.35 else None

    t_y = max(2, int(h * 0.16))
    t_x = max(2, int(w * 0.24))
    mid_y0 = max(t_y, int(h * 0.42))
    mid_y1 = min(h - t_y, max(mid_y0 + 2, int(h * 0.58)))

    segments = (
        roi[0:t_y, t_x : w - t_x],  # top
        roi[t_y:mid_y0, 0:t_x],  # top_left
        roi[t_y:mid_y0, w - t_x : w],  # top_right
        roi[mid_y0:mid_y1, t_x : w - t_x],  # middle
        roi[mid_y1 : h - t_y, 0:t_x],  # bot_left
        roi[mid_y1 : h - t_y, w - t_x : w],  # bot_right
        roi[h - t_y : h, t_x : w - t_x],  # bottom
    )

    bits: list[int] = []
    for seg in segments:
        if seg.size == 0:
            bits.append(0)
            continue
        bits.append(1 if (float(np.count_nonzero(seg)) / float(seg.size)) >= 0.42 else 0)

    return _SEGMENT_MASKS.get(tuple(bits))


def _merge_digit_boxes(
    boxes: list[tuple[int, int, int, int]],
    img_h: int,
) -> tuple[list[tuple[int, int, int, int]], list[tuple[int, int, int, int]]]:
    """Separate decimal dots from digit boxes and merge split segments by x-overlap."""
    dots: list[tuple[int, int, int, int]] = []
    raw_parts: list[tuple[int, int, int, int]] = []

    for x, y, w, h in boxes:
        if w * h < 12 or w > img_h * 0.9:
            continue
        # Tiny square-ish blob near lower half -> decimal point
        if h <= img_h * 0.22 and w <= img_h * 0.22 and (y + h) >= img_h * 0.45:
            dots.append((x, y, w, h))
            continue
        raw_parts.append((x, y, w, h))

    if not raw_parts:
        return [], dots

    # Group horizontally overlapping vertical segment pieces into full digit boxes
    raw_parts.sort(key=lambda b: b[0])
    merged: list[list[int]] = []
    for x, y, w, h in raw_parts:
        if not merged:
            merged.append([x, y, x + w, y + h])
            continue
        prev = merged[-1]
        prev_w = prev[2] - prev[0]
        overlap = min(prev[2], x + w) - max(prev[0], x)
        # Only merge if significant horizontal overlap (handles disconnected 7-seg bars)
        if overlap > 0 and overlap >= min(prev_w, w) * 0.35:
            prev[0] = min(prev[0], x)
            prev[1] = min(prev[1], y)
            prev[2] = max(prev[2], x + w)
            prev[3] = max(prev[3], y + h)
        else:
            merged.append([x, y, x + w, y + h])

    digit_boxes = [
        (x0, y0, x1 - x0, y1 - y0) for x0, y0, x1, y1 in merged if (y1 - y0) >= img_h * 0.25
    ]
    return digit_boxes, dots


def _read_digits_from_binary(binary: np.ndarray) -> str | None:
    """Decode a full number string (e.g. `1.250`) from white-on-black binary frame."""
    h, w = binary.shape
    num_labels, _labels, stats, _centroids = cv2.connectedComponentsWithStats(binary)
    boxes: list[tuple[int, int, int, int]] = []
    for label_idx in range(1, num_labels):
        bx = int(stats[label_idx, cv2.CC_STAT_LEFT])
        by = int(stats[label_idx, cv2.CC_STAT_TOP])
        bw = int(stats[label_idx, cv2.CC_STAT_WIDTH])
        bh = int(stats[label_idx, cv2.CC_STAT_HEIGHT])
        area = int(stats[label_idx, cv2.CC_STAT_AREA])
        # Drop full-frame borders or noise specks
        if area < 10 or bw >= w * 0.92 or bh >= h * 0.92:
            continue
        boxes.append((bx, by, bw, bh))

    digit_boxes, dots = _merge_digit_boxes(boxes, h)
    if not digit_boxes:
        return None

    # Keep consistent-height digit row
    max_h = max(b[3] for b in digit_boxes)
    digit_boxes = [b for b in digit_boxes if b[3] >= max_h * 0.65]
    if not digit_boxes:
        return None

    # Estimate digit center baseline to confirm decimal dot vertical placement
    max_bottom = max(b[1] + b[3] for b in digit_boxes)
    valid_dots = [
        d for d in dots if abs((d[1] + d[3]) - max_bottom) <= max_h * 0.28 and d[3] <= max_h * 0.35
    ]

    tokens: list[tuple[int, str]] = []
    for dx, dy, dw, dh in digit_boxes:
        roi = binary[dy : dy + dh, dx : dx + dw]
        digit = _classify_digit_roi(roi)
        if digit is None:
            return None
        tokens.append((dx, digit))

    for dot_x, _dot_y, _dot_w, _dot_h in valid_dots:
        tokens.append((dot_x, "."))

    tokens.sort(key=lambda t: t[0])
    text = "".join(tok for _x, tok in tokens)
    if text.count(".") > 1 or text in ("", "."):
        return None
    try:
        value = float(text)
    except ValueError:
        return None
    if value < 0 or value > 9999.999:
        return None
    return text


def read_scale_frame(
    data: bytes,
    content_type: str | None,
    *,
    frame_index: int = 0,
    unit_hint: Literal["kg", "g"] = "kg",
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> ScaleFrameReading:
    """Attempt to read a numeric weight from one digital scale display frame."""
    validate_image_upload(content_type, data, max_bytes=max_bytes)
    buffer = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise CvServiceError(
            "validation",
            "Could not decode scale image frame.",
            status_code=400,
        )

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (3, 3), 0)

    border_pixels = np.concatenate([gray[0, :], gray[-1, :], gray[:, 0], gray[:, -1]])
    is_dark_bg = float(np.median(border_pixels)) < 128.0

    _, otsu_inv = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    _, otsu_fwd = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adaptive_inv = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 25, 10
    )
    adaptive_fwd = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 25, -10
    )

    candidates = (
        (
            ("light_on_dark_otsu", otsu_fwd),
            ("light_on_dark_adaptive", adaptive_fwd),
            ("dark_on_light_otsu", otsu_inv),
        )
        if is_dark_bg
        else (
            ("dark_on_light_otsu", otsu_inv),
            ("dark_on_light_adaptive", adaptive_inv),
            ("light_on_dark_otsu", otsu_fwd),
        )
    )

    for mode_name, binary in candidates:
        text = _read_digits_from_binary(binary)
        if text is not None:
            val = float(text)
            weight_kg = round(val / 1000.0, 4) if unit_hint == "g" else round(val, 4)
            return ScaleFrameReading(
                frame_index=frame_index,
                raw_text=text,
                weight_value=val,
                weight_kg=weight_kg,
                unit=unit_hint,
                mode=mode_name,
            )

    return ScaleFrameReading(frame_index=frame_index, unit=unit_hint)


def aggregate_scale_readings(
    readings: list[ScaleFrameReading],
    *,
    unit_hint: Literal["kg", "g"] = "kg",
    tolerance_kg: float = 0.005,
) -> ScaleConsensus:
    """Aggregate multiple scale frame readings into one consensus weight + confidence."""
    valid = [r for r in readings if r.weight_kg is not None]
    total = len(readings)
    if not valid:
        return ScaleConsensus(
            unit=unit_hint,
            total_frames=total,
            valid_frames=0,
            agreed_frames=0,
            agreement_ratio=0.0,
            confidence=0.0,
            frame_readings=readings,
        )

    best_cluster: list[ScaleFrameReading] = []
    for candidate in valid:
        assert candidate.weight_kg is not None
        cluster = [
            other
            for other in valid
            if other.weight_kg is not None
            and abs(other.weight_kg - candidate.weight_kg) <= tolerance_kg
        ]
        if len(cluster) > len(best_cluster):
            best_cluster = cluster

    agreed = len(best_cluster)
    ratio = round(agreed / max(total, 1), 4)
    winner_kg = round(
        statistics.median(r.weight_kg for r in best_cluster if r.weight_kg is not None), 4
    )
    raw_text = next((r.raw_text for r in best_cluster if r.raw_text), None)

    if agreed == 1:
        # Single frame capped below 0.85 to encourage multi-frame burst capture
        confidence = 0.78
    elif agreed == 2 and ratio >= 0.66:
        confidence = 0.86
    elif agreed >= 3 and ratio >= 0.75:
        confidence = 0.94
    elif ratio >= 0.5:
        confidence = 0.74
    else:
        confidence = 0.45

    return ScaleConsensus(
        weight_kg=winner_kg,
        raw_text=raw_text,
        unit=unit_hint,
        total_frames=total,
        valid_frames=len(valid),
        agreed_frames=agreed,
        agreement_ratio=ratio,
        confidence=confidence,
        frame_readings=readings,
    )
