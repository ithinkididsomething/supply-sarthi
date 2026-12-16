"""Tests for contract 1.0 payload validation and confidence helpers."""

from datetime import UTC, date, datetime
from uuid import UUID

import pytest
from pydantic import ValidationError

from app.contracts import CvEventPayload, ExpiryStatusPayload, needs_review

ORG_ID = UUID("aaaaaaaa-0000-0000-0000-000000000001")
EVENT_ID = UUID("bbbbbbbb-0000-0000-0000-000000000001")
PRODUCT_ID = UUID("cccccccc-0000-0000-0000-000000000001")
WAREHOUSE_ID = UUID("dddddddd-0000-0000-0000-000000000001")
BATCH_ID = UUID("eeeeeeee-0000-0000-0000-000000000001")


def _valid_event(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "contract_version": "1.0",
        "organization_id": ORG_ID,
        "event_id": EVENT_ID,
        "event_type": "barcode_scan",
        "product_id": PRODUCT_ID,
        "quantity": 10.0,
        "direction": "inbound",
        "warehouse_id": WAREHOUSE_ID,
        "occurred_at": datetime(2026, 12, 16, 4, 0, tzinfo=UTC),
        "confidence": 0.91,
    }
    base.update(overrides)
    return base


def test_cv_event_serializes_contract_1_0_with_metadata() -> None:
    payload = CvEventPayload(
        **_valid_event(
            extra_metadata={"barcode": "8901058000123", "source": "phone_camera"},
        )
    )
    body = payload.to_request_body()

    assert body["contract_version"] == "1.0"
    assert body["organization_id"] == str(ORG_ID)
    assert body["event_id"] == str(EVENT_ID)
    assert body["batch_id"] is None
    assert body["location_id"] is None
    assert body["cv_metadata"] == {"barcode": "8901058000123", "source": "phone_camera"}


@pytest.mark.parametrize(
    "overrides",
    [
        {"contract_version": "2.0"},
        {"event_type": " "},
        {"quantity": 0},
        {"quantity": -5},
        {"quantity": float("nan")},
        {"quantity": float("inf")},
        {"confidence": -0.01},
        {"confidence": 1.01},
        {"direction": "transfer"},
    ],
)
def test_cv_event_rejects_invalid_fields(overrides: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        CvEventPayload(**_valid_event(**overrides))


def test_needs_review_uses_single_0_85_threshold() -> None:
    assert needs_review(0.849) is True
    assert needs_review(0.85) is False
    assert needs_review(0.95) is False


def test_expiry_status_requires_strict_integer_days_remaining() -> None:
    valid = ExpiryStatusPayload(
        batch_id=BATCH_ID,
        expiry_date=date(2026, 12, 21),
        status="expiring_soon",
        days_remaining=5,
        computed_at=datetime(2026, 12, 16, 4, 0, tzinfo=UTC),
    )
    assert valid.to_request_body()["days_remaining"] == 5

    for bad_days in (5.5, True, "5"):
        with pytest.raises(ValidationError):
            ExpiryStatusPayload(
                batch_id=BATCH_ID,
                status="ok",
                days_remaining=bad_days,  # type: ignore[arg-type]
                computed_at=datetime(2026, 12, 16, 4, 0, tzinfo=UTC),
            )
