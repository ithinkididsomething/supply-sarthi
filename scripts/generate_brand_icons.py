"""Generate web favicons, app icons, and sidebar logo mark from the Supply Sarthi logo."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public"
DEFAULT_SRC_PATH = OUT_DIR / "brand-logo-full.png"


def make_padded_icon(
    base_img: Image.Image,
    size: int,
    bg_color: tuple[int, int, int] = (255, 255, 255),
    pad_ratio: float = 0.08,
    corner_radius_ratio: float = 0.0,
) -> Image.Image:
    bg = bg_color + (255,) if corner_radius_ratio == 0 else (0, 0, 0, 0)
    canvas = Image.new("RGBA", (size, size), bg)
    if corner_radius_ratio > 0:
        draw = ImageDraw.Draw(canvas)
        radius = int(size * corner_radius_ratio)
        draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=bg_color + (255,))
    inner = int(size * (1 - 2 * pad_ratio))
    copy = base_img.copy()
    copy.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    ox = (size - copy.width) // 2
    oy = (size - copy.height) // 2
    canvas.paste(copy, (ox, oy))
    return canvas


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC_PATH
    src = Image.open(src_path).convert("RGB")
    if src_path.resolve() != DEFAULT_SRC_PATH.resolve():
        src.save(DEFAULT_SRC_PATH, optimize=True)

    # Crop the left emblem (warehouse + orange pin + truck + curved road)
    emblem = src.crop((20, 165, 628, 773)).copy()
    ew, eh = emblem.size
    epx = emblem.load()

    # First normalize near-white JPG background to pure white so components separate cleanly
    for y in range(eh):
        for x in range(ew):
            r, g, b = epx[x, y]
            if r >= 235 and g >= 235 and b >= 235:
                epx[x, y] = (255, 255, 255)
            # Remove any slight 'S' sliver from the wordmark on the right edge
            elif x > 578 and 180 <= y <= 500:
                epx[x, y] = (255, 255, 255)

    # Flood-fill erase the disconnected orange swoop arc to the right of the map pin
    seed = (535, 100)
    if epx[seed[0], seed[1]] != (255, 255, 255):
        stack = [seed]
        while stack:
            cx, cy = stack.pop()
            if cx < 495 or cx >= ew or cy < 0 or cy >= 210:
                continue
            if epx[cx, cy] == (255, 255, 255):
                continue
            epx[cx, cy] = (255, 255, 255)
            stack.extend([(cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)])

    mask_bbox = Image.eval(emblem.convert("L"), lambda v: 0 if v >= 250 else 255).getbbox()
    if mask_bbox:
        emblem = emblem.crop(mask_bbox)

    # Sidebar logo mark (crisp rounded white tile for visibility on dark navy sidebar & light surfaces)
    make_padded_icon(emblem, 256, pad_ratio=0.06, corner_radius_ratio=0.18).save(
        OUT_DIR / "logo-mark.png", optimize=True
    )

    # Multi-size favicon.ico (16, 32, 48)
    ico_base = make_padded_icon(emblem, 256, pad_ratio=0.05, corner_radius_ratio=0.16)
    ico_base.save(OUT_DIR / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])

    # Standard web & Android Chrome PNG icons
    for size, name in [
        (32, "icon-32.png"),
        (192, "icon-192.png"),
        (512, "icon-512.png"),
        (192, "android-chrome-192x192.png"),
        (512, "android-chrome-512x512.png"),
    ]:
        make_padded_icon(emblem, size, pad_ratio=0.08, corner_radius_ratio=0.14).save(
            OUT_DIR / name, optimize=True
        )

    # Apple touch icon (180x180, solid background, padded, opaque RGB)
    make_padded_icon(emblem, 180, pad_ratio=0.12, corner_radius_ratio=0.0).convert("RGB").save(
        OUT_DIR / "apple-touch-icon.png", optimize=True
    )

    print("Cropped emblem size:", emblem.size, "bbox:", mask_bbox)
    for name in sorted(os.listdir(OUT_DIR)):
        print(f"  {name}: {(OUT_DIR / name).stat().st_size} bytes")


if __name__ == "__main__":
    main()
