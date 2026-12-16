"""Packaging OCR extraction and barcode-vs-OCR cross-check (CV-3).

Uses RapidOCR (ONNX Runtime) behind a pluggable `OcrEngine` protocol so unit
tests run fast and deterministically while production/local scans run real OCR
on CPU (or GPU when `onnxruntime-gpu` is installed).
"""

import calendar
import re
from datetime import date, timedelta
from typing import Any, Literal, Protocol

import cv2
import numpy as np
from pydantic import BaseModel, Field
from rapidfuzz import fuzz

from app.barcode import DEFAULT_MAX_UPLOAD_BYTES, validate_image_upload
from app.errors import CvServiceError

_MONTHS: dict[str, int] = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}

_NET_WEIGHT_RE = re.compile(
    r"(?:net\s*(?:wt\.?|weight|vol\.?|qty\.?|quantity)\s*[:.-]?\s*)?"
    r"(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|grams?|ml|l|ltr|litre|liters?|pcs)\b",
    re.IGNORECASE,
)
_NET_LABEL_RE = re.compile(r"\bnet\s*(?:wt\.?|weight|vol\.?|qty\.?|quantity)\b", re.IGNORECASE)
_BATCH_RE = re.compile(
    r"\b(?:batch(?:\s*no\.?|\s*number)?|b\.?\s*no\.?|lot(?:\s*no\.?)?|bn)\s*[:.#-]?\s*"
    r"([A-Za-z0-9][A-Za-z0-9/_-]{1,30})\b",
    re.IGNORECASE,
)
_MFG_LABEL_RE = re.compile(r"\b(?:mfg|mfd|pkd|packed|manufactured)(?:\s*date|\s*dt\.?)?\b", re.I)
_EXP_LABEL_RE = re.compile(r"\b(?:exp|expiry|use\s*by|best\s*before)(?:\s*date|\s*dt\.?)?\b", re.I)
_BEST_BEFORE_REL_RE = re.compile(
    r"\bbest\s*before\s+(\d{1,2})\s+(day|days|month|months|year|years)\b",
    re.IGNORECASE,
)
_METADATA_LINE_RE = re.compile(
    r"\b(?:mrp|rs\.?|inr|fssai|lic\.?\s*no|ingredients?|allergen|batch|b\.?\s*no|lot|"
    r"mfg|mfd|pkd|exp|expiry|best\s*before|use\s*by|net\s*wt|net\s*weight|customer\s*care|"
    r"email|www\.|http|barcode|manufactured\s*by)\b",
    re.IGNORECASE,
)
_FULL_DATE_RE = re.compile(
    r"\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b"
    r"|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b"
    r"|\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{2,4})\b"
)
_MONTH_YEAR_RE = re.compile(r"\b(\d{1,2})[-/.](\d{4})\b|\b([A-Za-z]{3,9})\s+(\d{2,4})\b")


class OcrLine(BaseModel):
    """One recognized text line with OCR confidence in [0, 1]."""

    text: str
    confidence: float = Field(ge=0.0, le=1.0)


class OcrEngine(Protocol):
    """Pluggable OCR backend protocol."""

    def extract_lines(self, image: np.ndarray) -> list[OcrLine]:
        """Extract recognized text lines from a BGR OpenCV image."""
        ...


class RapidOcrEngine:
    """Lazy-initialized RapidOCR (ONNX Runtime) backend."""

    def __init__(self) -> None:
        self._ocr: Any | None = None

    def _ensure_loaded(self) -> Any:
        if self._ocr is None:
            from rapidocr_onnxruntime import RapidOCR

            self._ocr = RapidOCR()
        return self._ocr

    def extract_lines(self, image: np.ndarray) -> list[OcrLine]:
        engine = self._ensure_loaded()
        raw_result, _elapsed = engine(image)
        if not raw_result:
            return []
        lines: list[OcrLine] = []
        for entry in raw_result:
            if not isinstance(entry, (list, tuple)) or len(entry) < 3:
                continue
            text = str(entry[1]).strip()
            try:
                conf = float(entry[2])
            except (TypeError, ValueError):
                conf = 0.0
            if text:
                lines.append(OcrLine(text=text, confidence=max(0.0, min(1.0, conf))))
        return lines


class ParsedWeight(BaseModel):
    """Printed pack net weight — explicitly NOT total stock quantity."""

    raw: str
    value: float
    unit: Literal["g", "kg", "ml", "l", "pcs"]
    normalized_value: float
    normalized_unit: Literal["kg", "l", "pcs"]
    warning: Literal["pack_size_only_not_stock_quantity"] = "pack_size_only_not_stock_quantity"


class PackagingFields(BaseModel):
    """Structured fields parsed from packaging OCR lines."""

    product_name: str | None = None
    net_weight: ParsedWeight | None = None
    mfg_date: date | None = None
    expiry_date: date | None = None
    batch_number: str | None = None
    expiry_derived_from_best_before: bool = False
    raw_lines: list[OcrLine] = Field(default_factory=list)
    field_confidences: dict[str, float] = Field(default_factory=dict)


class CrossCheckResult(BaseModel):
    """Comparison between barcode lookup product name and packaging OCR name."""

    barcode_value: str | None = None
    reference_name: str | None = None
    ocr_name: str | None = None
    name_similarity: float | None = None
    mismatch_warning: bool = False
    message: str


def _normalize_year(raw_year: int) -> int:
    if raw_year < 100:
        return 2000 + raw_year
    return raw_year


def _safe_date(year: int, month: int, day: int) -> date | None:
    try:
        if 1990 <= year <= 2100:
            return date(year, month, day)
    except ValueError:
        return None
    return None


def _parse_date_from_text(text: str, *, prefer_end_of_month: bool = False) -> date | None:
    match = _FULL_DATE_RE.search(text)
    if match:
        if match.group(1):
            return _safe_date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
        if match.group(4):
            return _safe_date(
                _normalize_year(int(match.group(6))),
                int(match.group(5)),
                int(match.group(4)),
            )
        if match.group(7):
            month = _MONTHS.get(match.group(8).lower())
            if month is not None:
                return _safe_date(
                    _normalize_year(int(match.group(9))),
                    month,
                    int(match.group(7)),
                )

    my_match = _MONTH_YEAR_RE.search(text)
    if my_match:
        if my_match.group(1):
            month, year = int(my_match.group(1)), int(my_match.group(2))
        else:
            month_val = _MONTHS.get(my_match.group(3).lower())
            if month_val is None:
                return None
            month, year = month_val, _normalize_year(int(my_match.group(4)))
        if 1 <= month <= 12 and 1990 <= year <= 2100:
            day = calendar.monthrange(year, month)[1] if prefer_end_of_month else 1
            return _safe_date(year, month, day)
    return None


def _add_months(src: date, months: int) -> date:
    total = (src.year * 12 + (src.month - 1)) + months
    year = total // 12
    month = (total % 12) + 1
    day = min(src.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def _parse_weight(text: str) -> ParsedWeight | None:
    match = _NET_WEIGHT_RE.search(text)
    if not match:
        return None
    val = float(match.group(1))
    raw_unit = match.group(2).lower()
    if raw_unit in ("kg", "kgs"):
        return ParsedWeight(
            raw=match.group(0).strip(),
            value=val,
            unit="kg",
            normalized_value=round(val, 4),
            normalized_unit="kg",
        )
    if raw_unit in ("g", "gm", "gms", "gram", "grams"):
        return ParsedWeight(
            raw=match.group(0).strip(),
            value=val,
            unit="g",
            normalized_value=round(val / 1000.0, 4),
            normalized_unit="kg",
        )
    if raw_unit == "ml":
        return ParsedWeight(
            raw=match.group(0).strip(),
            value=val,
            unit="ml",
            normalized_value=round(val / 1000.0, 4),
            normalized_unit="l",
        )
    if raw_unit in ("l", "ltr", "litre", "liter", "liters"):
        return ParsedWeight(
            raw=match.group(0).strip(),
            value=val,
            unit="l",
            normalized_value=round(val, 4),
            normalized_unit="l",
        )
    return ParsedWeight(
        raw=match.group(0).strip(),
        value=val,
        unit="pcs",
        normalized_value=val,
        normalized_unit="pcs",
    )


def parse_packaging_fields(lines: list[OcrLine]) -> PackagingFields:
    """Extract product name, net weight, batch, mfg date, and expiry date from OCR lines."""
    field_confs: dict[str, float] = {}
    net_weight: ParsedWeight | None = None
    weight_is_labeled = False
    batch_number: str | None = None
    mfg_date: date | None = None
    expiry_date: date | None = None
    best_before_rel: tuple[int, str, float] | None = None
    name_candidates: list[tuple[float, str, float]] = []

    for line in lines:
        txt = line.text.strip()
        conf = round(line.confidence, 4)
        if not txt:
            continue

        # Net weight (prefer explicitly labeled "NET WT" lines)
        is_labeled_w = bool(_NET_LABEL_RE.search(txt))
        parsed_w = _parse_weight(txt)
        if parsed_w is not None and (
            net_weight is None or (is_labeled_w and not weight_is_labeled)
        ):
            net_weight = parsed_w
            weight_is_labeled = is_labeled_w
            field_confs["net_weight"] = conf if is_labeled_w else min(conf, 0.82)

        # Batch number
        if batch_number is None:
            b_match = _BATCH_RE.search(txt)
            if b_match:
                batch_number = b_match.group(1).strip()
                field_confs["batch_number"] = conf

        # MFG date
        if mfg_date is None and _MFG_LABEL_RE.search(txt):
            parsed_mfg = _parse_date_from_text(txt, prefer_end_of_month=False)
            if parsed_mfg is not None:
                mfg_date = parsed_mfg
                field_confs["mfg_date"] = conf

        # EXP / Best Before date
        if _EXP_LABEL_RE.search(txt):
            if expiry_date is None:
                parsed_exp = _parse_date_from_text(txt, prefer_end_of_month=True)
                if parsed_exp is not None:
                    expiry_date = parsed_exp
                    field_confs["expiry_date"] = conf
            if best_before_rel is None:
                rel_match = _BEST_BEFORE_REL_RE.search(txt)
                if rel_match:
                    best_before_rel = (int(rel_match.group(1)), rel_match.group(2).lower(), conf)

        # Product name candidate (skip metadata/numeric lines)
        alpha_count = sum(1 for ch in txt if ch.isalpha())
        if alpha_count >= 3 and not _METADATA_LINE_RE.search(txt) and not _NET_LABEL_RE.search(txt):
            # Ignore lines that are purely a date or pure weight
            if parsed_w is not None and len(txt) <= len(parsed_w.raw) + 2:
                continue
            score = conf * min(len(txt), 40)
            name_candidates.append((score, txt, conf))

    derived = False
    if expiry_date is None and mfg_date is not None and best_before_rel is not None:
        amount, unit, rel_conf = best_before_rel
        if unit.startswith("day"):
            expiry_date = mfg_date + timedelta(days=amount)
        elif unit.startswith("month"):
            expiry_date = _add_months(mfg_date, amount)
        elif unit.startswith("year"):
            expiry_date = _add_months(mfg_date, amount * 12)
        derived = True
        # Derived expiry capped below 0.85 so a human verifies the math
        field_confs["expiry_date"] = round(
            min(rel_conf, field_confs.get("mfg_date", rel_conf), 0.80), 4
        )

    product_name: str | None = None
    if name_candidates:
        name_candidates.sort(key=lambda item: item[0], reverse=True)
        _, product_name, name_conf = name_candidates[0]
        field_confs["product_name"] = name_conf

    return PackagingFields(
        product_name=product_name,
        net_weight=net_weight,
        mfg_date=mfg_date,
        expiry_date=expiry_date,
        batch_number=batch_number,
        expiry_derived_from_best_before=derived,
        raw_lines=lines,
        field_confidences=field_confs,
    )


def cross_check_barcode_and_ocr(
    ocr_fields: PackagingFields,
    *,
    barcode_value: str | None = None,
    reference_name: str | None = None,
    similarity_threshold: float = 0.55,
) -> CrossCheckResult:
    """Fuzzy-compare barcode reference product name against OCR product name."""
    if not reference_name or not ocr_fields.product_name:
        return CrossCheckResult(
            barcode_value=barcode_value,
            reference_name=reference_name,
            ocr_name=ocr_fields.product_name,
            name_similarity=None,
            mismatch_warning=False,
            message="Insufficient product-name data for cross-check.",
        )

    score = round(
        fuzz.token_set_ratio(reference_name.lower(), ocr_fields.product_name.lower()) / 100.0, 4
    )
    mismatch = score < similarity_threshold
    msg = (
        f"Possible mismatch between barcode product ('{reference_name}') "
        f"and package text ('{ocr_fields.product_name}'). Please verify."
        if mismatch
        else "Package text matches barcode product."
    )
    return CrossCheckResult(
        barcode_value=barcode_value,
        reference_name=reference_name,
        ocr_name=ocr_fields.product_name,
        name_similarity=score,
        mismatch_warning=mismatch,
        message=msg,
    )


def run_packaging_ocr(
    data: bytes,
    content_type: str | None,
    engine: OcrEngine,
    *,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> PackagingFields:
    """Validate uploaded packaging image, run OCR engine, and parse structured fields."""
    validate_image_upload(content_type, data, max_bytes=max_bytes)
    buffer = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise CvServiceError(
            "validation",
            "Could not decode image bytes. Ensure the file is a valid image.",
            status_code=400,
        )
    lines = engine.extract_lines(image)
    return parse_packaging_fields(lines)
