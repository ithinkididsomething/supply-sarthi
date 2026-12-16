"""Tests for SupabaseClient using httpx.MockTransport (no live DB required)."""

import json
from datetime import UTC, date, datetime
from uuid import UUID

import httpx
import pytest

from app.contracts import CvEventPayload, ExpiryStatusPayload
from app.errors import CvServiceError
from app.supabase_client import SupabaseClient

ORG_ID = UUID("aaaaaaaa-0000-0000-0000-000000000001")
EVENT_ID = UUID("bbbbbbbb-0000-0000-0000-000000000001")
PRODUCT_1 = UUID("cccccccc-0000-0000-0000-000000000001")
PRODUCT_2 = UUID("cccccccc-0000-0000-0000-000000000002")
WAREHOUSE_ID = UUID("dddddddd-0000-0000-0000-000000000001")
BATCH_ID = UUID("eeeeeeee-0000-0000-0000-000000000001")
TEST_JWT = "jwt-sample-user-token"  # secretscan:allow fake unit-test token


def _sample_event() -> CvEventPayload:
    return CvEventPayload(
        organization_id=ORG_ID,
        event_id=EVENT_ID,
        event_type="barcode_scan",
        product_id=PRODUCT_1,
        quantity=4,
        direction="inbound",
        warehouse_id=WAREHOUSE_ID,
        occurred_at=datetime(2026, 12, 16, 5, 0, tzinfo=UTC),
        confidence=0.92,
    )


@pytest.mark.anyio
async def test_lookup_products_by_barcode_returns_multiple_matches() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/rest/v1/products"
        assert request.url.params["organization_id"] == f"eq.{ORG_ID}"
        assert request.url.params["barcode"] == "eq.8901234567890"
        assert request.headers["authorization"] == f"Bearer {TEST_JWT}"
        assert request.headers["apikey"] == "anon-placeholder"
        return httpx.Response(
            200,
            json=[
                {
                    "id": str(PRODUCT_1),
                    "organization_id": str(ORG_ID),
                    "sku": "SKU-A",
                    "name": "Milk 1L (Pack A)",
                    "category": "Dairy",
                    "unit_of_measurement": "pack",
                    "barcode": "8901234567890",
                    "is_active": True,
                },
                {
                    "id": str(PRODUCT_2),
                    "organization_id": str(ORG_ID),
                    "sku": "SKU-B",
                    "name": "Milk 1L (Pack B)",
                    "category": "Dairy",
                    "unit_of_measurement": "pack",
                    "barcode": "8901234567890",
                    "is_active": True,
                },
            ],
        )

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(handler),
    )
    matches = await sb.lookup_products_by_barcode(TEST_JWT, ORG_ID, " 8901234567890 ")

    assert len(matches) == 2
    assert [m.sku for m in matches] == ["SKU-A", "SKU-B"]


@pytest.mark.anyio
async def test_lookup_products_rejects_blank_barcode() -> None:
    sb = SupabaseClient("http://127.0.0.1:54321", "anon-placeholder")
    with pytest.raises(CvServiceError) as exc_info:
        await sb.lookup_products_by_barcode(TEST_JWT, ORG_ID, "   ")
    assert exc_info.value.kind == "validation"


@pytest.mark.anyio
async def test_submit_cv_event_forwards_jwt_and_handles_deduplication() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/functions/v1/ingest-cv-event"
        assert request.headers["authorization"] == f"Bearer {TEST_JWT}"
        assert "x-integration-key" not in request.headers
        body = json.loads(request.content)
        assert body["contract_version"] == "1.0"
        assert body["event_id"] == str(EVENT_ID)
        return httpx.Response(
            200,
            json={
                "deduplicated": True,
                "id": str(PRODUCT_1),
                "status": "pending_review",
                "auto_approve": False,
            },
        )

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(handler),
    )
    res = await sb.submit_cv_event(_sample_event(), user_jwt=TEST_JWT)

    assert res.deduplicated is True
    assert res.status == "pending_review"
    assert res.auto_approve is False


@pytest.mark.anyio
async def test_submit_cv_event_supports_integration_key_only() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-integration-key"] == "device-key-fake"
        assert "authorization" not in request.headers
        return httpx.Response(
            200,
            json={"deduplicated": False, "status": "pending_review", "auto_approve": False},
        )

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(handler),
    )
    res = await sb.submit_cv_event(_sample_event(), integration_key="device-key-fake")
    assert res.status == "pending_review"

    with pytest.raises(CvServiceError) as exc_info:
        await sb.submit_cv_event(
            _sample_event(), user_jwt=TEST_JWT, integration_key="device-key-fake"
        )
    assert exc_info.value.kind == "auth"


@pytest.mark.anyio
async def test_submit_cv_event_rejects_unexpected_auto_approve() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"deduplicated": False, "status": "approved", "auto_approve": True},
        )

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CvServiceError) as exc_info:
        await sb.submit_cv_event(_sample_event(), user_jwt=TEST_JWT)

    assert exc_info.value.kind == "external"


@pytest.mark.anyio
async def test_submit_cv_event_retries_503_with_same_event_id() -> None:
    seen_event_ids: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_event_ids.append(json.loads(request.content)["event_id"])
        if len(seen_event_ids) == 1:
            return httpx.Response(503, json={"error": "temporary"})
        return httpx.Response(
            200,
            json={"deduplicated": False, "status": "pending_review", "auto_approve": False},
        )

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        max_retries=2,
        transport=httpx.MockTransport(handler),
    )
    res = await sb.submit_cv_event(_sample_event(), user_jwt=TEST_JWT)

    assert res.status == "pending_review"
    assert seen_event_ids == [str(EVENT_ID), str(EVENT_ID)]


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("status_code", "expected_kind"),
    [
        (400, "validation"),
        (401, "auth"),
        (403, "permission"),
        (500, "external"),
    ],
)
async def test_error_mapping_sanitizes_upstream_sql_details(
    status_code: int,
    expected_kind: str,
) -> None:
    calls = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(status_code, text="SELECT * FROM secret_table; syntax error")

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        max_retries=2,
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CvServiceError) as exc_info:
        await sb.submit_cv_event(_sample_event(), user_jwt=TEST_JWT)

    assert exc_info.value.kind == expected_kind
    assert "secret_table" not in exc_info.value.message
    assert calls == 1


@pytest.mark.anyio
async def test_transport_error_maps_to_network() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        max_retries=1,
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CvServiceError) as exc_info:
        await sb.submit_cv_event(_sample_event(), user_jwt=TEST_JWT)

    assert exc_info.value.kind == "network"


@pytest.mark.anyio
async def test_submit_expiry_status_forwards_jwt() -> None:
    payload = ExpiryStatusPayload(
        batch_id=BATCH_ID,
        expiry_date=date(2026, 12, 21),
        status="expiring_soon",
        days_remaining=5,
        computed_at=datetime(2026, 12, 16, 5, 0, tzinfo=UTC),
    )

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/functions/v1/ingest-expiry-status"
        assert request.headers["authorization"] == f"Bearer {TEST_JWT}"
        return httpx.Response(
            200,
            json={
                "batch_id": str(BATCH_ID),
                "organization_id": str(ORG_ID),
                "expiry_date": "2026-12-21",
                "status": "expiring_soon",
                "days_remaining": 5,
                "computed_at": "2026-12-16T05:00:00Z",
                "source_version": "1.0",
            },
        )

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(handler),
    )
    res = await sb.submit_expiry_status(TEST_JWT, payload)
    assert res.status == "expiring_soon"
    assert res.days_remaining == 5
