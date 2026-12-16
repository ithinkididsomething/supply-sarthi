"""Tests for CV-6 multi-frame 7-segment digital scale display reader."""

import json

import cv2
import httpx
import numpy as np
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.scale_reader import ScaleFrameReading, aggregate_scale_readings, read_scale_frame
from app.supabase_client import SupabaseClient
from tests.fixtures_barcode import make_blank_png

ORG_ID = "aaaaaaaa-0000-0000-0000-000000000001"
FAKE_JWT = "jwt-sample-cv6-token"  # secretscan:allow fake test token

_SEVEN_SEG: dict[str, tuple[int, ...]] = {
    "0": (1, 1, 1, 0, 1, 1, 1),
    "1": (0, 0, 1, 0, 0, 1, 0),
    "2": (1, 0, 1, 1, 1, 0, 1),
    "3": (1, 0, 1, 1, 0, 1, 1),
    "4": (0, 1, 1, 1, 0, 1, 0),
    "5": (1, 1, 0, 1, 0, 1, 1),
    "6": (1, 1, 0, 1, 1, 1, 1),
    "7": (1, 0, 1, 0, 0, 1, 0),
    "8": (1, 1, 1, 1, 1, 1, 1),
    "9": (1, 1, 1, 1, 0, 1, 1),
}


def _render_scale_png(text: str, *, dark_bg: bool = False) -> bytes:
    """Render a synthetic crisp 7-segment digital scale display PNG."""
    bg = (25, 25, 25) if dark_bg else (235, 240, 232)
    fg = (255, 60, 40) if dark_bg else (15, 18, 15)
    digit_w, digit_h, thick = 48, 92, 10
    gap = 18
    width = 60 + len(text) * (digit_w + gap)
    height = 160
    canvas = np.full((height, width, 3), bg, dtype=np.uint8)

    cursor_x = 30
    top_y = 34
    mid_y = top_y + digit_h // 2

    for ch in text:
        if ch == ".":
            cv2.rectangle(
                canvas,
                (cursor_x, top_y + digit_h - thick - 2),
                (cursor_x + thick, top_y + digit_h),
                fg,
                -1,
            )
            cursor_x += thick + gap
            continue
        segs = _SEVEN_SEG[ch]
        if ch == "1":
            cv2.rectangle(
                canvas,
                (cursor_x + 12, top_y),
                (cursor_x + 12 + thick, top_y + digit_h),
                fg,
                -1,
            )
            cursor_x += 12 + thick + gap
            continue
        # top, top_left, top_right, mid, bot_left, bot_right, bot
        if segs[0]:
            cv2.rectangle(canvas, (cursor_x, top_y), (cursor_x + digit_w, top_y + thick), fg, -1)
        if segs[1]:
            cv2.rectangle(canvas, (cursor_x, top_y), (cursor_x + thick, mid_y), fg, -1)
        if segs[2]:
            cv2.rectangle(
                canvas, (cursor_x + digit_w - thick, top_y), (cursor_x + digit_w, mid_y), fg, -1
            )
        if segs[3]:
            cv2.rectangle(
                canvas,
                (cursor_x, mid_y - thick // 2),
                (cursor_x + digit_w, mid_y + thick // 2),
                fg,
                -1,
            )
        if segs[4]:
            cv2.rectangle(canvas, (cursor_x, mid_y), (cursor_x + thick, top_y + digit_h), fg, -1)
        if segs[5]:
            cv2.rectangle(
                canvas,
                (cursor_x + digit_w - thick, mid_y),
                (cursor_x + digit_w, top_y + digit_h),
                fg,
                -1,
            )
        if segs[6]:
            cv2.rectangle(
                canvas,
                (cursor_x, top_y + digit_h - thick),
                (cursor_x + digit_w, top_y + digit_h),
                fg,
                -1,
            )
        cursor_x += digit_w + gap

    ok, encoded = cv2.imencode(".png", canvas)
    assert ok
    return encoded.tobytes()


def test_read_scale_frame_lcd_and_led() -> None:
    lcd = read_scale_frame(_render_scale_png("1.250", dark_bg=False), "image/png")
    assert lcd.raw_text == "1.250"
    assert lcd.weight_kg == 1.25

    led = read_scale_frame(_render_scale_png("2.500", dark_bg=True), "image/png")
    assert led.raw_text == "2.500"
    assert led.weight_kg == 2.5

    grams = read_scale_frame(_render_scale_png("750"), "image/png", unit_hint="g")
    assert grams.weight_kg == 0.75


def test_aggregate_scale_readings_consensus_and_single_frame_cap() -> None:
    single = aggregate_scale_readings(
        [ScaleFrameReading(frame_index=0, raw_text="1.250", weight_value=1.25, weight_kg=1.25)]
    )
    assert single.confidence == 0.78
    assert single.confidence < 0.85

    agree = aggregate_scale_readings(
        [
            ScaleFrameReading(frame_index=0, raw_text="1.250", weight_value=1.25, weight_kg=1.25),
            ScaleFrameReading(frame_index=1, raw_text="1.250", weight_value=1.25, weight_kg=1.25),
            ScaleFrameReading(frame_index=2, raw_text="1.252", weight_value=1.252, weight_kg=1.252),
            ScaleFrameReading(frame_index=3, raw_text="9.999", weight_value=9.999, weight_kg=9.999),
        ]
    )
    assert agree.agreed_frames == 3
    assert agree.confidence == 0.94
    assert agree.weight_kg == 1.25


def test_analyze_scale_multiframe_endpoint() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/scale.png"})
        if request.url.path == "/rest/v1/cv_scans" and request.method == "POST":
            return httpx.Response(201, json=[json.loads(request.content)])
        return httpx.Response(404, json={})

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(sb_handler),
    )
    client = TestClient(create_app(Settings(_env_file=None), supabase_client=sb))

    png = _render_scale_png("1.250")
    resp = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "scale", "unit_hint": "kg"},
        files=[
            ("files", ("f1.png", png, "image/png")),
            ("files", ("f2.png", png, "image/png")),
            ("files", ("f3.png", png, "image/png")),
        ],
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["scale"]["weight_kg"] == 1.25
    assert body["scale"]["agreed_frames"] == 3
    assert body["low_confidence_flag"] is False

    blank = read_scale_frame(make_blank_png(), "image/png")
    assert blank.weight_kg is None
