"""Reproducible synthetic benchmark for CV-2R barcode decoder (12 symbologies).

Compares baseline single-pass zxing-cpp vs CV-2R multi-pass pipeline, checks
whether OpenCV's `cv2.barcode.BarcodeDetector` adds recall, and evaluates the
local gitignored sample image (`cv_service/local_samples/sample_4symbols.png`)
plus its 4 single-symbol crops if present.

Usage (from cv_service/):
    python eval/barcode_bench.py
"""

from __future__ import annotations

import math
import statistics
import sys
from io import BytesIO
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import zxingcpp
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.barcode import decode_barcodes_detailed  # noqa: E402

# Valid sample payloads per required symbology (check digits verified mathematically)
SYMBOLOGY_SAMPLES: dict[str, str] = {
    "EAN13": "8901234567890",
    "EAN8": "12345670",
    "UPCA": "036000291452",
    "UPCE": "04252614",
    "Code128": "12345678",
    "Code39": "CODE39AB",
    "ITF": "12345678",
    "Code93": "CODE93AB",
    "QRCode": "12345678",
    "DataMatrix": "12345678",
    "PDF417": "12345678",
    "Aztec": "12345678",
}

MILD_CONDITIONS = (
    "scale_0.5x",
    "rot_90",
    "rot_180",
    "rot_270",
    "rot_15deg",
    "jpeg_q30",
    "exif_rotated",
)
HARSH_CONDITIONS = (
    "scale_0.25x",
    "blur_mild",
    "perspective",
    "low_contrast",
    "noise",
    "glare",
    "embedded_12mp",
)


def _encode_png(bgr: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", bgr)
    if not ok:
        raise RuntimeError("PNG encode failed")
    return buf.tobytes()


def _encode_jpeg(bgr: np.ndarray, quality: int = 85, exif_orientation: int | None = None) -> bytes:
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    pil_img = Image.fromarray(rgb)
    out = BytesIO()
    if exif_orientation is not None:
        exif = pil_img.getexif()
        exif[274] = exif_orientation  # Orientation tag
        pil_img.save(out, format="JPEG", quality=quality, exif=exif.tobytes())
    else:
        pil_img.save(out, format="JPEG", quality=quality)
    return out.getvalue()


def _render_clean(fmt_name: str, value: str) -> np.ndarray:
    fmt = getattr(zxingcpp.BarcodeFormat, fmt_name)
    raw = np.asarray(
        zxingcpp.create_barcode(value, fmt).to_image(scale=4, add_quiet_zones=True),
        dtype=np.uint8,
    )
    bgr = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR) if raw.ndim == 2 else raw.copy()
    return cv2.copyMakeBorder(bgr, 24, 24, 24, 24, cv2.BORDER_CONSTANT, value=(255, 255, 255))


def _make_variant(clean: np.ndarray, cond: str) -> tuple[bytes, str]:
    h, w = clean.shape[:2]
    if cond == "clean":
        return _encode_png(clean), "image/png"
    if cond == "scale_0.5x":
        scaled = cv2.resize(clean, (max(40, w // 2), max(40, h // 2)), interpolation=cv2.INTER_AREA)
        return _encode_png(scaled), "image/png"
    if cond == "scale_0.25x":
        scaled = cv2.resize(clean, (max(28, w // 4), max(28, h // 4)), interpolation=cv2.INTER_AREA)
        return _encode_png(scaled), "image/png"
    if cond == "blur_mild":
        return _encode_png(cv2.GaussianBlur(clean, (5, 5), 1.1)), "image/png"
    if cond == "rot_90":
        return _encode_png(cv2.rotate(clean, cv2.ROTATE_90_CLOCKWISE)), "image/png"
    if cond == "rot_180":
        return _encode_png(cv2.rotate(clean, cv2.ROTATE_180)), "image/png"
    if cond == "rot_270":
        return _encode_png(cv2.rotate(clean, cv2.ROTATE_90_COUNTERCLOCKWISE)), "image/png"
    if cond == "rot_15deg":
        mat = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), 15.0, 1.0)
        rad = math.radians(15.0)
        nw = int(abs(w * math.cos(rad)) + abs(h * math.sin(rad))) + 20
        nh = int(abs(h * math.cos(rad)) + abs(w * math.sin(rad))) + 20
        mat[0, 2] += nw / 2.0 - w / 2.0
        mat[1, 2] += nh / 2.0 - h / 2.0
        rot = cv2.warpAffine(clean, mat, (nw, nh), borderValue=(255, 255, 255))
        return _encode_png(rot), "image/png"
    if cond == "perspective":
        src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
        pad = int(min(w, h) * 0.08)
        dst = np.float32(
            [
                [pad, pad // 2],
                [w - pad // 2, pad],
                [w - pad, h - pad // 2],
                [pad // 2, h - pad],
            ]
        )
        pmat = cv2.getPerspectiveTransform(src, dst)
        warped = cv2.warpPerspective(clean, pmat, (w, h), borderValue=(255, 255, 255))
        return _encode_png(warped), "image/png"
    if cond == "low_contrast":
        faded = np.clip(clean.astype(np.float32) * 0.45 + 115.0, 0, 255).astype(np.uint8)
        return _encode_png(faded), "image/png"
    if cond == "noise":
        rng = np.random.default_rng(42)
        raw_noisy = clean.astype(np.float32) + rng.normal(0, 18.0, clean.shape)
        noisy = np.clip(raw_noisy, 0, 255).astype(np.uint8)
        return _encode_png(noisy), "image/png"
    if cond == "glare":
        glared = clean.copy().astype(np.float32)
        yy, xx = np.ogrid[:h, :w]
        cx, cy = int(w * 0.72), int(h * 0.35)
        dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        mask = np.clip(1.0 - dist / (max(w, h) * 0.25), 0.0, 1.0)[..., None]
        glared = np.clip(glared + mask * 130.0, 0, 255).astype(np.uint8)
        return _encode_png(glared), "image/png"
    if cond == "jpeg_q30":
        return _encode_jpeg(clean, quality=30), "image/jpeg"
    if cond == "embedded_12mp":
        canvas = np.full((3000, 4000, 3), 235, dtype=np.uint8)
        ox, oy = 1750, 1300
        canvas[oy : oy + h, ox : ox + w] = clean
        return _encode_jpeg(canvas, quality=85), "image/jpeg"
    if cond == "exif_rotated":
        # Store pixels rotated 90 CCW and tag EXIF Orientation=6 (display 90 CW)
        stored = cv2.rotate(clean, cv2.ROTATE_90_COUNTERCLOCKWISE)
        return _encode_jpeg(stored, quality=90, exif_orientation=6), "image/jpeg"
    raise ValueError(f"Unknown condition: {cond}")


def _baseline_decode(data: bytes) -> set[tuple[str, str]]:
    """Mimic pre-CV-2R `barcode.py`: cv2.imdecode, single-pass raw early-exit."""
    arr = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return set()
    hits = zxingcpp.read_barcodes(img)
    return {(h.format.name, h.text.strip()) for h in hits if h.text.strip()}


def _probe_opencv_barcode(data: bytes) -> set[str]:
    try:
        detector = cv2.barcode.BarcodeDetector()
    except Exception:
        return set()
    arr = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return set()
    try:
        res = detector.detectAndDecode(img)
        decoded = res[0] if isinstance(res, tuple) and res else None
        if isinstance(decoded, str) and decoded.strip():
            return {decoded.strip()}
        if isinstance(decoded, (list, tuple)):
            return {str(d).strip() for d in decoded if str(d).strip()}
    except Exception:
        return set()
    return set()


def _matches_expected(hits: set[tuple[str, str]], fmt: str, val: str) -> bool:
    from app.barcode_utils import expand_upce_to_upca

    expected_set = {val}
    if fmt == "UPCE":
        upca = expand_upce_to_upca(val)
        if upca:
            expected_set.add(upca)
            expected_set.add(f"0{upca}")
    elif fmt == "UPCA":
        expected_set.add(f"0{val}")

    for hfmt, hval in hits:
        if hval in expected_set and (
            fmt.lower() in hfmt.lower()
            or hfmt.lower() in fmt.lower()
            or (fmt == "UPCA" and hfmt == "EAN13")
        ):
            return True
    return False


def main() -> None:
    conditions = ("clean", *MILD_CONDITIONS, *HARSH_CONDITIONS)
    base_clean = base_mild = base_harsh = 0
    new_clean = new_mild = new_harsh = 0
    n_clean = n_mild = n_harsh = 0
    cv2_extra_hits = 0
    latencies_ms: list[float] = []
    misses: list[tuple[str, str]] = []
    by_sym: dict[str, dict[str, Any]] = {}

    for fmt, val in SYMBOLOGY_SAMPLES.items():
        clean_img = _render_clean(fmt, val)
        sym_stats = {
            "clean": 0,
            "mild": 0,
            "harsh": 0,
            "mild_total": len(MILD_CONDITIONS),
            "harsh_total": len(HARSH_CONDITIONS),
        }
        for cond in conditions:
            data, ct = _make_variant(clean_img, cond)
            b_hits = _baseline_decode(data)
            b_ok = _matches_expected(b_hits, fmt, val)

            outcome = decode_barcodes_detailed(data, ct, time_budget_ms=1500)
            latencies_ms.append(outcome.elapsed_ms)
            n_hits = {(s.format, s.text) for s in outcome.symbols}
            n_ok = _matches_expected(n_hits, fmt, val)

            if not n_ok:
                misses.append((fmt, cond))
                cv_hits = _probe_opencv_barcode(data)
                if val in cv_hits:
                    cv2_extra_hits += 1

            if cond == "clean":
                n_clean += 1
                base_clean += int(b_ok)
                new_clean += int(n_ok)
                sym_stats["clean"] += int(n_ok)
            elif cond in MILD_CONDITIONS:
                n_mild += 1
                base_mild += int(b_ok)
                new_mild += int(n_ok)
                sym_stats["mild"] += int(n_ok)
            else:
                n_harsh += 1
                base_harsh += int(b_ok)
                new_harsh += int(n_ok)
                sym_stats["harsh"] += int(n_ok)
        by_sym[fmt] = sym_stats

    latencies_sorted = sorted(latencies_ms)
    avg_ms = statistics.mean(latencies_sorted)
    p95_ms = latencies_sorted[int(0.95 * (len(latencies_sorted) - 1))]

    print("=== SYNTHETIC MATRIX (12 SYMBOLOGIES x 15 CONDITIONS = 180 CASES) ===")
    print(
        f"Baseline Clean: {base_clean}/{n_clean} ({100 * base_clean / n_clean:.1f}%) "
        f"| CV-2R Clean: {new_clean}/{n_clean} ({100 * new_clean / n_clean:.1f}%)"
    )
    print(
        f"Baseline Mild : {base_mild}/{n_mild} ({100 * base_mild / n_mild:.1f}%) "
        f"| CV-2R Mild : {new_mild}/{n_mild} ({100 * new_mild / n_mild:.1f}%)"
    )
    print(
        f"Baseline Harsh: {base_harsh}/{n_harsh} ({100 * base_harsh / n_harsh:.1f}%) "
        f"| CV-2R Harsh: {new_harsh}/{n_harsh} ({100 * new_harsh / n_harsh:.1f}%)"
    )
    print(
        f"Latency: avg={avg_ms:.1f} ms, p95={p95_ms:.1f} ms "
        f"| cv2.barcode extra hits on misses: {cv2_extra_hits}"
    )
    print("\n--- Per-Symbology (CV-2R) ---")
    for fmt, st in by_sym.items():
        print(
            f"  {fmt:11s} | clean={st['clean']}/1 "
            f"| mild={st['mild']}/{st['mild_total']} "
            f"| harsh={st['harsh']}/{st['harsh_total']}"
        )
    print("\n--- Missed Cases (CV-2R) ---")
    for fmt, cond in misses:
        print(f"  MISS: {fmt} / {cond}")

    sample_path = Path("local_samples/sample_4symbols.png")
    if sample_path.exists():
        print("\n=== LOCAL SAMPLE (sample_4symbols.png) ===")
        raw = sample_path.read_bytes()
        b_sample = _baseline_decode(raw)
        print(f"Baseline full: {sorted(b_sample)}")
        out = decode_barcodes_detailed(raw, "image/png", time_budget_ms=1500)
        summary = [(s.format, s.text, s.stage, s.confidence) for s in out.symbols]
        print(f"CV-2R full ({out.elapsed_ms:.1f} ms, {len(out.stages_run)} stages): {summary}")
        img = cv2.imread(str(sample_path))
        crops = {
            "Code128_top_left": img[0:88, 22:192],
            "QRCode_top_right": img[0:84, 198:285],
            "DataMatrix_bottom_left": img[92:176, 22:112],
            "PDF417_bottom_right": img[90:176, 118:285],
        }
        for name, crop in crops.items():
            ok, enc = cv2.imencode(".png", crop)
            assert ok
            co = decode_barcodes_detailed(enc.tobytes(), "image/png", time_budget_ms=1500)
            crop_summary = [(s.format, s.text, s.stage) for s in co.symbols]
            print(f"  Crop {name:24s} ({co.elapsed_ms:.1f} ms): {crop_summary}")


if __name__ == "__main__":
    main()
