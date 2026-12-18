"""Batch expiry status engine (CV-5).

SUPPLY SARTHI itself never recalculates expiry logic internally — this service
computes `ok | expiring_soon | expired` and `days_remaining` and posts results
to `POST /functions/v1/ingest-expiry-status`.

Decision CV-D27 (prompt CV-D18): scope is packaged items only; expiry is
computed from printed packaging dates (or GS1 AI 17 suggestions after human
confirmation), never from fruit/ripeness estimates.
"""

from datetime import UTC, date, datetime
from uuid import UUID

from pydantic import BaseModel

from app.contracts import ExpiryStatusPayload, ExpiryStatusValue

DEFAULT_EXPIRING_SOON_DAYS = 7
EXPIRY_ENGINE_VERSION = "1.0"


class ComputedExpiryStatus(BaseModel):
    """Output of the deterministic expiry status engine."""

    expiry_date: date
    status: ExpiryStatusValue
    days_remaining: int
    computed_at: datetime
    source_version: str = EXPIRY_ENGINE_VERSION
    is_estimate: bool = False


def resolve_effective_expiry(
    real_expiry_date: date | None,
    suggested_expiry_date: date | None,
) -> tuple[date | None, bool]:
    """Return `(effective_date, is_derived)`. Printed expiry ALWAYS wins over suggestions."""
    if real_expiry_date is not None:
        return real_expiry_date, False
    if suggested_expiry_date is not None:
        return suggested_expiry_date, True
    return None, False


def compute_expiry_status(
    expiry_date: date,
    *,
    today: date | None = None,
    expiring_soon_days: int = DEFAULT_EXPIRING_SOON_DAYS,
    is_estimate: bool = False,
    computed_at: datetime | None = None,
    source_version: str = EXPIRY_ENGINE_VERSION,
) -> ComputedExpiryStatus:
    """Compute expiry status bucket and integer days remaining for one date."""
    if expiring_soon_days < 0:
        raise ValueError("expiring_soon_days must be non-negative")

    ref_date = today or datetime.now(UTC).date()
    days_remaining = (expiry_date - ref_date).days

    if days_remaining < 0:
        status: ExpiryStatusValue = "expired"
    elif days_remaining <= expiring_soon_days:
        status = "expiring_soon"
    else:
        status = "ok"

    return ComputedExpiryStatus(
        expiry_date=expiry_date,
        status=status,
        days_remaining=days_remaining,
        computed_at=computed_at or datetime.now(UTC),
        source_version=f"{source_version}-estimate" if is_estimate else source_version,
        is_estimate=is_estimate,
    )


def to_contract_payload(batch_id: UUID, computed: ComputedExpiryStatus) -> ExpiryStatusPayload:
    """Convert ComputedExpiryStatus to the `ingest-expiry-status` contract 1.0 payload."""
    return ExpiryStatusPayload(
        batch_id=batch_id,
        expiry_date=computed.expiry_date,
        status=computed.status,
        days_remaining=computed.days_remaining,
        computed_at=computed.computed_at,
        source_version=computed.source_version,
    )
