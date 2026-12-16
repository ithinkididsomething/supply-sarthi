"""Tests for CV-7 fruit & ripeness baseline heuristic + labelled shelf-life estimates."""

import json
from datetime import date

import cv2
import httpx
import numpy as np
from fastapi.testclient import TestClient

from app.config import Settings
from app.fruit_ripeness import HeuristicFruitRipenessModel, classify_fruit_bytes
from app.main import create_app
from app.supabase_client import SupabaseClient

ORG_ID = "aaaaaaaa-0000-0000-0000-000000000001"
PROD_1 = "cccccccc-0000-0000-0000-000000000001"
WH_ID = "dddddddd-0000-0000-0000-000000000001"
SCAN_ID = "eeeeeeee-0000-0000-0000-000000000001"
EV_ID = "ffffffff-0000-0000-0000-000000000001"
FAKE_JWT = "jwt-sample-cv7-token"  # secretscan:allow fake test token


def _solid_fruit_png(bgr: tuple[int, int, int], *, dark_ratio: float = 0.0) -> bytes:
    canvas = np.full((200, 200, 3), (245, 245, 245), dtype=np.uint8)
    cv2.circle(canvas, (100, 100), 70, bgr, -1)
    if dark_ratio > 0:
        radius = int(70 * np.sqrt(dark_ratio))
        cv2.circle(canvas, (100, 100), radius, (25, 20, 20), -1)
    ok, encoded = cv2.imencode(".png", canvas)
    assert ok
    return encoded.tobytes()


def test_heuristic_classifies_synthetic_fruits_and_caps_confidence() -> None:
    model = HeuristicFruitRipenessModel()
    today = date(2026, 12, 16)

    yellow_banana = classify_fruit_bytes(
        _solid_fruit_png((0, 220, 240)), "image/png", model, today=today
    )
    assert yellow_banana.fruit == "banana"
    assert yellow_banana.ripeness == "ripe"
    assert yellow_banana.estimated_shelf_life_days == 2
    assert yellow_banana.is_estimate is True
    assert yellow_banana.fruit_confidence < 0.85

    spoiled_banana = classify_fruit_bytes(
        _solid_fruit_png((0, 220, 240), dark_ratio=0.45),
        "image/png",
        model,
        fruit_hint="banana",
        today=today,
    )
    assert spoiled_banana.ripeness == "spoiled"
    assert spoiled_banana.estimated_shelf_life_days == 0

    red_tomato = classify_fruit_bytes(
        _solid_fruit_png((30, 30, 220)), "image/png", model, today=today
    )
    assert red_tomato.fruit == "tomato"
    assert red_tomato.ripeness == "ripe"

    unknown_grey = classify_fruit_bytes(
        _solid_fruit_png((200, 200, 200)), "image/png", model, today=today
    )
    assert unknown_grey.fruit == "unknown"
    assert unknown_grey.ripeness == "unknown"
    assert unknown_grey.estimated_shelf_life_days is None


def test_analyze_fruit_endpoint_always_flags_estimate_only() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/fruit.png"})
        if request.url.path == "/rest/v1/cv_scans" and request.method == "POST":
            return httpx.Response(201, json=[json.loads(request.content)])
        return httpx.Response(404, json={})

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(sb_handler),
    )
    client = TestClient(create_app(Settings(_env_file=None), supabase_client=sb))

    resp = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "fruit", "fruit_hint": "mango"},
        files={"file": ("mango.png", _solid_fruit_png((30, 140, 240)), "image/png")},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["fruit_ripeness"]["fruit"] == "mango"
    assert body["fruit_ripeness"]["is_estimate"] is True
    assert body["low_confidence_flag"] is True
    assert "estimate_only" in body["confidence_gate"]["reasons"]
    assert body["auto_approve"] is False


def test_confirm_fruit_scan_marks_is_estimate_in_cv_metadata() -> None:
    sent_events: list[dict[str, object]] = []

    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/cv_scans" and request.method == "GET":
            return httpx.Response(
                200,
                json=[
                    {
                        "id": SCAN_ID,
                        "organization_id": ORG_ID,
                        "scan_type": "fruit",
                        "storage_path": f"{ORG_ID}/{SCAN_ID}/capture.png",
                        "raw_fields": {
                            "fruit_ripeness": {
                                "fruit": "banana",
                                "ripeness": "ripe",
                                "estimated_shelf_life_days": 2,
                                "estimated_expiry_date": "2026-12-18",
                            }
                        },
                        "field_confidences": {"fruit": 0.72, "ripeness": 0.70},
                    }
                ],
            )
        if request.url.path == "/functions/v1/ingest-cv-event":
            sent_events.append(json.loads(request.content))
            return httpx.Response(
                200,
                json={"deduplicated": False, "id": EV_ID, "status": "pending_review"},
            )
        if request.url.path == "/rest/v1/cv_scans" and request.method == "PATCH":
            return httpx.Response(200, json=[{"id": SCAN_ID}])
        return httpx.Response(404, json={})

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(sb_handler),
    )
    client = TestClient(create_app(Settings(_env_file=None), supabase_client=sb))

    resp = client.post(
        f"/v1/scans/{SCAN_ID}/confirm",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        json={
            "organization_id": ORG_ID,
            "product_id": PROD_1,
            "warehouse_id": WH_ID,
            "quantity": 1.5,
            "confirmed_fields": {"fruit": "banana", "ripeness": "overripe"},
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["user_corrections"]["ripeness"] == {"suggested": "ripe", "confirmed": "overripe"}
    meta = sent_events[0]["cv_metadata"]
    assert isinstance(meta, dict)
    assert meta["is_estimate"] is True
    assert meta["estimated_shelf_life_days"] == 2
