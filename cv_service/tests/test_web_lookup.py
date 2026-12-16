"""Tests for OpenFoodFacts web lookup (always suggestion-only, confidence 0.70)."""

import httpx
import pytest

from app.web_lookup import WEB_SUGGESTION_CONFIDENCE, OpenFoodFactsClient


@pytest.mark.anyio
async def test_openfoodfacts_returns_low_confidence_suggestion() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/v2/product/8901234567890.json"
        return httpx.Response(
            200,
            json={
                "status": 1,
                "product": {
                    "product_name": "Demo Masala Oats",
                    "brands": "Sample Brand",
                    "quantity": "500 g",
                    "categories": "Breakfast",
                },
            },
        )

    client = OpenFoodFactsClient(transport=httpx.MockTransport(handler))
    result = await client.lookup("8901234567890")

    assert result is not None
    assert result.source == "openfoodfacts"
    assert result.suggestion_only is True
    assert result.name == "Demo Masala Oats"
    assert result.brand == "Sample Brand"
    assert result.quantity_label == "500 g"
    assert result.confidence == WEB_SUGGESTION_CONFIDENCE
    assert result.confidence < 0.85


@pytest.mark.anyio
async def test_openfoodfacts_returns_none_on_miss_or_error() -> None:
    miss = OpenFoodFactsClient(
        transport=httpx.MockTransport(lambda _r: httpx.Response(200, json={"status": 0}))
    )
    assert await miss.lookup("8901234567890") is None

    def fail(req: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timeout", request=req)

    timeout_client = OpenFoodFactsClient(transport=httpx.MockTransport(fail))
    assert await timeout_client.lookup("8901234567890") is None

    # Path traversal attempt never sends a request
    assert await miss.lookup("../secret") is None
