"""End-to-end mocked tests for POST /v1/analyze and POST /v1/scans/{id}/confirm."""

import json
from typing import Any

import httpx
from fastapi.testclient import TestClient

from app.barcode import BarcodeCandidate, DecodeOutcome
from app.config import Settings
from app.main import create_app
from app.supabase_client import SupabaseClient
from app.web_lookup import OpenFoodFactsClient
from tests.fixtures_barcode import (
    make_barcode_png,
    make_blank_png,
    make_composite_1d_2d_png,
    make_ean13_png,
)

ORG_ID = "aaaaaaaa-0000-0000-0000-000000000001"
OTHER_ORG_ID = "bbbbbbbb-0000-0000-0000-000000000002"
PROD_1 = "cccccccc-0000-0000-0000-000000000001"
PROD_2 = "cccccccc-0000-0000-0000-000000000002"
WH_ID = "dddddddd-0000-0000-0000-000000000001"
SCAN_ID = "eeeeeeee-0000-0000-0000-000000000001"
CV_EVENT_ROW_ID = "ffffffff-0000-0000-0000-000000000001"
FAKE_JWT = "jwt-sample-cv2-token"  # secretscan:allow fake test token


def _product_row(prod_id: str, sku: str, name: str, barcode: str) -> dict[str, Any]:
    return {
        "id": prod_id,
        "organization_id": ORG_ID,
        "sku": sku,
        "name": name,
        "category": "Pantry",
        "unit_of_measurement": "pack",
        "barcode": barcode,
        "is_active": True,
    }


def _make_client(
    sb_handler: Any,
    off_handler: Any | None = None,
) -> TestClient:
    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(sb_handler),
    )
    web = OpenFoodFactsClient(
        transport=httpx.MockTransport(
            off_handler or (lambda _r: httpx.Response(200, json={"status": 0}))
        )
    )
    return TestClient(
        create_app(Settings(_env_file=None), supabase_client=sb, web_lookup_client=web)
    )


def test_analyze_requires_auth() -> None:
    client = _make_client(lambda _r: httpx.Response(200, json=[]))
    response = client.post(
        "/v1/analyze",
        data={"organization_id": ORG_ID, "scan_type": "barcode"},
        files={"file": ("scan.png", make_ean13_png(), "image/png")},
    )
    assert response.status_code == 401


def test_analyze_rejects_unimplemented_scan_type() -> None:
    client = _make_client(lambda _r: httpx.Response(200, json=[]))
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "unknown_mode"},
        files={"file": ("scan.png", make_ean13_png(), "image/png")},
    )
    assert response.status_code == 400
    assert response.json()["error"]["kind"] == "validation"


def test_analyze_barcode_single_org_match_skips_web_lookup() -> None:
    uploaded_paths: list[str] = []
    inserted_scans: list[dict[str, Any]] = []
    off_called = False

    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            return httpx.Response(
                200, json=[_product_row(PROD_1, "SKU-1", "Tata Salt 1kg", "8901234567890")]
            )
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            uploaded_paths.append(request.url.path)
            return httpx.Response(200, json={"Key": "cv-scans/test.png"})
        if request.url.path == "/rest/v1/cv_scans" and request.method == "POST":
            payload = json.loads(request.content)
            inserted_scans.append(payload)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    def off_handler(_request: httpx.Request) -> httpx.Response:
        nonlocal off_called
        off_called = True
        return httpx.Response(200, json={"status": 0})

    client = _make_client(sb_handler, off_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "barcode"},
        files={"file": ("barcode.png", make_ean13_png("8901234567890"), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["selected_barcode"] == "8901234567890"
    assert len(body["product_matches"]) == 1
    assert body["web_suggestion"] is None
    assert body["low_confidence_flag"] is False
    assert body["auto_approve"] is False
    assert body["needs_human_confirmation"] is True
    assert off_called is False
    assert len(uploaded_paths) == 1
    assert uploaded_paths[0].startswith(f"/storage/v1/object/cv-scans/{ORG_ID}/")
    assert len(inserted_scans) == 1


def test_analyze_barcode_duplicate_org_matches_flags_low_confidence() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            return httpx.Response(
                200,
                json=[
                    _product_row(PROD_1, "SKU-1", "Pack A", "8901234567890"),
                    _product_row(PROD_2, "SKU-2", "Pack B", "8901234567890"),
                ],
            )
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/dup.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    client = _make_client(sb_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID},
        files={"file": ("barcode.png", make_ean13_png("8901234567890"), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert len(body["product_matches"]) == 2
    assert body["low_confidence_flag"] is True
    assert body["field_confidences"]["product_match"] == 0.5


def test_analyze_barcode_zero_org_matches_uses_web_suggestion() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            return httpx.Response(200, json=[])
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/new.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    def off_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"status": 1, "product": {"product_name": "Suggested Item", "brands": "DemoCo"}},
        )

    client = _make_client(sb_handler, off_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID},
        files={"file": ("barcode.png", make_ean13_png("8901234567890"), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["product_matches"] == []
    assert body["web_suggestion"]["name"] == "Suggested Item"
    assert body["web_suggestion"]["suggestion_only"] is True
    assert body["web_suggestion"]["confidence"] == 0.7
    assert body["low_confidence_flag"] is True


def test_analyze_blank_image_flags_low_confidence() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/blank.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    client = _make_client(sb_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID},
        files={"file": ("blank.png", make_blank_png(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["barcodes"] == []
    assert body["symbols"] == []
    assert body["selected_barcode"] is None
    assert body["failure_reason"] in {"no_barcode_found", "too_blurry", "too_dark"}
    assert body["decode_ms"] is not None
    assert body["low_confidence_flag"] is True


def test_analyze_gs1_barcode_populates_suggestions_and_matches_gtin_variant() -> None:
    queried_barcodes: list[str] = []

    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            bc = request.url.params.get("barcode", "").removeprefix("eq.")
            queried_barcodes.append(bc)
            if bc == "8901234567890":
                return httpx.Response(
                    200, json=[_product_row(PROD_1, "SKU-GS1", "Masala Pack", "8901234567890")]
                )
            return httpx.Response(200, json=[])
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/gs1.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    gs1_text = "(01)08901234567890(17)261231(10)B42(11)260115(21)SN9"
    client = _make_client(sb_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "barcode"},
        files={"file": ("gs1.png", make_barcode_png(gs1_text, "Code128"), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["gs1_suggestions"] is not None
    assert body["gs1_suggestions"]["gtin"] == "08901234567890"
    assert body["gs1_suggestions"]["batch_number"] == "B42"
    assert body["gs1_suggestions"]["mfg_date"] == "2026-01-15"
    assert body["gs1_suggestions"]["expiry_date"] == "2026-12-31"
    assert body["gs1_suggestions"]["serial"] == "SN9"
    assert "8901234567890" in queried_barcodes
    assert len(body["product_matches"]) == 1


def test_analyze_upca_matches_ean13_product_via_lookup_variants() -> None:
    queried_barcodes: list[str] = []

    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            bc = request.url.params.get("barcode", "").removeprefix("eq.")
            queried_barcodes.append(bc)
            if bc == "0036000291452":
                return httpx.Response(
                    200, json=[_product_row(PROD_1, "SKU-UPC", "Soap Bar", "0036000291452")]
                )
            return httpx.Response(200, json=[])
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/upca.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    client = _make_client(sb_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "barcode"},
        files={"file": ("upca.png", make_barcode_png("036000291452", "UPCA"), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert "0036000291452" in queried_barcodes
    assert len(body["product_matches"]) == 1
    assert body["product_matches"][0]["sku"] == "SKU-UPC"


def test_analyze_composite_image_returns_all_four_symbols() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            return httpx.Response(200, json=[])
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/multi.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    client = _make_client(sb_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "barcode"},
        files={"file": ("multi.png", make_composite_1d_2d_png("12345678"), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    formats = {s["format"] for s in body["symbols"]}
    assert {"Code128", "QRCode", "DataMatrix", "PDF417"}.issubset(formats)
    assert body["failure_reason"] is None
    assert body["decode_ms"] is not None


def test_analyze_invalid_check_digit_flagged_not_discarded(monkeypatch: Any) -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/products":
            return httpx.Response(200, json=[])
        if request.url.path.startswith("/storage/v1/object/cv-scans/"):
            return httpx.Response(200, json={"Key": "cv-scans/badchk.png"})
        if request.url.path == "/rest/v1/cv_scans":
            payload = json.loads(request.content)
            return httpx.Response(201, json=[payload])
        return httpx.Response(404, json={})

    fake_outcome = DecodeOutcome(
        symbols=[
            BarcodeCandidate(
                value="12345678",
                text="12345678",
                format="EAN8",
                confidence=0.96,
                preprocessing_pass="pass0_raw",
                stage="pass0_raw",
                check_digit_valid=False,
                lookup_variants=["12345678"],
            )
        ],
        elapsed_ms=12.3,
        image_width=240,
        image_height=120,
        stages_run=["pass0_raw"],
    )
    monkeypatch.setattr("app.main.decode_barcodes_detailed", lambda *a, **kw: fake_outcome)

    client = _make_client(sb_handler)
    response = client.post(
        "/v1/analyze",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        data={"organization_id": ORG_ID, "scan_type": "barcode"},
        files={"file": ("badchk.png", make_blank_png(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["selected_barcode"] == "12345678"
    assert body["symbols"][0]["check_digit_valid"] is False
    assert "invalid_check_digit" in body["confidence_gate"]["reasons"]
    assert body["low_confidence_flag"] is True


def test_confirm_scan_logs_correction_and_queues_pending_review() -> None:
    sent_cv_events: list[dict[str, Any]] = []
    scan_patches: list[dict[str, Any]] = []

    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/cv_scans" and request.method == "GET":
            return httpx.Response(
                200,
                json=[
                    {
                        "id": SCAN_ID,
                        "organization_id": ORG_ID,
                        "storage_path": f"{ORG_ID}/{SCAN_ID}/capture.png",
                        "raw_fields": {"selected_barcode": "8901234567890"},
                        "field_confidences": {"barcode": 0.96, "product_match": 1.0},
                    }
                ],
            )
        if request.url.path == "/functions/v1/ingest-cv-event":
            sent_cv_events.append(json.loads(request.content))
            return httpx.Response(
                200,
                json={
                    "deduplicated": False,
                    "id": CV_EVENT_ROW_ID,
                    "status": "pending_review",
                    "low_confidence_flag": False,
                    "auto_approve": False,
                },
            )
        if request.url.path == "/rest/v1/cv_scans" and request.method == "PATCH":
            patch = json.loads(request.content)
            scan_patches.append(patch)
            return httpx.Response(200, json=[{"id": SCAN_ID, **patch}])
        return httpx.Response(404, json={})

    client = _make_client(sb_handler)
    response = client.post(
        f"/v1/scans/{SCAN_ID}/confirm",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        json={
            "organization_id": ORG_ID,
            "product_id": PROD_1,
            "warehouse_id": WH_ID,
            "quantity": 5,
            "direction": "inbound",
            "confirmed_barcode": "8901234567899",
            "notes": "Fixed last digit",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["auto_approve"] is False
    assert body["cv_event"]["status"] == "pending_review"
    assert body["user_corrections"] == {
        "barcode": {"suggested": "8901234567890", "confirmed": "8901234567899"}
    }
    assert sent_cv_events[0]["contract_version"] == "1.0"
    assert sent_cv_events[0]["cv_metadata"]["storage_path"] == f"{ORG_ID}/{SCAN_ID}/capture.png"
    assert sent_cv_events[0]["cv_metadata"]["has_corrections"] is True
    assert scan_patches[0]["linked_cv_event_id"] == CV_EVENT_ROW_ID


def test_confirm_scan_rejects_cross_org_mismatch() -> None:
    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/cv_scans" and request.method == "GET":
            return httpx.Response(
                200,
                json=[{"id": SCAN_ID, "organization_id": OTHER_ORG_ID, "raw_fields": {}}],
            )
        return httpx.Response(404, json={})

    client = _make_client(sb_handler)
    response = client.post(
        f"/v1/scans/{SCAN_ID}/confirm",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        json={
            "organization_id": ORG_ID,
            "product_id": PROD_1,
            "warehouse_id": WH_ID,
            "quantity": 2,
        },
    )
    assert response.status_code == 403
    assert response.json()["error"]["kind"] == "permission"
