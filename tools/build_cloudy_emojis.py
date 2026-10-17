"""Render original Cloudy vector compositions and small Discord animations.

Run with the bot's Python environment: python tools/build_cloudy_emojis.py.
librsvg renders authored SVG geometry; Pillow only encodes the GIF frames.
The Cloudy silhouette follows dashboard/components/cloudy/cloudy-face.tsx.
No existing raster artwork is read or edited. No network access is needed.
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import ctypes
from ctypes.util import find_library
from functools import cache
from pathlib import Path
import shutil
import subprocess
import tempfile

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "bot/assets/emojis/cloudtix/cloudy"
PUBLIC = ROOT / "dashboard/public/emojis/cloudtix/cloudy"
SIZE = 128
PROVIDER = "CloudTIX Cloudy"

DEFINITIONS = (
    ("cloudy_on_duty", "Cloudy im Dienst", "On duty", "🎧", False,
     ["shift", "support", "on duty", "Dienst", "headset"]),
    ("cloudy_break", "Cloudy in Pause", "On a break", "☕", True,
     ["shift", "pause", "break", "coffee", "Pause"]),
    ("cloudy_swap", "Schichttausch", "Shift swap", "🔄", True,
     ["shift", "swap", "exchange", "Schichttausch"]),
    ("cloudy_handover", "Übergabe", "Handover", "📋", False,
     ["shift", "handover", "document", "Übergabe"]),
    ("cloudy_goal", "Wochenziel erreicht", "Weekly goal reached", "✅", True,
     ["shift", "goal", "weekly target", "Wochenziel", "complete"]),
    ("cloudy_review", "Unabhängige Prüfung", "Independent review", "🔎", False,
     ["review", "appeal", "permissions", "approval", "Prüfung", "Einspruch"]),
    ("cloudy_booking", "Termin reserviert", "Appointment booked", "📅", False,
     ["support", "appointment", "booking", "calendar", "Termin"]),
)


def f(value: float) -> str:
    return f"{value:.3f}".rstrip("0").rstrip(".")


def cloud(x: float, y: float, scale: float, expression: str = "open") -> str:
    """Keep Cloudy's recognizable silhouette and face across every motif."""
    eyes = (
        '<path d="M39 53q5-8 10 0M72 53q5-8 10 0" '
        'fill="none" stroke="#283449" stroke-width="3.3" stroke-linecap="round"/>'
        if expression == "happy"
        else '<ellipse cx="44" cy="51" rx="8.2" ry="9" fill="#edf1f5"/>'
        '<ellipse cx="77" cy="51" rx="8.2" ry="9" fill="#edf1f5"/>'
        '<ellipse cx="44" cy="51" rx="3.8" ry="5.7" fill="#283449"/>'
        '<ellipse cx="77" cy="51" rx="3.8" ry="5.7" fill="#283449"/>'
        '<circle cx="45.3" cy="49.8" r="1.4" fill="#fff"/>'
        '<circle cx="78.3" cy="49.8" r="1.4" fill="#fff"/>'
    )
    return (
        f'<g transform="translate({f(x)} {f(y)}) scale({f(scale)})">'
        '<path d="M29 77C15 77 6 68 6 57c0-10 7-19 18-21 '
        '2-13 12-22 25-22 11 0 20 6 25 15 3-2 7-3 11-3 '
        '12 0 22 10 22 22v1c6 2 10 7 10 13 0 9-8 15-19 15H29Z" '
        'fill="url(#cloud)" stroke="#dce2e9" stroke-width="1.8"/>'
        '<path d="M18 64c3 6 7 8 14 8h65c7 0 12-2 15-6" '
        'fill="none" stroke="#e6ebf0" stroke-width="3" stroke-linecap="round"/>'
        f'{eyes}<path d="M56 63q5 5 10 0" fill="none" stroke="#283449" '
        'stroke-width="2.7" stroke-linecap="round"/></g>'
    )


def check(x: float, y: float, scale: float = 1, opacity: float = 1) -> str:
    return (
        f'<g transform="translate({f(x)} {f(y)}) scale({f(scale)})" opacity="{f(opacity)}">'
        '<path d="m-9 0 6 6 12-13" fill="none" stroke="#fff" '
        'stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>'
    )


def scene(key: str, progress: float = 1) -> str:
    if key == "cloudy_on_duty":
        art = (
            '<path d="M23 63V54a41 41 0 0 1 82 0v9" fill="none" '
            'stroke="#c8cdd4" stroke-width="7" stroke-linecap="round"/>'
            + cloud(8, 26, .91)
            + '<rect x="15" y="64" width="13" height="27" rx="6" '
            'fill="#515761" stroke="#e4e7ec" stroke-width="2"/>'
            '<rect x="100" y="64" width="13" height="27" rx="6" '
            'fill="#515761" stroke="#e4e7ec" stroke-width="2"/>'
            '<path d="M106 87q0 16-26 16" fill="none" stroke="#cbd1d8" '
            'stroke-width="4" stroke-linecap="round"/>'
            '<rect x="69" y="99" width="15" height="7" rx="3.5" fill="#e9edf2"/>'
            '<circle cx="105" cy="106" r="11" fill="#303338"/>'
            '<circle cx="105" cy="106" r="7.5" fill="#62cc91"/>'
        )
    elif key == "cloudy_break":
        lift = math.sin(progress * 2 * math.pi) * 1.6
        art = cloud(5, 31, .77, "happy")
        art += (
            f'<g transform="translate(0 {f(lift)})">'
            '<path d="M100 74h5c13 0 13 19-1 19h-4" fill="none" '
            'stroke="#f1f3f6" stroke-width="5"/>'
            '<path d="M77 73h26v21q0 10-13 10T77 94Z" fill="url(#cup)" '
            'stroke="#d8dfe7" stroke-width="2"/>'
            '<ellipse cx="90" cy="74" rx="12" ry="4" fill="#535059"/>'
            '<path d="M73 107h34" fill="none" stroke="#aeb6c1" '
            'stroke-width="3" stroke-linecap="round"/>'
        )
        for i in range(3):
            phase = (progress + i / 3) % 1
            x, y = 81 + i * 9, 66 - 14 * phase
            opacity = .25 + .45 * math.sin(math.pi * phase)
            art += (
                f'<path d="M{f(x)} {f(y)}q-4-4 0-7t0-7" fill="none" '
                f'stroke="#e4e9f0" stroke-width="2.5" stroke-linecap="round" '
                f'opacity="{f(opacity)}"/>'
            )
        art += '</g>'
    elif key == "cloudy_swap":
        p = min(1, max(0, (progress - .15) / .55))
        ease = p * p * (3 - 2 * p)
        bow = math.sin(p * math.pi) * 9
        art = (
            '<path d="M20 18h77l-9-8m9 8-9 8M108 111H31l9-8m-9 8 9 8" '
            'fill="none" stroke="#c5ccd6" stroke-width="4.5" '
            'stroke-linecap="round" stroke-linejoin="round"/>'
            + cloud(2 + 61 * ease, 20 + 40 * ease - bow, .53)
            + cloud(63 - 61 * ease, 60 - 40 * ease + bow, .53, "happy")
        )
    elif key == "cloudy_handover":
        art = cloud(1, 15, .63) + cloud(52, 49, .63, "happy")
        art += (
            '<path d="M29 79q13 9 26-2m14-13q14-10 25-2" fill="none" '
            'stroke="#dce2eb" stroke-width="4" stroke-linecap="round"/>'
            '<g transform="rotate(-9 62 73)">'
            '<path d="M46 49h25l9 10v34H46Z" fill="#b5beca" '
            'stroke="#f3f6f9" stroke-width="2.5" stroke-linejoin="round"/>'
            '<path d="M70 49v11h10" fill="none" stroke="#f3f6f9" stroke-width="2"/>'
            '<path d="M53 67h18m-18 7h18m-18 7h12" fill="none" '
            'stroke="#505b6b" stroke-width="3" stroke-linecap="round"/></g>'
            '<path d="M45 106h29m-7-6 7 6-7 6" fill="none" '
            'stroke="#dee4eb" stroke-width="3.5" stroke-linecap="round" '
            'stroke-linejoin="round"/>'
        )
    elif key == "cloudy_goal":
        p = min(1, max(0, progress / .72))
        circumference = 2 * math.pi * 45
        tick = min(1, max(0, (progress - .72) / .18))
        art = (
            '<circle cx="64" cy="64" r="45" fill="none" stroke="#4a4f57" stroke-width="6"/>'
            f'<circle cx="64" cy="64" r="45" fill="none" stroke="#f4f7fb" '
            f'stroke-width="6" stroke-linecap="round" stroke-dasharray="{f(circumference)}" '
            f'stroke-dashoffset="{f(circumference * (1 - p))}" transform="rotate(-90 64 64)"/>'
            + cloud(26, 30, .64, "happy" if tick > .5 else "open")
            + f'<g opacity="{f(tick)}"><circle cx="91" cy="99" r="15" fill="#343941" '
            'stroke="#eef3f9" stroke-width="2.5"/>'
            + check(91, 99, .9) + '</g>'
        )
    elif key == "cloudy_review":
        art = (
            '<path d="M56 14 94 28v32c0 23-17 41-38 50-21-9-38-27-38-50V28Z" '
            'fill="#555e6b" stroke="#e2e8ef" stroke-width="3.5" stroke-linejoin="round"/>'
            '<path d="m56 23 29 11v25c0 18-12 33-29 41" fill="none" '
            'stroke="#7e8998" stroke-width="2" stroke-linecap="round"/>'
            + cloud(20, 27, .57)
            + '<path d="m92 88 19 20" fill="none" stroke="#f2f5f9" '
            'stroke-width="9" stroke-linecap="round"/>'
            '<circle cx="80" cy="77" r="20" fill="#333943" stroke="#f3f6fa" stroke-width="5"/>'
            '<circle cx="80" cy="77" r="14" fill="#4e5a6c"/>'
            '<path d="M72 72q3-6 9-5" fill="none" stroke="#b8c3d2" '
            'stroke-width="3" stroke-linecap="round"/>'
        )
    elif key == "cloudy_booking":
        art = (
            '<rect x="19" y="23" width="90" height="85" rx="13" fill="#bfc8d4" '
            'stroke="#edf2f8" stroke-width="2.5"/>'
            '<path d="M20 49h88" stroke="#555f6e" stroke-width="3"/>'
            '<path d="M41 16v18m46-18v18" stroke="#edf2f8" stroke-width="7" '
            'stroke-linecap="round"/>'
            '<rect x="29" y="57" width="10" height="10" rx="3" fill="#555f6e"/>'
            '<rect x="47" y="57" width="10" height="10" rx="3" fill="#555f6e"/>'
            '<rect x="29" y="76" width="10" height="10" rx="3" fill="#555f6e"/>'
            + cloud(44, 49, .5, "happy")
            + '<circle cx="96" cy="99" r="18" fill="#363c45" stroke="#f2f6fa" stroke-width="2.5"/>'
            + check(96, 100, 1.05)
        )
    else:
        raise ValueError(key)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">'
        '<defs><linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">'
        '<stop stop-color="#36383c"/><stop offset="1" stop-color="#2c2e32"/></linearGradient>'
        '<linearGradient id="cloud" x1="0" y1="0" x2="0" y2="1">'
        '<stop stop-color="#fff"/><stop offset="1" stop-color="#f0f3f7"/></linearGradient>'
        '<linearGradient id="cup" x1="0" y1="0" x2="1" y2="1">'
        '<stop stop-color="#fff"/><stop offset="1" stop-color="#c9d1db"/></linearGradient></defs>'
        '<rect x="4" y="4" width="120" height="120" rx="31" fill="url(#tile)"/>'
        f'{art}</svg>'
    )


@cache
def vector_libraries():
    """Use installed system vector libraries without adding Python dependencies."""
    cairo = ctypes.CDLL(find_library("cairo") or "libcairo.so.2")
    rsvg = ctypes.CDLL(find_library("rsvg-2") or "librsvg-2.so.2")
    glib = ctypes.CDLL(find_library("gobject-2.0") or "libgobject-2.0.so.0")
    cairo.cairo_image_surface_create.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
    cairo.cairo_image_surface_create.restype = ctypes.c_void_p
    cairo.cairo_create.argtypes = [ctypes.c_void_p]
    cairo.cairo_create.restype = ctypes.c_void_p
    cairo.cairo_scale.argtypes = [ctypes.c_void_p, ctypes.c_double, ctypes.c_double]
    cairo.cairo_surface_write_to_png.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
    cairo.cairo_surface_write_to_png.restype = ctypes.c_int
    cairo.cairo_destroy.argtypes = [ctypes.c_void_p]
    cairo.cairo_surface_destroy.argtypes = [ctypes.c_void_p]
    rsvg.rsvg_handle_new_from_data.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_void_p]
    rsvg.rsvg_handle_new_from_data.restype = ctypes.c_void_p
    rsvg.rsvg_handle_render_cairo.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    rsvg.rsvg_handle_render_cairo.restype = ctypes.c_int
    glib.g_object_unref.argtypes = [ctypes.c_void_p]
    return cairo, rsvg, glib


def render(renderer: str, svg: str, destination: Path) -> None:
    """Supersample the original vector for clean small-size edges."""
    cairo, rsvg, glib = vector_libraries()
    data = svg.encode()
    handle = rsvg.rsvg_handle_new_from_data(data, len(data), None)
    if not handle:
        raise ValueError("The authored SVG could not be loaded.")
    surface = cairo.cairo_image_surface_create(0, SIZE * 4, SIZE * 4)
    context = cairo.cairo_create(surface)
    try:
        cairo.cairo_scale(context, 4, 4)
        if not rsvg.rsvg_handle_render_cairo(handle, context):
            raise ValueError("The authored SVG could not be rendered.")
        with tempfile.TemporaryDirectory(prefix="cloudtix-cloudy-vector-") as temporary:
            raster = Path(temporary) / "render.png"
            if cairo.cairo_surface_write_to_png(surface, str(raster).encode()):
                raise ValueError("The vector render could not be exported.")
            subprocess.run(
                [renderer, str(raster), "-resize", "128x128", "-strip", f"PNG32:{destination}"],
                check=True, capture_output=True,
            )
    finally:
        cairo.cairo_destroy(context)
        cairo.cairo_surface_destroy(surface)
        glib.g_object_unref(handle)


def encode_animation(renderer: str, key: str, output: Path) -> tuple[int, int]:
    count = 30 if key == "cloudy_break" else 28
    with tempfile.TemporaryDirectory(prefix="cloudtix-cloudy-") as temporary:
        frames = []
        for index in range(count):
            progress = index / (count if key == "cloudy_break" else count - 1)
            path = Path(temporary) / f"{index:02d}.png"
            render(renderer, scene(key, progress), path)
            with Image.open(path) as source:
                # Retain index 255 for the rounded tile's transparent corners.
                frame = source.convert("RGB").quantize(colors=255, method=Image.Quantize.MEDIANCUT)
                alpha = source.getchannel("A")
                frame.paste(255, mask=alpha.point(lambda value: 255 if value < 128 else 0))
                frame.info["transparency"] = 255
                frames.append(frame)
        durations = [70] * count
        if key != "cloudy_break":
            durations[-1] = 1400  # Show the completed exchange/goal clearly.
        options = {"loop": 0} if key == "cloudy_break" else {}
        stream = io.BytesIO()
        frames[0].save(
            stream, format="GIF", save_all=True, append_images=frames[1:],
            duration=durations, transparency=255, disposal=2, optimize=False, **options,
        )
        output.write_bytes(stream.getvalue())
    with Image.open(output) as image:
        return image.n_frames, sum(durations)


def main() -> None:
    renderer = shutil.which("magick") or shutil.which("convert")
    if renderer is None:
        raise SystemExit("ImageMagick is required to supersample the original vector renders.")
    PACK.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PACK / "sources").mkdir(exist_ok=True)
    entries = []
    for key, label, english, fallback, animated, keywords in DEFINITIONS:
        still = scene(key, .35 if key == "cloudy_break" else 1)
        (PACK / "sources" / f"{key}.svg").write_text(still + "\n", encoding="utf-8")
        render(renderer, still, PACK / f"{key}.png")
        frames, duration = 1, 0
        if animated:
            frames, duration = encode_animation(renderer, key, PACK / f"{key}.gif")
        selected = PACK / f"{key}.{'gif' if animated else 'png'}"
        data = selected.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        with Image.open(selected) as image:
            if image.size != (SIZE, SIZE) or len(data) > 256 * 1024:
                raise ValueError(f"Invalid Discord asset: {selected}")
        entry = {
            "key": key, "name": f"ct_{key[:22]}_{sha[:6]}", "label": label,
            "label_en": english, "category": "Cloudy", "fallback": fallback,
            "constants": [], "replaces_keys": [], "keywords": keywords,
            "file": f"cloudy/{selected.name}",
            "source_file": f"cloudy/sources/{key}.svg", "equivalent_sources": [],
            "source_url": "", "animated": animated, "width": SIZE, "height": SIZE,
            "bytes": len(data), "sha256": sha, "provider": PROVIDER, "style": "gray",
            "background": "gray", "visual_style": "neutral-background",
            "dashboard_visible": True, "manual_only": True,
            "preview_file": f"cloudy/{key}.png",
            "static_file": f"cloudy/{key}.png",
            "animation_frames": frames, "animation_duration_ms": duration,
            "animation_playback": "loop" if key == "cloudy_break" else "once" if animated else "still",
        }
        entries.append(entry)
        for extension in ("png", "gif") if animated else ("png",):
            shutil.copy2(PACK / f"{key}.{extension}", PUBLIC / f"{key}.{extension}")
        print(f"{key}: {len(data)} bytes, {frames} frames, {duration}ms")
    manifest = {
        "schema_version": 1, "brand": "CloudTIX", "provider": PROVIDER,
        "source": "Original CloudTIX vector compositions using the dashboard Cloudy silhouette; reproducible SVG rendering",
        "emojis": entries,
    }
    serialized = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    (PACK / "emojis.json").write_text(serialized, encoding="utf-8")
    (PUBLIC / "emojis.json").write_text(serialized, encoding="utf-8")
    shutil.copytree(PACK / "sources", PUBLIC / "sources", dirs_exist_ok=True)
    if (PACK / "README.md").exists():
        shutil.copy2(PACK / "README.md", PUBLIC / "README.md")
    gallery_path = PUBLIC.parent / "emojis.json"
    gallery = json.loads(gallery_path.read_text(encoding="utf-8"))
    gallery["emojis"] = [e for e in gallery["emojis"] if not e["key"].startswith("cloudy_")] + entries
    gallery["provider"] = "CloudTIX Neutral + CloudTIX Cloudy"
    gallery_path.write_text(json.dumps(gallery, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
