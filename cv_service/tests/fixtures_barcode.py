"""Pure synthetic barcode PNG generators for tests (zero real photos or PII)."""

import cv2
import numpy as np

_L_CODES: tuple[str, ...] = (
    "0001101",
    "0011001",
    "0010011",
    "0111101",
    "0100011",
    "0110001",
    "0101111",
    "0111011",
    "0110111",
    "0001011",
)
_G_CODES: tuple[str, ...] = (
    "0100111",
    "0110011",
    "0011011",
    "0100001",
    "0011101",
    "0111001",
    "0000101",
    "0010001",
    "0001001",
    "0010111",
)
_R_CODES: tuple[str, ...] = tuple(
    "".join("1" if bit == "0" else "0" for bit in code) for code in _L_CODES
)
_PARITY: tuple[str, ...] = (
    "LLLLLL",
    "LLGLGG",
    "LLGGLG",
    "LLGGGL",
    "LGLLGG",
    "LGGLLG",
    "LGGGLL",
    "LGLGLG",
    "LGLGGL",
    "LGGLGL",
)


def make_ean13_png(
    digits: str = "8901234567890",
    *,
    module_px: int = 4,
    bar_height: int = 120,
    rotate_deg: int = 0,
) -> bytes:
    """Render a mathematically valid synthetic EAN-13 barcode as PNG bytes."""
    if len(digits) != 13 or not digits.isdigit():
        raise ValueError("EAN-13 requires exactly 13 numeric digits")

    first = int(digits[0])
    parity = _PARITY[first]
    bits = "101"
    for idx, ch in enumerate(digits[1:7]):
        digit = int(ch)
        bits += _L_CODES[digit] if parity[idx] == "L" else _G_CODES[digit]
    bits += "01010"
    for ch in digits[7:13]:
        bits += _R_CODES[int(ch)]
    bits += "101"

    quiet = 12
    full_bits = ("0" * quiet) + bits + ("0" * quiet)
    width = len(full_bits) * module_px
    height = bar_height + 2 * (quiet * module_px // 2)
    margin_y = (height - bar_height) // 2

    canvas = np.full((height, width, 3), 255, dtype=np.uint8)
    for i, bit in enumerate(full_bits):
        if bit == "1":
            x0 = i * module_px
            canvas[margin_y : margin_y + bar_height, x0 : x0 + module_px] = 0

    if rotate_deg == 90:
        canvas = cv2.rotate(canvas, cv2.ROTATE_90_CLOCKWISE)
    elif rotate_deg == 180:
        canvas = cv2.rotate(canvas, cv2.ROTATE_180)
    elif rotate_deg == 270:
        canvas = cv2.rotate(canvas, cv2.ROTATE_90_COUNTERCLOCKWISE)

    ok, encoded = cv2.imencode(".png", canvas)
    if not ok:
        raise RuntimeError("Failed to encode synthetic EAN-13 PNG")
    return encoded.tobytes()


def make_blank_png(width: int = 240, height: int = 120) -> bytes:
    """Render a blank white PNG image (contains no barcode)."""
    canvas = np.full((height, width, 3), 255, dtype=np.uint8)
    ok, encoded = cv2.imencode(".png", canvas)
    if not ok:
        raise RuntimeError("Failed to encode blank PNG")
    return encoded.tobytes()
