"""Echte Dashboard-Bildschirmfotos mit Markierung verschicken.

`tools/capture_support_guides.cjs` nimmt die Bilder aus den tatsaechlichen
Komponenten auf und speichert die Position der wichtigen Bedienelemente.
Aendert sich eine der Komponenten, gilt das Bild als veraltet und wird nicht
mehr angeboten, bis es neu aufgenommen ist.
"""
from __future__ import annotations

import functools
import io
import json
from pathlib import Path

FOLDER = Path(__file__).resolve().parents[1] / "assets/support_ai/guides"
ACCENT = (58, 134, 255)


@functools.lru_cache(maxsize=1)
def library() -> tuple[dict, ...]:
    try:
        rows = json.loads((FOLDER / "guides.json").read_text(encoding="utf-8"))["guides"]
    except (OSError, ValueError, KeyError):
        return ()
    return tuple(row for row in rows if (FOLDER / row["file"]).is_file())


def current() -> list[dict]:
    return [row for row in library() if not row.get("stale")]


def for_modules(modules: set[str], *, mobile: bool = False, limit: int = 4) -> list[dict]:
    rows = [row for row in current() if row["module"] in modules]
    wanted = "mobile" if mobile else "desktop"
    return sorted(rows, key=lambda row: (row["view"] != wanted, row["id"]))[:limit]


def get(ident: str) -> dict | None:
    return next((row for row in current() if row["id"] == ident), None)


def render(ident: str) -> tuple[str, bytes, str]:
    """Bild mit nummerierten Rahmen. Nur feste, mitgelieferte Dateien."""
    from PIL import Image, ImageDraw, ImageFont
    row = get(ident)
    if row is None:
        raise ValueError("unknown_guide")
    with Image.open(FOLDER / row["file"]) as source:
        image = source.convert("RGB")
    draw = ImageDraw.Draw(image)
    scale = 2 if row["view"] == "mobile" else 1
    try:
        font = ImageFont.truetype(str(Path(__file__).with_name("arial.ttf")), 13 * scale)
    except OSError:
        font = ImageFont.load_default()
    for number, mark in enumerate(row.get("marks", [])[:4], 1):
        x, y, width, height = mark["box"]
        pad = 4 * scale
        box = [max(1, x - pad), max(1, y - pad), min(image.width - 2, x + width + pad), min(image.height - 2, y + height + pad)]
        draw.rounded_rectangle(box, radius=8 * scale, outline=ACCENT, width=2 * scale)
        size = 11 * scale
        cx, cy = min(max(box[0], size + 1), image.width - size - 1), min(max(box[1], size + 1), image.height - size - 1)
        draw.ellipse([cx - size, cy - size, cx + size, cy + size], fill=ACCENT, outline=(255, 255, 255), width=max(1, scale))
        draw.text((cx, cy), str(number), fill=(255, 255, 255), font=font, anchor="mm")
    output = io.BytesIO()
    image.save(output, "PNG", optimize=True)
    return f"{ident}.png", output.getvalue(), row["title"]


def caption(ident: str, english: bool = False) -> str:
    row = get(ident) or {}
    marks = row.get("marks", [])[:4]
    title = row.get("title_en" if english else "title", "")
    return title + (": " + ", ".join(f"{number}. {mark['label_en' if english else 'label']}" for number, mark in enumerate(marks, 1)) if marks else "")
