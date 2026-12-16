"""Optional OpenFoodFacts barcode lookup — always treated as a suggestion only.

Per decision CV-D5, web data never auto-creates or overwrites `public.products`.
Returned suggestions carry confidence 0.70 (below 0.85 threshold) so a human
always reviews and confirms before saving.
"""

import logging
import re
from typing import Literal

import httpx
from pydantic import BaseModel

logger = logging.getLogger(__name__)

WEB_SUGGESTION_CONFIDENCE = 0.70
_SAFE_BARCODE_RE = re.compile(r"^[A-Za-z0-9_-]{3,64}$")


class WebProductSuggestion(BaseModel):
    """Unverified external product metadata returned as a human-review suggestion."""

    source: Literal["openfoodfacts"] = "openfoodfacts"
    suggestion_only: Literal[True] = True
    barcode: str
    name: str | None = None
    brand: str | None = None
    quantity_label: str | None = None
    categories: str | None = None
    confidence: float = WEB_SUGGESTION_CONFIDENCE


class OpenFoodFactsClient:
    """Async lookup client against OpenFoodFacts API v2 with graceful failure."""

    def __init__(
        self,
        base_url: str = "https://world.openfoodfacts.org",
        *,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.transport = transport

    async def lookup(self, barcode: str) -> WebProductSuggestion | None:
        """Return a suggestion for `barcode`, or None if unavailable/not found."""
        cleaned = barcode.strip()
        if not _SAFE_BARCODE_RE.match(cleaned):
            return None

        headers = {"User-Agent": "SupplySarthiCV/0.1 (dev-prototype)"}
        params = {"fields": "product_name,brands,quantity,categories"}

        try:
            async with httpx.AsyncClient(
                base_url=self.base_url,
                timeout=self.timeout_seconds,
                transport=self.transport,
            ) as client:
                response = await client.get(
                    f"/api/v2/product/{cleaned}.json",
                    headers=headers,
                    params=params,
                )
        except httpx.HTTPError as exc:
            logger.warning("OpenFoodFacts lookup failed (type=%s)", type(exc).__name__)
            return None

        if response.status_code != 200:
            return None

        try:
            data = response.json()
        except ValueError:
            return None

        if not isinstance(data, dict) or data.get("status") != 1:
            return None

        product = data.get("product")
        if not isinstance(product, dict):
            return None

        def _clean(key: str) -> str | None:
            raw = product.get(key)
            if isinstance(raw, str) and raw.strip():
                return raw.strip()
            return None

        return WebProductSuggestion(
            barcode=cleaned,
            name=_clean("product_name"),
            brand=_clean("brands"),
            quantity_label=_clean("quantity"),
            categories=_clean("categories"),
            confidence=WEB_SUGGESTION_CONFIDENCE,
        )
