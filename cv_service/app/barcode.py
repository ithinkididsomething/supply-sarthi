"""Multi-pass barcode decoding using OpenCV (headless) and zxing-cpp.

Note on confidence scores: zxing-cpp does not emit calibrated probabilities, so
each returned `confidence` is a documented heuristic based on which
preprocessing pass succeeded:
  - original image: 0.96
  - CLAHE contrast-enhanced grayscale: 0.90
  - rotated 90/180/270 deg: 0.88
  - 2x upscale + sharpening: 0.80 (intentionally below 0.85 review threshold)
"""

import cv2
import numpy as np
import zxingcpp
from pydantic import BaseModel, Field

from app.errors import CvServiceError

ALLOWED_IMAGE_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # Matches cv-scans Storage bucket limit


class BarcodeCandidate(BaseModel):
    """Single decoded barcode candidate with heuristic confidence."""

    value: str = Field(min_length=1)
    format: str
    confidence: float = Field(ge=0.0, le=1.0)
    preprocessing_pass: str


def validate_image_upload(
    content_type: str | None,
    data: bytes,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> str:
    """Validate uploaded image MIME type and size; return a safe file extension."""
    normalized = (content_type or "").split(";")[0].strip().lower()
    ext = ALLOWED_IMAGE_TYPES.get(normalized)
    if ext is None:
        raise CvServiceError(
            "validation",
            "Unsupported image type. Use JPEG, PNG, or WebP.",
            status_code=400,
        )
    if not data:
        raise CvServiceError("validation", "Uploaded image is empty.", status_code=400)
    if len(data) > max_bytes:
        raise CvServiceError(
            "validation",
            "Uploaded image exceeds the maximum allowed size (10 MB).",
            status_code=400,
        )
    return ext


def _decode_frame(frame: np.ndarray) -> list[tuple[str, str]]:
    results = zxingcpp.read_barcodes(frame)
    decoded: list[tuple[str, str]] = []
    for item in results:
        value = (item.text or "").strip()
        if not value:
            continue
        fmt = getattr(item.format, "name", None) or str(item.format)
        decoded.append((value, fmt))
    return decoded


def decode_barcode_bytes(
    data: bytes,
    content_type: str | None,
    *,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> list[BarcodeCandidate]:
    """Decode one or more barcodes from raw image bytes using multi-pass preprocessing."""
    validate_image_upload(content_type, data, max_bytes=max_bytes)

    buffer = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise CvServiceError(
            "validation",
            "Could not decode image bytes. Ensure the file is a valid image.",
            status_code=400,
        )

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)

    upscaled = cv2.resize(gray, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]], dtype=np.float32)
    sharpened = cv2.filter2D(upscaled, -1, kernel)

    passes: list[tuple[str, np.ndarray, float]] = [
        ("original", image, 0.96),
        ("clahe_grayscale", clahe, 0.90),
        ("rotate_90", cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE), 0.88),
        ("rotate_180", cv2.rotate(image, cv2.ROTATE_180), 0.88),
        ("rotate_270", cv2.rotate(image, cv2.ROTATE_90_COUNTERCLOCKWISE), 0.88),
        ("upscale_2x_sharpen", sharpened, 0.80),
    ]

    best: dict[tuple[str, str], BarcodeCandidate] = {}
    for pass_name, frame, confidence in passes:
        for value, fmt in _decode_frame(frame):
            key = (value, fmt)
            existing = best.get(key)
            if existing is None or confidence > existing.confidence:
                best[key] = BarcodeCandidate(
                    value=value,
                    format=fmt,
                    confidence=confidence,
                    preprocessing_pass=pass_name,
                )
        # Fast exit once a clean high-confidence barcode is decoded on the original pass
        if pass_name == "original" and best:
            break

    return sorted(best.values(), key=lambda c: (-c.confidence, c.value))
