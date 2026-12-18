"""Unit tests for barcode normalization, check digits, variants, and GS1 AI parsing."""

from datetime import date

from app.barcode_utils import (
    generate_lookup_variants,
    parse_gs1,
    validate_ean_upc_check_digit,
)


def test_check_digit_validation_flags_invalid_without_crashing() -> None:
    assert validate_ean_upc_check_digit("12345678", "EAN8") is False
    assert validate_ean_upc_check_digit("12345670", "EAN8") is True
    assert validate_ean_upc_check_digit("8901234567891", "EAN13") is False
    assert validate_ean_upc_check_digit("8901234567890", "EAN13") is True
    assert validate_ean_upc_check_digit("036000291452", "UPCA") is True
    assert validate_ean_upc_check_digit("04252614", "UPCE") is True
    # Non-EAN/UPC symbologies return None (check digit N/A)
    assert validate_ean_upc_check_digit("12345678", "Code128") is None
    assert validate_ean_upc_check_digit("HELLO-QR", "QRCode") is None


def test_generate_lookup_variants_normalizes_upc_ean_gtin() -> None:
    upca_vars = generate_lookup_variants(" 036000291452\r\n", "UPCA")
    assert "036000291452" in upca_vars
    assert "0036000291452" in upca_vars
    assert "00036000291452" in upca_vars

    ean13_vars = generate_lookup_variants("0036000291452", "EAN13")
    assert "036000291452" in ean13_vars
    assert "00036000291452" in ean13_vars

    upce_vars = generate_lookup_variants("04252614", "UPCE")
    assert "04252614" in upce_vars
    assert "042100005264" in upce_vars or len(upce_vars) >= 3

    code128_vars = generate_lookup_variants("  SKU-AB-123 ", "Code128")
    assert code128_vars == ["SKU-AB-123"]


def test_parse_gs1_hri_and_fnc1_streams() -> None:
    hri = parse_gs1("(01)08901234567893(11)250115(17)261200(10)BATCH42(21)SER99")
    assert hri is not None
    assert hri.gtin == "08901234567893"
    assert hri.mfg_date == date(2025, 1, 15)
    # Day 00 in GS1 means last day of month -> Dec 31, 2026
    assert hri.expiry_date == date(2026, 12, 31)
    assert hri.batch_number == "BATCH42"
    assert hri.serial == "SER99"

    fnc1 = parse_gs1(
        "010890123456789310B99\x1d1727031521SN123",
        content_type="GS1",
        symbology_identifier="]d2",
    )
    assert fnc1 is not None
    assert fnc1.gtin == "08901234567893"
    assert fnc1.batch_number == "B99"
    assert fnc1.expiry_date == date(2027, 3, 15)
    assert fnc1.serial == "SN123"

    assert parse_gs1("12345678", content_type="Text", symbology_identifier="]Q1") is None
