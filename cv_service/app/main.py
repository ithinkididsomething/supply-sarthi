"""FastAPI application entry point for the SUPPLY SARTHI CV service (CV-0..CV-7)."""

import logging
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, File, Form, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.auth import CallerIdentity, get_bearer_token
from app.barcode import (
    BarcodeCandidate,
    FailureReason,
    decode_barcodes_detailed,
    validate_image_upload,
)
from app.barcode_utils import Gs1Fields
from app.confidence import (
    ConfidenceGateResult,
    compute_correction_summary,
    evaluate_confidence_gate,
)
from app.config import Settings, get_settings
from app.contracts import (
    CvEventDirection,
    CvEventIngestResult,
    CvEventPayload,
    ProductMatch,
)
from app.errors import CvServiceError
from app.expiry import compute_expiry_status, to_contract_payload
from app.logging_config import configure_logging
from app.packaging_ocr import (
    CrossCheckResult,
    OcrEngine,
    PackagingFields,
    RapidOcrEngine,
    cross_check_barcode_and_ocr,
    run_packaging_ocr,
)
from app.scale_reader import ScaleConsensus, aggregate_scale_readings, read_scale_frame
from app.supabase_client import SupabaseClient
from app.web_lookup import OpenFoodFactsClient, WebProductSuggestion

logger = logging.getLogger(__name__)

ScanType = Literal["barcode", "packaging", "scale"]


class HealthResponse(BaseModel):
    """Non-sensitive service status returned by GET /health."""

    status: Literal["ok"]
    service: str
    version: str
    environment: str
    confidence_threshold: float
    expiring_soon_days: int
    auto_approve: Literal[False]
    vlm_fallback_enabled: bool
    supported_scan_types: list[ScanType] = Field(
        default_factory=lambda: ["barcode", "packaging", "scale"]
    )


class AnalyzeResponse(BaseModel):
    """Unified confidence-scored suggestion returned by POST /v1/analyze."""

    scan_id: UUID
    scan_type: ScanType
    storage_path: str
    # Barcode fields (CV-2 / CV-2R: supports 1D + 2D symbologies)
    barcodes: list[BarcodeCandidate] = Field(default_factory=list)
    symbols: list[BarcodeCandidate] = Field(default_factory=list)
    selected_barcode: str | None = None
    failure_reason: FailureReason | None = None
    decode_ms: float | None = None
    gs1_suggestions: Gs1Fields | None = None
    product_matches: list[ProductMatch] = Field(default_factory=list)
    web_suggestion: WebProductSuggestion | None = None
    # Packaging OCR fields (CV-3)
    packaging: PackagingFields | None = None
    cross_check: CrossCheckResult | None = None
    # Scale fields (CV-6)
    scale: ScaleConsensus | None = None
    # Shared confidence gate (CV-4)
    field_confidences: dict[str, float]
    confidence_gate: ConfidenceGateResult
    low_confidence_flag: bool
    needs_human_confirmation: Literal[True] = True
    auto_approve: Literal[False] = False
    confidence_threshold: float


class ConfirmScanRequest(BaseModel):
    """Human-confirmed payload forwarded as contract 1.0 to ingest-cv-event."""

    organization_id: UUID
    product_id: UUID
    warehouse_id: UUID
    quantity: float = Field(gt=0, allow_inf_nan=False)
    direction: CvEventDirection = "inbound"
    batch_id: UUID | None = None
    location_id: UUID | None = None
    confirmed_barcode: str | None = None
    confirmed_fields: dict[str, Any] = Field(default_factory=dict)
    event_id: UUID | None = None
    notes: str = Field(default="", max_length=500)


class ConfirmScanResponse(BaseModel):
    """Result after logging corrections and queueing a pending_review CV event."""

    scan_id: UUID
    cv_event: CvEventIngestResult
    user_corrections: dict[str, dict[str, Any]]
    auto_approve: Literal[False] = False


class RecomputeExpiryRequest(BaseModel):
    """Request body for POST /v1/expiry/recompute."""

    organization_id: UUID
    expiring_soon_days: int | None = Field(default=None, ge=0, le=365)


class RecomputeExpiryResponse(BaseModel):
    """Summary of recomputed batch expiry statuses posted to ingest-expiry-status."""

    total_batches: int
    updated_count: int
    skipped_no_expiry: int
    counts: dict[str, int]
    expiring_soon_days: int


def _suggested_value_for_field(raw_fields: dict[str, Any], field_name: str) -> Any:
    if field_name == "barcode":
        return raw_fields.get("selected_barcode")
    if field_name in ("product_name", "batch_number", "mfg_date", "expiry_date", "net_weight"):
        pkg = raw_fields.get("packaging")
        if isinstance(pkg, dict):
            return pkg.get(field_name)
    if field_name == "weight_kg":
        scale = raw_fields.get("scale")
        if isinstance(scale, dict):
            return scale.get("weight_kg")
    return raw_fields.get(field_name)


def create_app(
    settings: Settings | None = None,
    supabase_client: SupabaseClient | None = None,
    web_lookup_client: OpenFoodFactsClient | None = None,
    ocr_engine: OcrEngine | None = None,
) -> FastAPI:
    """Build and configure the FastAPI application instance."""
    cfg = settings or get_settings()
    configure_logging(cfg.cv_log_level)

    sb_client = supabase_client or SupabaseClient(
        cfg.supabase_url,
        cfg.supabase_anon_key,
        timeout_seconds=cfg.cv_request_timeout_seconds,
    )
    web_client = web_lookup_client or OpenFoodFactsClient(
        cfg.cv_openfoodfacts_base_url,
        timeout_seconds=cfg.cv_web_lookup_timeout_seconds,
    )
    active_ocr: OcrEngine = ocr_engine or RapidOcrEngine()

    application = FastAPI(
        title="SUPPLY SARTHI CV Service",
        version=cfg.cv_service_version,
        description=(
            "Computer-vision and expiry-status service for SUPPLY SARTHI. "
            "Suggestions always go through human confirmation and pending_review."
        ),
    )

    @application.exception_handler(CvServiceError)
    async def handle_cv_service_error(_request: Request, exc: CvServiceError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.to_response_body())

    if cfg.cors_origins_list:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=cfg.cors_origins_list,
            allow_credentials=False,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type"],
        )

    @application.get("/health", response_model=HealthResponse, tags=["system"])
    def health_check() -> HealthResponse:
        """Report service readiness and public non-secret configuration."""
        return HealthResponse(
            status="ok",
            service=cfg.cv_service_name,
            version=cfg.cv_service_version,
            environment=cfg.cv_env,
            confidence_threshold=cfg.cv_confidence_threshold,
            expiring_soon_days=cfg.cv_expiring_soon_days,
            auto_approve=False,
            vlm_fallback_enabled=cfg.cv_vlm_fallback_enabled,
        )

    @application.get("/v1/me", response_model=CallerIdentity, tags=["auth"])
    async def who_am_i(
        token: Annotated[str, Depends(get_bearer_token)],
    ) -> CallerIdentity:
        """Verify caller JWT against Supabase Auth and return active org memberships."""
        return await sb_client.get_caller_identity(token)

    @application.post("/v1/analyze", response_model=AnalyzeResponse, tags=["cv"])
    async def analyze_image(
        token: Annotated[str, Depends(get_bearer_token)],
        organization_id: Annotated[UUID, Form()],
        file: Annotated[UploadFile | None, File()] = None,
        files: Annotated[list[UploadFile] | None, File()] = None,
        scan_type: Annotated[str, Form()] = "barcode",
        barcode_hint: Annotated[str | None, Form()] = None,
        unit_hint: Annotated[str, Form()] = "kg",
    ) -> AnalyzeResponse:
        """Analyze uploaded image(s) for 1D/2D barcode, packaging OCR, or scale weight."""
        if scan_type not in ("barcode", "packaging", "scale"):
            raise CvServiceError(
                "validation",
                f"Unsupported scan_type '{scan_type}'. Use barcode, packaging, or scale.",
                status_code=400,
            )

        uploads = list(files or []) + ([file] if file is not None else [])
        if not uploads:
            raise CvServiceError(
                "validation", "At least one image file is required.", status_code=400
            )
        if len(uploads) > 10:
            raise CvServiceError("validation", "Maximum 10 frames per request.", status_code=400)

        frames: list[tuple[bytes, str | None, str, str]] = []
        for upload in uploads:
            raw_bytes = await upload.read(cfg.cv_max_upload_bytes + 1)
            ext = validate_image_upload(
                upload.content_type, raw_bytes, max_bytes=cfg.cv_max_upload_bytes
            )
            norm_ct = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}[ext]
            frames.append((raw_bytes, upload.content_type, ext, norm_ct))

        primary_bytes, primary_ct, primary_ext, primary_norm_ct = frames[0]

        barcodes: list[BarcodeCandidate] = []
        selected_barcode: str | None = None
        failure_reason: FailureReason | None = None
        decode_ms: float | None = None
        gs1_suggestions: Gs1Fields | None = None
        product_matches: list[ProductMatch] = []
        web_suggestion: WebProductSuggestion | None = None
        packaging: PackagingFields | None = None
        cross_check: CrossCheckResult | None = None
        scale_result: ScaleConsensus | None = None
        field_confidences: dict[str, float] = {}
        extra_reasons: list[str] = []

        if scan_type == "barcode":
            outcome = decode_barcodes_detailed(
                primary_bytes,
                primary_ct,
                max_bytes=cfg.cv_max_upload_bytes,
                time_budget_ms=cfg.cv_barcode_time_budget_ms,
            )
            barcodes = outcome.symbols
            failure_reason = outcome.failure_reason
            decode_ms = outcome.elapsed_ms

            selected: BarcodeCandidate | None = barcodes[0] if barcodes else None
            # Try every normalized lookup variant across all decoded symbols so a matching
            # 1D EAN/UPC/Code128 or GS1 GTIN wins over an unrelated 2D label code.
            seen_variants: set[str] = set()
            for candidate in barcodes:
                if gs1_suggestions is None and candidate.gs1 is not None:
                    gs1_suggestions = candidate.gs1
                for variant in candidate.lookup_variants or [candidate.value]:
                    if variant in seen_variants:
                        continue
                    seen_variants.add(variant)
                    matches = await sb_client.lookup_products_by_barcode(
                        token, organization_id, variant
                    )
                    if matches:
                        selected = candidate
                        product_matches = matches
                        break
                if product_matches:
                    break

            selected_barcode = selected.value if selected else None
            if selected is not None and selected.check_digit_valid is False:
                extra_reasons.append("invalid_check_digit")
            if failure_reason is not None:
                extra_reasons.append(failure_reason)
            if selected_barcode is not None and not product_matches and cfg.cv_web_lookup_enabled:
                web_suggestion = await web_client.lookup(selected_barcode)

            barcode_conf = selected.confidence if selected else 0.0
            if len(product_matches) == 1:
                product_match_conf = 1.0
            elif len(product_matches) > 1:
                product_match_conf = 0.5
                extra_reasons.append("duplicate_barcode")
            else:
                product_match_conf = 0.0
                if selected_barcode is not None:
                    extra_reasons.append("no_org_product_match")

            field_confidences = {
                "barcode": barcode_conf,
                "product_match": product_match_conf,
            }
            if web_suggestion is not None:
                field_confidences["web_suggestion"] = web_suggestion.confidence

        elif scan_type == "packaging":
            packaging = run_packaging_ocr(
                primary_bytes,
                primary_ct,
                active_ocr,
                max_bytes=cfg.cv_max_upload_bytes,
            )
            field_confidences = dict(packaging.field_confidences)
            ref_name: str | None = None
            clean_hint = (barcode_hint or "").strip()
            if clean_hint:
                selected_barcode = clean_hint
                product_matches = await sb_client.lookup_products_by_barcode(
                    token, organization_id, clean_hint
                )
                if len(product_matches) == 1:
                    ref_name = product_matches[0].name
                elif cfg.cv_web_lookup_enabled and not product_matches:
                    web_suggestion = await web_client.lookup(clean_hint)
                    if web_suggestion is not None:
                        ref_name = web_suggestion.name
            cross_check = cross_check_barcode_and_ocr(
                packaging,
                barcode_value=clean_hint or None,
                reference_name=ref_name,
            )
            if cross_check.mismatch_warning:
                extra_reasons.append("barcode_ocr_mismatch")
                if "product_name" in field_confidences:
                    field_confidences["product_name"] = min(field_confidences["product_name"], 0.5)

        elif scan_type == "scale":
            unit_norm: Literal["kg", "g"] = "g" if unit_hint.strip().lower() == "g" else "kg"
            readings = [
                read_scale_frame(
                    f_bytes,
                    f_ct,
                    frame_index=idx,
                    unit_hint=unit_norm,
                    max_bytes=cfg.cv_max_upload_bytes,
                )
                for idx, (f_bytes, f_ct, _ext, _nct) in enumerate(frames)
            ]
            scale_result = aggregate_scale_readings(readings, unit_hint=unit_norm)
            field_confidences = {"weight_kg": scale_result.confidence}
            if len(frames) == 1:
                extra_reasons.append("single_scale_frame")

        gate = evaluate_confidence_gate(
            field_confidences,
            threshold=cfg.cv_confidence_threshold,
            extra_reasons=extra_reasons,
        )

        scan_id = uuid4()
        storage_path = await sb_client.upload_scan_image(
            token,
            organization_id,
            scan_id,
            primary_ext,
            primary_norm_ct,
            primary_bytes,
        )

        raw_fields_doc: dict[str, Any] = {
            "selected_barcode": selected_barcode,
            "barcodes": [c.model_dump(mode="json") for c in barcodes],
            "failure_reason": failure_reason,
            "decode_ms": decode_ms,
            "gs1_suggestions": gs1_suggestions.model_dump(mode="json") if gs1_suggestions else None,
            "product_match_ids": [str(p.id) for p in product_matches],
            "web_suggestion": web_suggestion.model_dump(mode="json") if web_suggestion else None,
            "packaging": packaging.model_dump(mode="json") if packaging else None,
            "cross_check": cross_check.model_dump(mode="json") if cross_check else None,
            "scale": scale_result.model_dump(mode="json") if scale_result else None,
            "gate_reasons": gate.reasons,
        }

        await sb_client.create_cv_scan(
            token,
            {
                "id": str(scan_id),
                "organization_id": str(organization_id),
                "scan_type": scan_type,
                "storage_path": storage_path,
                "raw_fields": raw_fields_doc,
                "field_confidences": field_confidences,
                "user_corrections": {},
                "low_confidence_flag": gate.low_confidence_flag,
            },
        )

        return AnalyzeResponse(
            scan_id=scan_id,
            scan_type=scan_type,  # type: ignore[arg-type]
            storage_path=storage_path,
            barcodes=barcodes,
            symbols=barcodes,
            selected_barcode=selected_barcode,
            failure_reason=failure_reason,
            decode_ms=decode_ms,
            gs1_suggestions=gs1_suggestions,
            product_matches=product_matches,
            web_suggestion=web_suggestion,
            packaging=packaging,
            cross_check=cross_check,
            scale=scale_result,
            field_confidences=field_confidences,
            confidence_gate=gate,
            low_confidence_flag=gate.low_confidence_flag,
            confidence_threshold=cfg.cv_confidence_threshold,
        )

    @application.post(
        "/v1/scans/{scan_id}/confirm",
        response_model=ConfirmScanResponse,
        tags=["cv"],
    )
    async def confirm_scan(
        scan_id: UUID,
        body: ConfirmScanRequest,
        token: Annotated[str, Depends(get_bearer_token)],
    ) -> ConfirmScanResponse:
        """Log human corrections on any scan mode and queue contract 1.0 `pending_review`."""
        scan_row = await sb_client.get_cv_scan(token, scan_id)
        if scan_row is None:
            raise CvServiceError("validation", "Scan record not found.", status_code=404)

        if str(scan_row.get("organization_id")) != str(body.organization_id):
            raise CvServiceError(
                "permission",
                "Scan record does not belong to this organization.",
                status_code=403,
            )

        raw_fields = scan_row.get("raw_fields")
        raw_fields_dict = raw_fields if isinstance(raw_fields, dict) else {}
        field_confs = scan_row.get("field_confidences")
        field_confs_dict = field_confs if isinstance(field_confs, dict) else {}
        scan_type = str(scan_row.get("scan_type") or "barcode")

        corrections: dict[str, dict[str, Any]] = {}
        confirmed_map = dict(body.confirmed_fields)
        if body.confirmed_barcode is not None:
            confirmed_map["barcode"] = body.confirmed_barcode.strip()

        for field_name, confirmed_val in confirmed_map.items():
            suggested_val = _suggested_value_for_field(raw_fields_dict, field_name)
            if confirmed_val != suggested_val and not (
                suggested_val is None
                and (confirmed_val is None or str(confirmed_val).strip() == "")
            ):
                corrections[field_name] = {
                    "suggested": suggested_val,
                    "confirmed": confirmed_val,
                }

        numeric_confs = [
            float(v)
            for v in field_confs_dict.values()
            if isinstance(v, (int, float)) and 0.0 <= float(v) <= 1.0
        ]
        event_confidence = round(min(numeric_confs), 4) if numeric_confs else 0.0

        extra_meta: dict[str, Any] = {
            "scan_id": str(scan_id),
            "scan_type": scan_type,
            "storage_path": scan_row.get("storage_path"),
            "barcode": confirmed_map.get("barcode", raw_fields_dict.get("selected_barcode")),
            "field_confidences": field_confs_dict,
            "confirmed_fields": confirmed_map,
            "has_corrections": bool(corrections),
            "notes": body.notes.strip(),
        }

        event_payload = CvEventPayload(
            organization_id=body.organization_id,
            event_id=body.event_id or uuid4(),
            event_type=f"{scan_type}_scan" if not scan_type.endswith("_scan") else scan_type,
            product_id=body.product_id,
            batch_id=body.batch_id,
            quantity=body.quantity,
            direction=body.direction,
            warehouse_id=body.warehouse_id,
            location_id=body.location_id,
            occurred_at=datetime.now(UTC),
            confidence=event_confidence,
            extra_metadata=extra_meta,
        )

        cv_event = await sb_client.submit_cv_event(event_payload, user_jwt=token)
        await sb_client.update_cv_scan(
            token,
            scan_id,
            {
                "user_corrections": corrections,
                "linked_cv_event_id": str(cv_event.id) if cv_event.id is not None else None,
            },
        )

        return ConfirmScanResponse(
            scan_id=scan_id,
            cv_event=cv_event,
            user_corrections=corrections,
        )

    @application.get("/v1/scans", tags=["cv"])
    async def list_scans(
        token: Annotated[str, Depends(get_bearer_token)],
        organization_id: Annotated[UUID, Query()],
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ) -> list[dict[str, Any]]:
        """List recent CV scans for one organization under caller RLS."""
        return await sb_client.list_cv_scans(token, organization_id, limit=limit)

    @application.get("/v1/metrics/corrections", tags=["evaluation"])
    async def get_correction_metrics(
        token: Annotated[str, Depends(get_bearer_token)],
        organization_id: Annotated[UUID, Query()],
        limit: Annotated[int, Query(ge=1, le=200)] = 200,
    ) -> dict[str, Any]:
        """Return honest correction and low-confidence stats across recent org scans."""
        rows = await sb_client.list_cv_scans(token, organization_id, limit=limit)
        return compute_correction_summary(rows)

    @application.post(
        "/v1/expiry/recompute",
        response_model=RecomputeExpiryResponse,
        tags=["expiry"],
    )
    async def recompute_expiry(
        body: RecomputeExpiryRequest,
        token: Annotated[str, Depends(get_bearer_token)],
    ) -> RecomputeExpiryResponse:
        """Recompute batch expiry statuses via CV-5 engine and post to ingest-expiry-status."""
        threshold = (
            body.expiring_soon_days
            if body.expiring_soon_days is not None
            else cfg.cv_expiring_soon_days
        )
        batches = await sb_client.list_org_batches(token, body.organization_id)
        counts = {"ok": 0, "expiring_soon": 0, "expired": 0}
        skipped = 0
        updated = 0

        for batch in batches:
            raw_exp = batch.get("expiry_date")
            raw_id = batch.get("id")
            if not isinstance(raw_exp, str) or not isinstance(raw_id, str):
                skipped += 1
                continue
            try:
                exp_date = date.fromisoformat(raw_exp)
                batch_uuid = UUID(raw_id)
            except ValueError:
                skipped += 1
                continue
            computed = compute_expiry_status(exp_date, expiring_soon_days=threshold)
            await sb_client.submit_expiry_status(token, to_contract_payload(batch_uuid, computed))
            counts[computed.status] += 1
            updated += 1

        return RecomputeExpiryResponse(
            total_batches=len(batches),
            updated_count=updated,
            skipped_no_expiry=skipped,
            counts=counts,
            expiring_soon_days=threshold,
        )

    logger.info(
        "Initialized %s v%s (env=%s, threshold=%.2f, expiring_soon=%dd, vlm_fallback=%s)",
        cfg.cv_service_name,
        cfg.cv_service_version,
        cfg.cv_env,
        cfg.cv_confidence_threshold,
        cfg.cv_expiring_soon_days,
        cfg.cv_vlm_fallback_enabled,
    )
    return application


app = create_app()
