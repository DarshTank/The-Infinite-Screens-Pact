"""The tray and exe icons, from the brand mark.

The artwork lives in apps/web/public/brand/*.svg and is rendered to
pact_agent/assets/*.png by scripts/make-icons.mjs. Small sizes (the tray, and
.ico sizes up to 64 px) use the simplified mark, reel and screen; larger sizes
use the full one. A state dot shows connection: tungsten = linked and online,
steel = waiting, red = problem.
"""

from __future__ import annotations

from functools import cache
from pathlib import Path

from PIL import Image, ImageDraw

INK = (10, 10, 11, 255)
TUNGSTEN = (232, 163, 61, 255)
STEEL = (143, 163, 184, 255)
BREAK = (211, 90, 68, 255)

STATE_COLOURS = {"ok": TUNGSTEN, "waiting": STEEL, "error": BREAK}
ASSETS = Path(__file__).with_name("assets")
SMALL_UP_TO = 64


@cache
def _art(name: str) -> Image.Image:
    with Image.open(ASSETS / name) as im:
        return im.convert("RGBA")


def mark(size: int) -> Image.Image:
    """The mark at `size` px: the simplified art for small icons, else the full art."""
    src = _art("mark-small-64.png" if size <= SMALL_UP_TO else "mark-256.png")
    return src.resize((size, size), Image.Resampling.LANCZOS)


def draw_icon(size: int = 256, state: str = "ok", *, dot: bool = True) -> Image.Image:
    img = mark(size)
    if not dot:
        return img
    d = ImageDraw.Draw(img)
    r = size * 0.15
    d.ellipse(
        [size - 2.2 * r, size - 2.2 * r, size - 0.2 * r, size - 0.2 * r],
        fill=STATE_COLOURS.get(state, STEEL),
        outline=INK,
        width=max(1, round(size * 0.04)),
    )
    return img


def save_ico(path: str) -> None:
    """Write a multi-size .ico for the exe and installer (no state dot)."""
    sizes = [16, 24, 32, 48, 64, 128, 256]
    images = [mark(s) for s in sizes]
    images[-1].save(path, format="ICO", sizes=[(s, s) for s in sizes], append_images=images[:-1])


if __name__ == "__main__":  # python -m pact_agent.icon out.ico
    import sys

    save_ico(sys.argv[1] if len(sys.argv) > 1 else "pact.ico")
