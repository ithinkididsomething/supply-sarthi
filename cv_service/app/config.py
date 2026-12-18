"""Environment-based configuration for the SUPPLY SARTHI CV service.

Only non-secret or local public settings are defined here.
No privileged admin role key belongs in this service (see AGENTS.md §3.5 and CV-D12).
"""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime settings loaded from environment variables or `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    cv_service_name: str = "supply-sarthi-cv-service"
    cv_service_version: str = "0.1.0"
    cv_env: Literal["local", "development", "staging", "production"] = "local"
    cv_host: str = "127.0.0.1"
    cv_port: int = Field(default=8000, ge=1, le=65535)
    cv_log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    # Matches CV_CONFIDENCE_THRESHOLD in supabase/functions/ingest-cv-event/index.ts
    cv_confidence_threshold: float = Field(default=0.85, ge=0.0, le=1.0)
    cv_cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Public Supabase endpoint & anon key only (RLS still applies via caller JWT)
    supabase_url: str = "http://127.0.0.1:54321"
    supabase_anon_key: str = ""
    cv_request_timeout_seconds: float = Field(default=10.0, gt=0.0, le=60.0)

    # Off by default pending explicit approval (CV-D16)
    cv_vlm_fallback_enabled: bool = False

    # CV-2 / CV-2R barcode scanning & optional web suggestion lookup (suggestion only, CV-D5)
    cv_max_upload_bytes: int = Field(default=10 * 1024 * 1024, gt=0, le=50 * 1024 * 1024)
    cv_barcode_time_budget_ms: int = Field(default=1500, ge=100, le=10000)
    cv_web_lookup_enabled: bool = True
    cv_openfoodfacts_base_url: str = "https://world.openfoodfacts.org"
    cv_web_lookup_timeout_seconds: float = Field(default=5.0, gt=0.0, le=30.0)

    # CV-5 expiry status engine threshold (days remaining <= N => expiring_soon)
    cv_expiring_soon_days: int = Field(default=7, ge=0, le=365)

    @property
    def cors_origins_list(self) -> list[str]:
        """Return cleaned, non-empty CORS origin URLs."""
        return [origin.strip() for origin in self.cv_cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings instance for the process."""
    return Settings()
