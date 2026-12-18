"""Barcode normalization, EAN/UPC check-digit validation, and GS1 AI parsing."""

import calendar
import re
from datetime import date

from pydantic import BaseModel

_GS1_SYMBOLOGY_PREFIXES = ("]C1", "]e0", "]d2", "]Q3", "]J1")
_HRI_AI_RE = re.compile(r"\((\d{2,4})\)([^()]*)")

# Fixed-length GS1 Application Identifiers supported for packaged goods
_FIXED_LENGTH_AIS: dict[str, int] = {
    "00": 18,  # SSCC
    "01": 14,  # GTIN
    "02": 14,  # CONTENT GTIN
    "11": 6,  # Production / mfg date (YYMMDD)
    "12": 6,  # Due date
    "13": 6,  # Packaging date
    "15": 6,  # Best before date
    "16": 6,  # Sell by date
    "17": 6,  # Expiration date (YYMMDD)
}
_VARIABLE_LENGTH_AIS = frozenset({"10", "21", "22", "30", "37"})


class Gs1Fields(BaseModel):
    """Structured GS1 Application Identifier suggestions parsed from a barcode."""

    gtin: str | None = None
    batch_number: str | None = None
    mfg_date: date | None = None
    expiry_date: date | None = None
    serial: str | None = None
    raw_ais: dict[str, str] = {}
    confidence: float = 0.98


def normalize_barcode_text(value: str) -> str:
    """Trim surrounding whitespace/CR/LF while preserving internal GS1 FNC1 separators."""
    return value.strip(" \t\r\n")


def compute_gs1_check_digit(body_digits: str) -> int:
    """Compute standard GS1 modulo-10 check digit for EAN-8/EAN-13/UPC-A/GTIN-14."""
    total = 0
    for idx, ch in enumerate(reversed(body_digits)):
        weight = 3 if idx % 2 == 0 else 1
        total += int(ch) * weight
    return (10 - (total % 10)) % 10


def expand_upce_to_upca(upce: str) -> str | None:
    """Expand an 8-digit UPC-E (leading 0/1 + 6 digits + check) to 12-digit UPC-A."""
    if len(upce) != 8 or not upce.isdigit() or upce[0] not in ("0", "1"):
        return None
    ns, d1, d2, d3, d4, d5, d6, chk = upce
    if d6 in ("0", "1", "2"):
        body = f"{ns}{d1}{d2}{d6}0000{d3}{d4}{d5}"
    elif d6 == "3":
        body = f"{ns}{d1}{d2}{d3}00000{d4}{d5}"
    elif d6 == "4":
        body = f"{ns}{d1}{d2}{d3}{d4}00000{d5}"
    else:
        body = f"{ns}{d1}{d2}{d3}{d4}{d5}0000{d6}"
    return f"{body}{chk}"


def validate_ean_upc_check_digit(text: str, fmt: str) -> bool | None:
    """Validate EAN/UPC/GTIN check digit.

    Returns `True` if valid, `False` if invalid (never discarded), or `None` when
    the symbology does not use an EAN/UPC modulo-10 check digit.
    """
    cleaned = normalize_barcode_text(text)
    fmt_key = fmt.strip().upper().replace("-", "").replace("_", "")

    if fmt_key in ("EAN13", "EAN8", "UPCA", "GTIN14", "ITF14"):
        expected_len = {"EAN13": 13, "EAN8": 8, "UPCA": 12, "GTIN14": 14, "ITF14": 14}[fmt_key]
        if len(cleaned) != expected_len or not cleaned.isdigit():
            return False
        return compute_gs1_check_digit(cleaned[:-1]) == int(cleaned[-1])

    if fmt_key == "UPCE":
        if len(cleaned) in (12, 13) and cleaned.isdigit():
            # zxing-cpp 3.2.2 expands UPC-E to 13-digit GTIN-13 by default
            return compute_gs1_check_digit(cleaned[:-1]) == int(cleaned[-1])
        expanded = expand_upce_to_upca(cleaned)
        if expanded is None:
            return False
        return compute_gs1_check_digit(expanded[:-1]) == int(expanded[-1])

    return None


def generate_lookup_variants(text: str, fmt: str) -> list[str]:
    """Generate unique barcode lookup variants for `products.barcode` matching."""
    cleaned = normalize_barcode_text(text)
    if not cleaned:
        return []

    variants: list[str] = [cleaned]
    fmt_key = fmt.strip().upper().replace("-", "").replace("_", "")

    def _add(val: str | None) -> None:
        if val and val not in variants:
            variants.append(val)

    if cleaned.isdigit():
        if fmt_key == "UPCE" and len(cleaned) == 8:
            upca = expand_upce_to_upca(cleaned)
            _add(upca)
            if upca:
                _add(f"0{upca}")
                _add(f"00{upca}")
        elif len(cleaned) == 12:
            # UPC-A <-> EAN-13 <-> GTIN-14
            _add(f"0{cleaned}")
            _add(f"00{cleaned}")
        elif len(cleaned) == 13:
            _add(f"0{cleaned}")
            if cleaned.startswith("0"):
                _add(cleaned[1:])
        elif len(cleaned) == 14:
            if cleaned.startswith("0"):
                _add(cleaned[1:])
            if cleaned.startswith("00"):
                _add(cleaned[2:])
        elif len(cleaned) == 8 and fmt_key == "EAN8":
            _add(cleaned.zfill(13))
            _add(cleaned.zfill(14))

    return variants


def _parse_gs1_yymmdd(raw: str) -> date | None:
    """Parse GS1 YYMMDD date. Per GS1 spec, day `00` means last day of the month."""
    if len(raw) != 6 or not raw.isdigit():
        return None
    yy = int(raw[0:2])
    mm = int(raw[2:4])
    dd = int(raw[4:6])
    if not (1 <= mm <= 12):
        return None
    year = 2000 + yy if yy < 80 else 1900 + yy
    if dd == 0:
        dd = calendar.monthrange(year, mm)[1]
    try:
        return date(year, mm, dd)
    except ValueError:
        return None


def _parse_raw_gs1_stream(stream: str) -> dict[str, str]:
    ais: dict[str, str] = {}
    pos = 0
    n = len(stream)
    while pos < n:
        if stream[pos] == "\x1d":
            pos += 1
            continue
        ai = stream[pos : pos + 2]
        if ai in _FIXED_LENGTH_AIS:
            length = _FIXED_LENGTH_AIS[ai]
            val = stream[pos + 2 : pos + 2 + length]
            if len(val) != length:
                break
            ais[ai] = val
            pos += 2 + length
        elif ai in _VARIABLE_LENGTH_AIS:
            end = stream.find("\x1d", pos + 2)
            if end == -1:
                val = stream[pos + 2 :]
                pos = n
            else:
                val = stream[pos + 2 : end]
                pos = end + 1
            if val:
                ais[ai] = val
        else:
            break
    return ais


def parse_gs1(
    text: str,
    *,
    content_type: str | None = None,
    symbology_identifier: str | None = None,
) -> Gs1Fields | None:
    """Parse GS1 Application Identifiers (01 GTIN, 10 batch, 11 mfg, 17 expiry, 21 serial).

    Supports both parenthesized HRI strings like `(01)08901234567893(17)261231(10)B42`
    and raw FNC1-delimited GS1 streams flagged by `ContentType.GS1` or symbology ID.
    """
    raw = normalize_barcode_text(text)
    if not raw:
        return None

    ais: dict[str, str] = {}
    has_hri = raw.startswith("(") and bool(_HRI_AI_RE.search(raw))
    sym_id = (symbology_identifier or "").strip()
    is_gs1_flagged = (content_type or "").upper() == "GS1" or sym_id in _GS1_SYMBOLOGY_PREFIXES

    if has_hri:
        for ai, val in _HRI_AI_RE.findall(raw):
            if val:
                ais[ai] = val.strip()
    elif is_gs1_flagged or "\x1d" in raw:
        stripped = raw
        for prefix in _GS1_SYMBOLOGY_PREFIXES:
            if stripped.startswith(prefix):
                stripped = stripped[len(prefix) :]
                break
        ais = _parse_raw_gs1_stream(stripped)
    else:
        return None

    # Require at least one recognized packaging AI to avoid false positives
    if not any(k in ais for k in ("01", "10", "11", "15", "17", "21")):
        return None

    gtin = ais.get("01")
    mfg = _parse_gs1_yymmdd(ais["11"]) if "11" in ais else None
    exp_raw = ais.get("17") or ais.get("15")
    exp = _parse_gs1_yymmdd(exp_raw) if exp_raw else None

    return Gs1Fields(
        gtin=gtin,
        batch_number=ais.get("10"),
        mfg_date=mfg,
        expiry_date=exp,
        serial=ais.get("21"),
        raw_ais=ais,
        confidence=0.98,
    )
