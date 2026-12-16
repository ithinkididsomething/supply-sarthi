"""Pydantic v2 models matching SUPPLY SARTHI integration contract 1.0.

See docs/INTEGRATION_CONTRACTS.md and supabase/functions/ingest-cv-event/index.ts.
CV events always enter pending_review; auto-approve is never permitted.
"""

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt, field_validator

CV_CONTRACT_VERSION: Literal["1.0"] = "1.0"
DEFAULT_CONFIDENCE_THRESHOLD = 0.85

CvEventDirection = Literal["inbound", "outbound"]
CvEventStatus = Literal[
    "received",
    "pending_review",
    "approved",
    "rejected",
    "invalid",
    "duplicate",
]
ExpiryStatusValue = Literal["ok", "expiring_soon", "expired"]


def needs_review(confidence: float, threshold: float = DEFAULT_CONFIDENCE_THRESHOLD) -> bool:
    """Return True when a field or event confidence falls below the review threshold."""
    return confidence < threshold


class CvEventPayload(BaseModel):
    """Contract 1.0 request body for POST /functions/v1/ingest-cv-event."""

    contract_version: Literal["1.0"] = CV_CONTRACT_VERSION
    organization_id: UUID
    event_id: UUID
    event_type: str = Field(min_length=2)
    product_id: UUID
    batch_id: UUID | None = None
    quantity: float = Field(gt=0, allow_inf_nan=False)
    direction: CvEventDirection
    warehouse_id: UUID
    location_id: UUID | None = None
    occurred_at: datetime
    confidence: float = Field(ge=0.0, le=1.0, allow_inf_nan=False)
    extra_metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("event_type")
    @classmethod
    def strip_event_type(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("event_type must be at least 2 characters")
        return cleaned

    def to_request_body(self) -> dict[str, Any]:
        """Serialize to JSON-compatible contract 1.0 body.

        Extra CV fields are nested under `cv_metadata` so the Edge Function stores
        them in `cv_events.raw_payload` without breaking contract 1.0 keys (CV-D13).
        """
        body: dict[str, Any] = {
            "contract_version": self.contract_version,
            "organization_id": str(self.organization_id),
            "event_id": str(self.event_id),
            "event_type": self.event_type,
            "product_id": str(self.product_id),
            "batch_id": str(self.batch_id) if self.batch_id is not None else None,
            "quantity": self.quantity,
            "direction": self.direction,
            "warehouse_id": str(self.warehouse_id),
            "location_id": str(self.location_id) if self.location_id is not None else None,
            "occurred_at": self.occurred_at.isoformat(),
            "confidence": self.confidence,
        }
        if self.extra_metadata:
            body["cv_metadata"] = self.extra_metadata
        return body


class CvEventIngestResult(BaseModel):
    """Response returned by POST /functions/v1/ingest-cv-event."""

    deduplicated: bool
    id: UUID | None = None
    status: CvEventStatus
    low_confidence_flag: bool | None = None
    auto_approve: bool = False


class ExpiryStatusPayload(BaseModel):
    """Contract 1.0 request body for POST /functions/v1/ingest-expiry-status."""

    batch_id: UUID
    expiry_date: date | None = None
    status: ExpiryStatusValue
    days_remaining: StrictInt
    computed_at: datetime
    source_version: str = Field(default="1.0", min_length=1)

    def to_request_body(self) -> dict[str, Any]:
        """Serialize to JSON-compatible payload for ingest-expiry-status."""
        return {
            "batch_id": str(self.batch_id),
            "expiry_date": self.expiry_date.isoformat() if self.expiry_date is not None else None,
            "status": self.status,
            "days_remaining": self.days_remaining,
            "computed_at": self.computed_at.isoformat(),
            "source_version": self.source_version,
        }


class ExpiryStatusResult(BaseModel):
    """Row returned by POST /functions/v1/ingest-expiry-status."""

    batch_id: UUID
    organization_id: UUID
    expiry_date: date | None = None
    status: ExpiryStatusValue
    days_remaining: int
    computed_at: datetime
    source_version: str


class ProductMatch(BaseModel):
    """Minimal product record returned by per-org barcode lookup under RLS."""

    id: UUID
    organization_id: UUID
    sku: str
    name: str
    category: str
    unit_of_measurement: str
    barcode: str | None = None
    is_active: bool
