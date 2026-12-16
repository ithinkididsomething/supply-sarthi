"""Async Supabase HTTP client that strictly respects RLS via caller JWTs.

Uses only the public anon key alongside the caller's Bearer JWT (or an
integration key passed explicitly for unattended-device CV ingestion).
Never logs tokens, headers, or raw upstream SQL error payloads.
"""

import logging
from typing import Any
from uuid import UUID

import httpx

from app.auth import CallerIdentity, MembershipSummary
from app.contracts import (
    CvEventIngestResult,
    CvEventPayload,
    ExpiryStatusPayload,
    ExpiryStatusResult,
    ProductMatch,
)
from app.errors import CvServiceError

logger = logging.getLogger(__name__)

_RETRYABLE_STATUS_CODES = frozenset({502, 503, 504})


class SupabaseClient:
    """Thin httpx wrapper around Supabase Auth, PostgREST, and Edge Functions."""

    def __init__(
        self,
        supabase_url: str,
        supabase_anon_key: str,
        *,
        timeout_seconds: float = 10.0,
        max_retries: int = 2,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.supabase_url = supabase_url.rstrip("/")
        self.supabase_anon_key = supabase_anon_key
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.transport = transport

    def _build_headers(
        self,
        *,
        user_jwt: str | None = None,
        integration_key: str | None = None,
    ) -> dict[str, str]:
        if bool(user_jwt) == bool(integration_key):
            raise CvServiceError(
                "auth",
                "Provide exactly one of user JWT or integration key.",
                status_code=401,
            )

        headers: dict[str, str] = {"Accept": "application/json"}
        if self.supabase_anon_key:
            headers["apikey"] = self.supabase_anon_key
        if user_jwt:
            headers["Authorization"] = f"Bearer {user_jwt}"
        if integration_key:
            headers["x-integration-key"] = integration_key
        return headers

    @staticmethod
    def _raise_for_status(path: str, status_code: int) -> None:
        logger.warning("Supabase request failed (path=%s, status=%d)", path, status_code)
        if status_code in (400, 422):
            raise CvServiceError(
                "validation",
                "Request rejected due to invalid input.",
                status_code=400,
            )
        if status_code == 401:
            raise CvServiceError("auth", "Authentication failed.", status_code=401)
        if status_code == 403:
            raise CvServiceError(
                "permission",
                "Insufficient permission for this organization or resource.",
                status_code=403,
            )
        if status_code == 404:
            raise CvServiceError(
                "validation",
                "Requested resource was not found.",
                status_code=404,
            )
        raise CvServiceError(
            "external",
            "Upstream service is temporarily unavailable.",
            status_code=502,
        )

    async def _request(
        self,
        method: str,
        path: str,
        *,
        headers: dict[str, str],
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
        content: bytes | None = None,
        idempotent: bool = False,
    ) -> Any:
        attempts = (self.max_retries + 1) if idempotent else 1
        last_error: CvServiceError | None = None

        async with httpx.AsyncClient(
            base_url=self.supabase_url,
            timeout=self.timeout_seconds,
            transport=self.transport,
        ) as client:
            for attempt in range(attempts):
                try:
                    response = await client.request(
                        method,
                        path,
                        headers=headers,
                        params=params,
                        json=json_body,
                        content=content,
                    )
                except httpx.TransportError as exc:
                    logger.warning(
                        "Supabase transport error (path=%s, attempt=%d/%d, type=%s)",
                        path,
                        attempt + 1,
                        attempts,
                        type(exc).__name__,
                    )
                    last_error = CvServiceError(
                        "network",
                        "Could not reach upstream Supabase service.",
                        status_code=503,
                    )
                    if attempt + 1 < attempts:
                        continue
                    raise last_error from None

                if response.status_code < 400:
                    try:
                        return response.json()
                    except ValueError:
                        logger.warning("Supabase returned invalid JSON (path=%s)", path)
                        raise CvServiceError(
                            "external",
                            "Upstream service returned an invalid response.",
                            status_code=502,
                        ) from None

                if idempotent and response.status_code in _RETRYABLE_STATUS_CODES:
                    logger.warning(
                        "Retryable Supabase status (path=%s, status=%d, attempt=%d/%d)",
                        path,
                        response.status_code,
                        attempt + 1,
                        attempts,
                    )
                    if attempt + 1 < attempts:
                        continue

                self._raise_for_status(path, response.status_code)

        if last_error is not None:
            raise last_error
        raise CvServiceError(
            "external",
            "Upstream service is temporarily unavailable.",
            status_code=502,
        )

    async def get_caller_identity(self, user_jwt: str) -> CallerIdentity:
        """Resolve the caller's auth user, profile id, and active org memberships under RLS."""
        headers = self._build_headers(user_jwt=user_jwt)
        user_data = await self._request(
            "GET",
            "/auth/v1/user",
            headers=headers,
            idempotent=True,
        )
        auth_user_id = user_data.get("id") if isinstance(user_data, dict) else None
        if not isinstance(auth_user_id, str) or not auth_user_id:
            raise CvServiceError("auth", "Authentication failed.", status_code=401)

        email = user_data.get("email") if isinstance(user_data.get("email"), str) else None

        profiles = await self._request(
            "GET",
            "/rest/v1/profiles",
            headers=headers,
            params={"select": "id", "auth_user_id": f"eq.{auth_user_id}", "limit": "1"},
            idempotent=True,
        )
        profile_id: str | None = None
        if isinstance(profiles, list) and profiles and isinstance(profiles[0], dict):
            raw_pid = profiles[0].get("id")
            if isinstance(raw_pid, str) and raw_pid:
                profile_id = raw_pid

        memberships: list[MembershipSummary] = []
        if profile_id is not None:
            rows = await self._request(
                "GET",
                "/rest/v1/memberships",
                headers=headers,
                params={
                    "select": "organization_id,role,status",
                    "user_id": f"eq.{profile_id}",
                    "status": "eq.active",
                },
                idempotent=True,
            )
            if isinstance(rows, list):
                memberships = [MembershipSummary.model_validate(row) for row in rows]

        return CallerIdentity(
            auth_user_id=auth_user_id,
            email=email,
            profile_id=profile_id,
            memberships=memberships,
        )

    async def lookup_products_by_barcode(
        self,
        user_jwt: str,
        organization_id: UUID,
        barcode: str,
    ) -> list[ProductMatch]:
        """Look up active products matching a barcode in one organization.

        Always returns a list because `products.barcode` is NOT unique in Postgres.
        """
        cleaned = barcode.strip()
        if not cleaned:
            raise CvServiceError("validation", "Barcode cannot be empty.", status_code=400)

        headers = self._build_headers(user_jwt=user_jwt)
        rows = await self._request(
            "GET",
            "/rest/v1/products",
            headers=headers,
            params={
                "select": (
                    "id,organization_id,sku,name,category,unit_of_measurement,barcode,is_active"
                ),
                "organization_id": f"eq.{organization_id}",
                "barcode": f"eq.{cleaned}",
                "is_active": "eq.true",
                "order": "name.asc",
            },
            idempotent=True,
        )
        if not isinstance(rows, list):
            raise CvServiceError(
                "external",
                "Upstream service returned an invalid product list.",
                status_code=502,
            )
        return [ProductMatch.model_validate(row) for row in rows]

    async def submit_cv_event(
        self,
        payload: CvEventPayload,
        *,
        user_jwt: str | None = None,
        integration_key: str | None = None,
    ) -> CvEventIngestResult:
        """Send a contract 1.0 CV event to ingest-cv-event.

        Safe to retry on transient network/5xx errors because the Edge Function
        deduplicates on `(organization_id, event_id)`.
        """
        headers = self._build_headers(user_jwt=user_jwt, integration_key=integration_key)
        data = await self._request(
            "POST",
            "/functions/v1/ingest-cv-event",
            headers=headers,
            json_body=payload.to_request_body(),
            idempotent=True,
        )
        result = CvEventIngestResult.model_validate(data)
        if result.auto_approve:
            logger.error("Unexpected auto_approve=true returned for event_id=%s", payload.event_id)
            raise CvServiceError(
                "external",
                "Upstream CV endpoint violated human-review policy.",
                status_code=502,
            )
        return result

    async def submit_expiry_status(
        self,
        user_jwt: str,
        payload: ExpiryStatusPayload,
    ) -> ExpiryStatusResult:
        """Send computed batch expiry status to ingest-expiry-status (JWT required)."""
        headers = self._build_headers(user_jwt=user_jwt)
        data = await self._request(
            "POST",
            "/functions/v1/ingest-expiry-status",
            headers=headers,
            json_body=payload.to_request_body(),
            idempotent=True,
        )
        return ExpiryStatusResult.model_validate(data)

    async def upload_scan_image(
        self,
        user_jwt: str,
        organization_id: UUID,
        scan_id: UUID,
        extension: str,
        content_type: str,
        data: bytes,
    ) -> str:
        """Upload capture image bytes to private `cv-scans` bucket under org folder prefix."""
        if extension not in (".jpg", ".png", ".webp"):
            raise CvServiceError("validation", "Invalid image extension.", status_code=400)

        storage_path = f"{organization_id}/{scan_id}/capture{extension}"
        headers = self._build_headers(user_jwt=user_jwt)
        headers["Content-Type"] = content_type
        headers["x-upsert"] = "false"

        await self._request(
            "POST",
            f"/storage/v1/object/cv-scans/{storage_path}",
            headers=headers,
            content=data,
            idempotent=False,
        )
        return storage_path

    async def create_cv_scan(
        self,
        user_jwt: str,
        record: dict[str, Any],
    ) -> dict[str, Any]:
        """Insert a `public.cv_scans` row under caller RLS and return the created row."""
        headers = self._build_headers(user_jwt=user_jwt)
        headers["Prefer"] = "return=representation"
        rows = await self._request(
            "POST",
            "/rest/v1/cv_scans",
            headers=headers,
            json_body=record,
            idempotent=False,
        )
        if not isinstance(rows, list) or not rows or not isinstance(rows[0], dict):
            raise CvServiceError(
                "external",
                "Upstream service returned an invalid scan record.",
                status_code=502,
            )
        return rows[0]

    async def get_cv_scan(self, user_jwt: str, scan_id: UUID) -> dict[str, Any] | None:
        """Fetch a single `public.cv_scans` row visible to the caller under RLS."""
        headers = self._build_headers(user_jwt=user_jwt)
        rows = await self._request(
            "GET",
            "/rest/v1/cv_scans",
            headers=headers,
            params={"select": "*", "id": f"eq.{scan_id}", "limit": "1"},
            idempotent=True,
        )
        if isinstance(rows, list) and rows and isinstance(rows[0], dict):
            return rows[0]
        return None

    async def update_cv_scan(
        self,
        user_jwt: str,
        scan_id: UUID,
        patch: dict[str, Any],
    ) -> dict[str, Any]:
        """Update a `public.cv_scans` row (corrections / linked_cv_event_id) under RLS."""
        headers = self._build_headers(user_jwt=user_jwt)
        headers["Prefer"] = "return=representation"
        rows = await self._request(
            "PATCH",
            "/rest/v1/cv_scans",
            headers=headers,
            params={"id": f"eq.{scan_id}"},
            json_body=patch,
            idempotent=False,
        )
        if not isinstance(rows, list) or not rows or not isinstance(rows[0], dict):
            raise CvServiceError(
                "permission",
                "Scan record could not be updated.",
                status_code=403,
            )
        return rows[0]

    async def list_cv_scans(
        self,
        user_jwt: str,
        organization_id: UUID,
        *,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """List recent `public.cv_scans` rows for an organization under caller RLS."""
        capped = max(1, min(limit, 200))
        headers = self._build_headers(user_jwt=user_jwt)
        rows = await self._request(
            "GET",
            "/rest/v1/cv_scans",
            headers=headers,
            params={
                "select": "*",
                "organization_id": f"eq.{organization_id}",
                "order": "created_at.desc",
                "limit": str(capped),
            },
            idempotent=True,
        )
        if not isinstance(rows, list):
            raise CvServiceError(
                "external",
                "Upstream service returned an invalid scans list.",
                status_code=502,
            )
        return [row for row in rows if isinstance(row, dict)]

    async def list_org_batches(
        self,
        user_jwt: str,
        organization_id: UUID,
    ) -> list[dict[str, Any]]:
        """List batches for an organization under caller RLS for expiry recomputation."""
        headers = self._build_headers(user_jwt=user_jwt)
        rows = await self._request(
            "GET",
            "/rest/v1/batches",
            headers=headers,
            params={
                "select": "id,product_id,batch_number,manufacturing_date,expiry_date",
                "organization_id": f"eq.{organization_id}",
                "order": "created_at.desc",
                "limit": "500",
            },
            idempotent=True,
        )
        if not isinstance(rows, list):
            raise CvServiceError(
                "external",
                "Upstream service returned an invalid batch list.",
                status_code=502,
            )
        return [row for row in rows if isinstance(row, dict)]
