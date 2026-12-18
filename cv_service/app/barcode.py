"""Multi-pass 1D & 2D barcode decoder (CV-2R) using Pillow EXIF, OpenCV, and zxing-cpp.

Explicitly targets packaged-item symbologies verified against zxing-cpp 3.2.2:
  - 1D: EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF, Code 93
  - 2D: QR Code, Data Matrix, PDF417, Aztec

Pipeline stages (stops once time budget is exhausted or full sweep finishes;
returns ALL distinct `(format, text)` symbols found across passes):
  - Normalise: magic-byte MIME fallback, EXIF orientation, white alpha composite,
    cap extreme photos (`max_dim > 2500 px`).
  - Pass 0 (`raw_original`): original frame w/ `try_rotate`, `try_downscale`, `try_invert`.
  - Pass 1 (`grayscale_upscale`): padded grayscale + x2/x3/x4 cubic upscale for small images
    (measured: sample 290x179 Code 128 required >=3x upscale).
  - Pass 2 (`contrast_binarizers`): GlobalHistogram, CLAHE, unsharp mask, adaptive threshold,
    Otsu FixedThreshold, `try_denoise`.
  - Pass 3 (`roi_search`): morphological gradient 1D candidates + overlapping 2D tiles
    for cluttered/multi-symbol labels, each decoded upscaled.

Confidence note: zxing-cpp emits no calibrated probability; scores reflect the
documented stage heuristic (upscale-only recoveries stay `< 0.85` for human review).
"""

import logging
import time
from io import BytesIO
from typing import Literal

import cv2
import numpy as np
import zxingcpp
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field

from app.barcode_utils import (
    Gs1Fields,
    generate_lookup_variants,
    normalize_barcode_text,
    parse_gs1,
    validate_ean_upc_check_digit,
)
from app.errors import CvServiceError

logger = logging.getLogger(__name__)

ALLOWED_IMAGE_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024
DEFAULT_TIME_BUDGET_MS = 1500
MAX_NORM_DIMENSION_PX = 2500

# Explicit 1D + 2D format lists (verified against installed zxing-cpp 3.2.2)
LINEAR_1D_FORMAT_ENUMS: tuple[zxingcpp.BarcodeFormat, ...] = (
    zxingcpp.BarcodeFormat.EAN13,
    zxingcpp.BarcodeFormat.EAN8,
    zxingcpp.BarcodeFormat.UPCA,
    zxingcpp.BarcodeFormat.UPCE,
    zxingcpp.BarcodeFormat.Code128,
    zxingcpp.BarcodeFormat.Code39,
    zxingcpp.BarcodeFormat.ITF,
    zxingcpp.BarcodeFormat.Code93,
)
MATRIX_2D_FORMAT_ENUMS: tuple[zxingcpp.BarcodeFormat, ...] = (
    zxingcpp.BarcodeFormat.QRCode,
    zxingcpp.BarcodeFormat.DataMatrix,
    zxingcpp.BarcodeFormat.PDF417,
    zxingcpp.BarcodeFormat.Aztec,
)
REQUIRED_BARCODE_FORMATS = zxingcpp.BarcodeFormats(
    [*LINEAR_1D_FORMAT_ENUMS, *MATRIX_2D_FORMAT_ENUMS]
)

REQUIRED_FORMAT_NAMES: tuple[str, ...] = (
    "EAN13",
    "EAN8",
    "UPCA",
    "UPCE",
    "Code128",
    "Code39",
    "ITF",
    "Code93",
    "QRCode",
    "DataMatrix",
    "PDF417",
    "Aztec",
)

FailureReason = Literal[
    "too_small",
    "too_blurry",
    "too_dark",
    "time_budget_exceeded",
    "no_barcode_found",
]


class SymbolBox(BaseModel):
    """Axis-aligned bounding box in original (normalized) image pixel coordinates."""

    x: int
    y: int
    width: int
    height: int


class BarcodeCandidate(BaseModel):
    """Decoded 1D or 2D barcode symbol with stage, confidence, check digit, and GS1 info."""

    value: str = Field(min_length=1)
    text: str = Field(min_length=1)
    format: str
    confidence: float = Field(ge=0.0, le=1.0)
    preprocessing_pass: str
    stage: str
    position: SymbolBox | None = None
    content_type: str | None = None
    symbology_identifier: str | None = None
    check_digit_valid: bool | None = None
    lookup_variants: list[str] = Field(default_factory=list)
    gs1: Gs1Fields | None = None


class DecodeOutcome(BaseModel):
    """Complete result from `decode_barcodes_detailed` including diagnostics."""

    symbols: list[BarcodeCandidate] = Field(default_factory=list)
    failure_reason: FailureReason | None = None
    elapsed_ms: float = 0.0
    image_width: int = 0
    image_height: int = 0
    stages_run: list[str] = Field(default_factory=list)


def _sniff_image_mime(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_image_upload(
    content_type: str | None,
    data: bytes,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> str:
    """Validate uploaded image MIME type (with magic-byte fallback) and size."""
    if not data:
        raise CvServiceError("validation", "Uploaded image is empty.", status_code=400)
    if len(data) > max_bytes:
        raise CvServiceError(
            "validation",
            "Uploaded image exceeds the maximum allowed size (10 MB).",
            status_code=400,
        )

    normalized = (content_type or "").split(";")[0].strip().lower()
    ext = ALLOWED_IMAGE_TYPES.get(normalized)
    if ext is None:
        if normalized in ("", "application/octet-stream"):
            sniffed = _sniff_image_mime(data)
            ext = ALLOWED_IMAGE_TYPES.get(sniffed) if sniffed else None
        if ext is None:
            raise CvServiceError(
                "validation",
                "Unsupported image type. Use JPEG, PNG, or WebP.",
                status_code=400,
            )
    return ext


def _load_oriented_bgr(data: bytes) -> np.ndarray:
    """Decode bytes with EXIF orientation applied and alpha composited onto white."""
    try:
        with Image.open(BytesIO(data)) as raw_img:
            oriented = ImageOps.exif_transpose(raw_img)
            if oriented.mode in ("RGBA", "LA") or (
                oriented.mode == "P" and "transparency" in oriented.info
            ):
                rgba = oriented.convert("RGBA")
                bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
                rgb = Image.alpha_composite(bg, rgba).convert("RGB")
            else:
                rgb = oriented.convert("RGB")
            return cv2.cvtColor(np.asarray(rgb, dtype=np.uint8), cv2.COLOR_RGB2BGR)
    except (UnidentifiedImageError, OSError, ValueError):
        buffer = np.frombuffer(data, dtype=np.uint8)
        image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
        if image is None or image.size == 0:
            raise CvServiceError(
                "validation",
                "Could not decode image bytes. Ensure the file is a valid image.",
                status_code=400,
            ) from None
        return image


def _unsharp(gray: np.ndarray) -> np.ndarray:
    blurred = cv2.GaussianBlur(gray, (0, 0), sigmaX=1.2)
    return cv2.addWeighted(gray, 1.65, blurred, -0.65, 0)


def _pad_quiet_zone(gray: np.ndarray, pad_px: int = 24) -> np.ndarray:
    return cv2.copyMakeBorder(gray, pad_px, pad_px, pad_px, pad_px, cv2.BORDER_CONSTANT, value=255)


def _position_to_box(
    pos: zxingcpp.Position | None,
    *,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    offset_x: int = 0,
    offset_y: int = 0,
) -> SymbolBox | None:
    if pos is None:
        return None
    pts = [pos.top_left, pos.top_right, pos.bottom_right, pos.bottom_left]
    xs = [p.x * scale_x + offset_x for p in pts]
    ys = [p.y * scale_y + offset_y for p in pts]
    x0 = max(0, int(round(min(xs))))
    y0 = max(0, int(round(min(ys))))
    x1 = max(x0, int(round(max(xs))))
    y1 = max(y0, int(round(max(ys))))
    return SymbolBox(x=x0, y=y0, width=x1 - x0, height=y1 - y0)


def _read_zxing(
    frame: np.ndarray,
    *,
    binarizer: zxingcpp.Binarizer = zxingcpp.Binarizer.LocalAverage,
    try_denoise: bool = False,
) -> list[zxingcpp.Barcode]:
    try:
        return zxingcpp.read_barcodes(
            frame,
            formats=REQUIRED_BARCODE_FORMATS,
            try_rotate=True,
            try_downscale=True,
            try_invert=True,
            try_denoise=try_denoise,
            binarizer=binarizer,
        )
    except ValueError as exc:
        # zxing-cpp 3.2.2 can throw ValueError (e.g. "Codeword length exceeds field maximum")
        # on partial/cropped PDF417 or noisy tiles; degrade cleanly instead of HTTP 500.
        logger.debug("zxing read_barcodes skipped stage error=%s shape=%s", exc, frame.shape)
        return []


def _diagnose_failure(gray: np.ndarray, timed_out: bool) -> FailureReason:
    if timed_out:
        return "time_budget_exceeded"
    h, w = gray.shape[:2]
    if min(h, w) < 64:
        return "too_small"
    mean_luma = float(np.mean(gray))
    if mean_luma < 45.0:
        return "too_dark"
    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if lap_var < 25.0:
        return "too_blurry"
    return "no_barcode_found"


def _find_1d_roi_boxes(gray: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Locate candidate high-gradient horizontal/vertical barcode regions."""
    h, w = gray.shape[:2]
    grad_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    grad = cv2.convertScaleAbs(cv2.subtract(np.abs(grad_x), np.abs(grad_y)))
    blurred = cv2.blur(grad, (5, 5))
    _, thresh = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(11, w // 25), max(3, h // 45)))
    closed = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)
    closed = cv2.erode(closed, None, iterations=1)
    closed = cv2.dilate(closed, None, iterations=2)

    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boxes: list[tuple[int, int, int, int]] = []
    for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:6]:
        x, y, bw, bh = cv2.boundingRect(cnt)
        if bw < 28 or bh < 14 or (bw * bh) < (w * h * 0.005):
            continue
        pad_x = max(10, bw // 8)
        pad_y = max(8, bh // 5)
        x0 = max(0, x - pad_x)
        y0 = max(0, y - pad_y)
        x1 = min(w, x + bw + pad_x)
        y1 = min(h, y + bh + pad_y)
        boxes.append((x0, y0, x1 - x0, y1 - y0))
    return boxes


def _overlapping_tiles(gray: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Generate 2x2 overlapping tiles for multi-symbol or cluttered images."""
    h, w = gray.shape[:2]
    tw = int(w * 0.6)
    th = int(h * 0.6)
    if tw < 48 or th < 48:
        return []
    xs = [0, max(0, w - tw)]
    ys = [0, max(0, h - th)]
    return [(x, y, tw, th) for y in ys for x in xs]


def decode_barcodes_detailed(
    data: bytes,
    content_type: str | None,
    *,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
    time_budget_ms: int = DEFAULT_TIME_BUDGET_MS,
) -> DecodeOutcome:
    """Decode all 1D/2D barcodes with multi-pass pipeline, time budget, and diagnostics."""
    t0 = time.perf_counter()
    deadline = t0 + (max(100, time_budget_ms) / 1000.0)

    validate_image_upload(content_type, data, max_bytes=max_bytes)
    raw_bgr = _load_oriented_bgr(data)
    orig_h, orig_w = raw_bgr.shape[:2]

    norm_scale = 1.0
    if max(orig_h, orig_w) > MAX_NORM_DIMENSION_PX:
        norm_scale = MAX_NORM_DIMENSION_PX / float(max(orig_h, orig_w))
        image = cv2.resize(
            raw_bgr, None, fx=norm_scale, fy=norm_scale, interpolation=cv2.INTER_AREA
        )
    else:
        image = raw_bgr

    h, w = image.shape[:2]
    max_dim = max(h, w)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    padded_gray = _pad_quiet_zone(gray, pad_px=24)

    best: dict[tuple[str, str], BarcodeCandidate] = {}
    stages_run: list[str] = []
    timed_out = False

    def _within_budget() -> bool:
        nonlocal timed_out
        if time.perf_counter() >= deadline:
            timed_out = True
            return False
        return True

    def _record(
        items: list[zxingcpp.Barcode],
        stage: str,
        confidence: float,
        *,
        sx: float = 1.0,
        sy: float = 1.0,
        ox: int = 0,
        oy: int = 0,
    ) -> None:
        for item in items:
            raw_text = item.text or ""
            cleaned = normalize_barcode_text(raw_text)
            if not cleaned:
                continue
            fmt = getattr(item.format, "name", None) or str(item.format)
            ct_name = getattr(item.content_type, "name", None)
            sym_id = getattr(item, "symbology_identifier", None) or None
            key = (cleaned, fmt)
            existing = best.get(key)
            if existing is None or confidence > existing.confidence:
                gs1 = parse_gs1(raw_text, content_type=ct_name, symbology_identifier=sym_id)
                variants = generate_lookup_variants(cleaned, fmt)
                if gs1 and gs1.gtin:
                    for v in generate_lookup_variants(gs1.gtin, "GTIN14"):
                        if v not in variants:
                            variants.append(v)
                best[key] = BarcodeCandidate(
                    value=cleaned,
                    text=cleaned,
                    format=fmt,
                    confidence=confidence,
                    preprocessing_pass=stage,
                    stage=stage,
                    position=_position_to_box(
                        item.position,
                        scale_x=sx / norm_scale,
                        scale_y=sy / norm_scale,
                        offset_x=int(round(ox / norm_scale)),
                        offset_y=int(round(oy / norm_scale)),
                    ),
                    content_type=ct_name,
                    symbology_identifier=sym_id,
                    check_digit_valid=validate_ean_upc_check_digit(cleaned, fmt),
                    lookup_variants=variants,
                    gs1=gs1,
                )

    def _run_stage(
        stage: str,
        frame: np.ndarray,
        confidence: float,
        *,
        binarizer: zxingcpp.Binarizer = zxingcpp.Binarizer.LocalAverage,
        try_denoise: bool = False,
        sx: float = 1.0,
        sy: float = 1.0,
        ox: int = 0,
        oy: int = 0,
    ) -> None:
        if not _within_budget():
            return
        stages_run.append(stage)
        hits = _read_zxing(frame, binarizer=binarizer, try_denoise=try_denoise)
        _record(hits, stage, confidence, sx=sx, sy=sy, ox=ox, oy=oy)

    # Pass 0: raw original (with rotation, downscale, inversion)
    _run_stage("pass0_raw", image, 0.96, binarizer=zxingcpp.Binarizer.LocalAverage)

    # Pass 1: quiet-zone grayscale + multi-scale upscaling for small/thin 1D codes
    _run_stage(
        "pass1_padded_gray",
        padded_gray,
        0.94,
        binarizer=zxingcpp.Binarizer.LocalAverage,
        ox=-24,
        oy=-24,
    )
    if max_dim > 1600:
        d_scale = 1280.0 / float(max_dim)
        down = cv2.resize(padded_gray, None, fx=d_scale, fy=d_scale, interpolation=cv2.INTER_AREA)
        _run_stage(
            "pass1_downscale_1280",
            down,
            0.91,
            sx=1.0 / d_scale,
            sy=1.0 / d_scale,
            ox=-24,
            oy=-24,
        )

    for factor, conf in ((2.0, 0.84), (3.0, 0.82), (4.0, 0.80)):
        if max_dim * factor > 2400:
            continue
        up = cv2.resize(padded_gray, None, fx=factor, fy=factor, interpolation=cv2.INTER_CUBIC)
        _run_stage(
            f"pass1_upscale_{int(factor)}x",
            up,
            conf,
            binarizer=zxingcpp.Binarizer.LocalAverage,
            sx=1.0 / factor,
            sy=1.0 / factor,
            ox=-24,
            oy=-24,
        )

    # Pass 2: contrast, noise, and alternate binarizers
    _run_stage(
        "pass2_global_hist",
        padded_gray,
        0.92,
        binarizer=zxingcpp.Binarizer.GlobalHistogram,
        try_denoise=True,
        ox=-24,
        oy=-24,
    )
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(padded_gray)
    _run_stage(
        "pass2_clahe",
        clahe,
        0.90,
        binarizer=zxingcpp.Binarizer.LocalAverage,
        try_denoise=True,
        ox=-24,
        oy=-24,
    )
    unsharp = _unsharp(padded_gray)
    _run_stage(
        "pass2_unsharp",
        unsharp,
        0.88,
        binarizer=zxingcpp.Binarizer.LocalAverage,
        ox=-24,
        oy=-24,
    )
    if _within_budget():
        adaptive = cv2.adaptiveThreshold(
            padded_gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 9
        )
        _run_stage(
            "pass2_adaptive",
            adaptive,
            0.86,
            binarizer=zxingcpp.Binarizer.FixedThreshold,
            ox=-24,
            oy=-24,
        )
    if not best and _within_budget():
        _, otsu = cv2.threshold(padded_gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
        _run_stage(
            "pass2_otsu",
            otsu,
            0.84,
            binarizer=zxingcpp.Binarizer.FixedThreshold,
            ox=-24,
            oy=-24,
        )

    # Pass 3: ROI search (gradient 1D boxes + overlapping 2x2 tiles for cluttered images)
    if _within_budget() and (not best or max_dim < 1200):
        for idx, (rx, ry, rw, rh) in enumerate(_find_1d_roi_boxes(gray)):
            if not _within_budget():
                break
            roi = _pad_quiet_zone(gray[ry : ry + rh, rx : rx + rw], pad_px=16)
            roi_scale = min(3.0, max(1.0, 600.0 / float(max(rw, rh))))
            roi_up = (
                cv2.resize(roi, None, fx=roi_scale, fy=roi_scale, interpolation=cv2.INTER_CUBIC)
                if roi_scale > 1.05
                else roi
            )
            _run_stage(
                f"pass3_roi1d_{idx}",
                roi_up,
                0.83,
                binarizer=zxingcpp.Binarizer.GlobalHistogram,
                try_denoise=True,
                sx=1.0 / roi_scale,
                sy=1.0 / roi_scale,
                ox=rx - 16,
                oy=ry - 16,
            )

    if not best and _within_budget():
        for idx, (tx, ty, tw, th) in enumerate(_overlapping_tiles(gray)):
            if not _within_budget():
                break
            tile = _pad_quiet_zone(gray[ty : ty + th, tx : tx + tw], pad_px=16)
            t_scale = 2.0 if max(tw, th) < 900 else 1.0
            tile_up = (
                cv2.resize(tile, None, fx=t_scale, fy=t_scale, interpolation=cv2.INTER_CUBIC)
                if t_scale > 1.0
                else tile
            )
            _run_stage(
                f"pass3_tile_{idx}",
                tile_up,
                0.82,
                binarizer=zxingcpp.Binarizer.LocalAverage,
                try_denoise=True,
                sx=1.0 / t_scale,
                sy=1.0 / t_scale,
                ox=tx - 16,
                oy=ty - 16,
            )

    symbols = sorted(best.values(), key=lambda c: (-c.confidence, c.format, c.text))
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    failure_reason: FailureReason | None = None if symbols else _diagnose_failure(gray, timed_out)

    logger.info(
        "barcode_decode size=%dx%d elapsed_ms=%.1f found=%d formats=%s stages=%d reason=%s",
        orig_w,
        orig_h,
        elapsed_ms,
        len(symbols),
        sorted({s.format for s in symbols}),
        len(stages_run),
        failure_reason,
    )
    return DecodeOutcome(
        symbols=symbols,
        failure_reason=failure_reason,
        elapsed_ms=elapsed_ms,
        image_width=orig_w,
        image_height=orig_h,
        stages_run=stages_run,
    )


def decode_barcode_bytes(
    data: bytes,
    content_type: str | None,
    *,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
    time_budget_ms: int = DEFAULT_TIME_BUDGET_MS,
) -> list[BarcodeCandidate]:
    """Convenience wrapper returning decoded barcode candidates."""
    return decode_barcodes_detailed(
        data,
        content_type,
        max_bytes=max_bytes,
        time_budget_ms=time_budget_ms,
    ).symbols
