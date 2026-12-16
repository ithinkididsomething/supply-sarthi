"""Tests for CV-3 packaging OCR parser, barcode cross-check, and real RapidOCR smoke."""

import io
import json
from datetime import date
from typing import Any

import httpx
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from app.config import Settings
from app.main import create_app
from app.packaging_ocr import (
    OcrLine,
    RapidOcrEngine,
    cross_check_barcode_and_ocr,
    parse_packaging_fields,
    run_packaging_ocr,
)
from app.supabase_client import SupabaseClient

ORG_ID = "aaaaaaaa-0000-0000-0000-000000000001"
PROD_1 = "cccccccc-0000-0000-0000-000000000001"
FAKE_JWT = "jwt-sample-cv3-token"  # secretscan:allow fake test token


class _StubOcrEngine:
    def __init__(self, lines: list[OcrLine]) -> None:
        self._lines = lines

    def extract_lines(self, _image: Any) -> list[OcrLine]:
        return self._lines


def _render_synthetic_pack_png() -> bytes:
    img = Image.new("RGB", (680, 320), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("arial.ttf", 28)
    except OSError:
        font = ImageFont.load_default()
    lines = [
        "CLASSIC MASALA OATS",
        "NET WT 500 g",
        "BATCH NO: B2026X",
        "MFG: 01/12/2026",
        "EXP: 31/05/2027",
    ]
    y = 24
    for text in lines:
        draw.text((28, y), text, fill=(10, 10, 10), font=font)
        y += 54
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_parse_packaging_fields_extracts_all_fields() -> None:
    fields = parse_packaging_fields(
        [
            OcrLine(text="MRP Rs. 120.00", confidence=0.95),
            OcrLine(text="Classic Masala Oats", confidence=0.94),
            OcrLine(text="Net Wt. 500 g", confidence=0.92),
            OcrLine(text="Batch No: AB-402", confidence=0.91),
            OcrLine(text="MFG: 05/11/2026", confidence=0.90),
            OcrLine(text="EXP: 04/05/2027", confidence=0.93),
        ]
    )

    assert fields.product_name == "Classic Masala Oats"
    assert fields.net_weight is not None
    assert fields.net_weight.value == 500.0
    assert fields.net_weight.unit == "g"
    assert fields.net_weight.normalized_value == 0.5
    assert fields.net_weight.normalized_unit == "kg"
    assert fields.net_weight.warning == "pack_size_only_not_stock_quantity"
    assert fields.batch_number == "AB-402"
    assert fields.mfg_date == date(2026, 11, 5)
    assert fields.expiry_date == date(2027, 5, 4)
    assert fields.expiry_derived_from_best_before is False


def test_parse_best_before_relative_derives_expiry_capped_below_0_85() -> None:
    fields = parse_packaging_fields(
        [
            OcrLine(text="Fresh Filter Coffee", confidence=0.95),
            OcrLine(text="MFG: 15/01/2026", confidence=0.95),
            OcrLine(text="Best Before 6 Months from packaging", confidence=0.95),
        ]
    )

    assert fields.expiry_date == date(2026, 7, 15)
    assert fields.expiry_derived_from_best_before is True
    assert fields.field_confidences["expiry_date"] == 0.80


def test_cross_check_detects_match_and_mismatch() -> None:
    parsed = parse_packaging_fields([OcrLine(text="Tata Salt Iodized", confidence=0.92)])
    ok = cross_check_barcode_and_ocr(
        parsed, barcode_value="8901234567890", reference_name="Tata Salt 1kg"
    )
    assert ok.mismatch_warning is False
    assert ok.name_similarity is not None and ok.name_similarity >= 0.55

    bad = cross_check_barcode_and_ocr(
        parsed, barcode_value="8901234567890", reference_name="Mango Juice Bottle"
    )
    assert bad.mismatch_warning is True


def test_real_rapidocr_reads_synthetic_packaging_label() -> None:
    png = _render_synthetic_pack_png()
    fields = run_packaging_ocr(png, "image/png", RapidOcrEngine())

    joined = " ".join(line.text.upper() for line in fields.raw_lines)
    assert "OATS" in joined
    assert "500" in joined
    assert fields.net_weight is not None
    assert fields.batch_number is not None


def test_analyze_packaging_endpoint_flags_barcode_ocr_mismatch() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            return httpx.Response(
                200,
                json=[
                    {
                        "id": PROD_1,
                        "organization_id": ORG_ID,
                        "sku": "SKU-9",
                        "name": "Mango Juice 1L",
                        "category": "Beverage",
                        "unit_of_measurement": "bottle",
                        "barcode": "8901234567890",
                        "is_active": True,
                    }
                ],
            )
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/pack.png"})
        if request.url.path == "/rest/v1/cv_scans" and request.method == "POST":
            return httpx.Response(201, json=[json.loads(request.content)])
        return httpx.Response(404, json={})

    stub = _StubOcrEngine(
        [
            OcrLine(text="Tata Salt 1kg", confidence=0.95),
            OcrLine(text="Net Wt 1 kg", confidence=0.95),
            OcrLine(text="Batch No: TS-11", confidence=0.94),
        ]
    )
    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(sb_handler),
    )
    client = TestClient(create_app(Settings(_env_file=None), supabase_client=sb, ocr_engine=stub))

    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "packaging", "barcode_hint": "8901234567890"},
        files={"file": ("pack.png", _render_synthetic_pack_png(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["cross_check"]["mismatch_warning"] is True
    assert body["low_confidence_flag"] is True
    assert "barcode_ocr_mismatch" in body["confidence_gate"]["reasons"]
