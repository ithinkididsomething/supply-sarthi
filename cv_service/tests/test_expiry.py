"""Tests for CV-5 expiry status engine and /v1/expiry/recompute endpoint."""

from datetime import date
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.expiry import compute_expiry_status, resolve_effective_expiry
from app.main import create_app
from app.supabase_client import SupabaseClient

ORG_ID = "aaaaaaaa-0000-0000-0000-000000000001"
BATCH_1 = "eeeeeeee-0000-0000-0000-000000000001"
BATCH_2 = "eeeeeeee-0000-0000-0000-000000000002"
BATCH_3 = "eeeeeeee-0000-0000-0000-000000000003"
FAKE_JWT = "jwt-sample-cv5-token"  # secretscan:allow fake test token


@pytest.mark.parametrize(
    ("expiry", "expected_status", "expected_days"),
    [
        (date(2026, 12, 15), "expired", -1),
        (date(2026, 12, 16), "expiring_soon", 0),
        (date(2026, 12, 23), "expiring_soon", 7),
        (date(2026, 12, 24), "ok", 8),
    ],
)
def test_compute_expiry_status_boundaries(
    expiry: date,
    expected_status: str,
    expected_days: int,
) -> None:
    res = compute_expiry_status(expiry, today=date(2026, 12, 16), expiring_soon_days=7)
    assert res.status == expected_status
    assert res.days_remaining == expected_days
    assert type(res.days_remaining) is int


def test_printed_expiry_never_overwritten_by_derived_suggestion() -> None:
    real = date(2026, 12, 30)
    derived = date(2026, 12, 18)
    effective, is_derived = resolve_effective_expiry(real, derived)
    assert effective == real
    assert is_derived is False

    effective_only_derived, is_derived_2 = resolve_effective_expiry(None, derived)
    assert effective_only_derived == derived
    assert is_derived_2 is True


def test_recompute_expiry_endpoint_posts_only_batches_with_dates() -> None:
    posted: list[dict[str, Any]] = []

    def sb_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/rest/v1/batches":
            return httpx.Response(
                200,
                json=[
                    {"id": BATCH_1, "expiry_date": "2020-01-01"},
                    {"id": BATCH_2, "expiry_date": "2099-01-01"},
                    {"id": BATCH_3, "expiry_date": None},
                ],
            )
        if request.url.path == "/functions/v1/ingest-expiry-status":
            import json

            body = json.loads(request.content)
            posted.append(body)
            return httpx.Response(
                200,
                json={
                    "batch_id": body["batch_id"],
                    "organization_id": ORG_ID,
                    "expiry_date": body["expiry_date"],
                    "status": body["status"],
                    "days_remaining": body["days_remaining"],
                    "computed_at": body["computed_at"],
                    "source_version": body["source_version"],
                },
            )
        return httpx.Response(404, json={})

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "anon-placeholder",
        transport=httpx.MockTransport(sb_handler),
    )
    client = TestClient(create_app(Settings(_env_file=None), supabase_client=sb))

    resp = client.post(
        "/v1/expiry/recompute",
        headers={"Authorization": f"Bearer {FAKE_JWT}"},
        json={"organization_id": ORG_ID},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["total_batches"] == 3
    assert body["updated_count"] == 2
    assert body["skipped_no_expiry"] == 1
    assert body["counts"]["expired"] == 1
    assert body["counts"]["ok"] == 1
    assert len(posted) == 2
