"""Tests for multi-pass barcode decoding and upload validation."""

import pytest

from app.barcode import decode_barcode_bytes, validate_image_upload
from app.errors import CvServiceError
from tests.fixtures_barcode import (
    make_barcode_png,
    make_blank_png,
    make_composite_1d_2d_png,
    make_ean13_png,
)


def test_decode_clean_synthetic_ean13_png() -> None:
    png = make_ean13_png("8901234567890")
    candidates = decode_barcode_bytes(png, "image/png")

    assert len(candidates) == 1
    assert candidates[0].value == "8901234567890"
    assert "EAN" in candidates[0].format.upper()
    assert candidates[0].confidence >= 0.85


@pytest.mark.parametrize("fmt_name", ["Code128", "QRCode", "DataMatrix", "PDF417"])
def test_decode_all_1d_and_2d_symbologies(fmt_name: str) -> None:
    png = make_barcode_png("12345678", fmt_name)
    candidates = decode_barcode_bytes(png, "image/png")

    assert any(c.value == "12345678" and fmt_name.lower() in c.format.lower() for c in candidates)


def test_decode_composite_1d_and_2d_image_finds_all_four() -> None:
    png = make_composite_1d_2d_png("12345678")
    candidates = decode_barcode_bytes(png, "image/png")
    formats = {c.format for c in candidates if c.value == "12345678"}

    assert {"Code128", "QRCode", "DataMatrix", "PDF417"}.issubset(formats)


def test_validate_image_upload_sniffs_magic_bytes_for_generic_mime() -> None:
    png = make_blank_png()
    assert validate_image_upload("application/octet-stream", png) == ".png"
    assert validate_image_upload("", png) == ".png"
    assert validate_image_upload("image/jpg", b"\xff\xd8\xff\xe0dummy") == ".jpg"


@pytest.mark.parametrize("angle", [90, 180, 270])
def test_decode_rotated_synthetic_ean13_png(angle: int) -> None:
    png = make_ean13_png("8901234567890", rotate_deg=angle)
    candidates = decode_barcode_bytes(png, "image/png")

    assert len(candidates) >= 1
    assert candidates[0].value == "8901234567890"


def test_decode_blank_image_returns_empty_list() -> None:
    assert decode_barcode_bytes(make_blank_png(), "image/png") == []


def test_validate_image_upload_rejects_bad_inputs() -> None:
    with pytest.raises(CvServiceError) as bad_type:
        validate_image_upload("text/plain", b"hello")
    assert bad_type.value.kind == "validation"

    with pytest.raises(CvServiceError) as empty_file:
        validate_image_upload("image/png", b"")
    assert empty_file.value.kind == "validation"

    with pytest.raises(CvServiceError) as too_big:
        validate_image_upload("image/png", b"x" * 1024, max_bytes=100)
    assert too_big.value.kind == "validation"


def test_decode_corrupt_image_bytes_raises_validation_error() -> None:
    with pytest.raises(CvServiceError) as exc_info:
        decode_barcode_bytes(b"not-a-real-png-file", "image/png")
    assert exc_info.value.kind == "validation"
