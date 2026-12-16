"""Smoke tests for GET /health and environment configuration."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.main import create_app


def test_health_returns_ok_and_safe_defaults() -> None:
    app = create_app(Settings(_env_file=None))
    client = TestClient(app)

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "supply-sarthi-cv-service",
        "version": "0.1.0",
        "environment": "local",
        "confidence_threshold": 0.85,
        "expiring_soon_days": 7,
        "auto_approve": False,
        "vlm_fallback_enabled": False,
        "supported_scan_types": ["barcode", "packaging", "scale", "fruit"],
    }


def test_health_never_exposes_supabase_anon_key() -> None:
    sentinel = "local-anon-sentinel-do-not-expose"
    settings = Settings(_env_file=None, supabase_anon_key=sentinel)
    client = TestClient(create_app(settings))

    response = client.get("/health")

    assert response.status_code == 200
    assert sentinel not in response.text


@pytest.mark.parametrize("bad_threshold", [-0.01, 1.01, 2.0])
def test_settings_reject_out_of_range_confidence_threshold(bad_threshold: float) -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cv_confidence_threshold=bad_threshold)


def test_settings_parse_cors_origins_list() -> None:
    settings = Settings(
        _env_file=None,
        cv_cors_origins=" http://localhost:5173 , , https://example.local ",
    )
    assert settings.cors_origins_list == ["http://localhost:5173", "https://example.local"]
