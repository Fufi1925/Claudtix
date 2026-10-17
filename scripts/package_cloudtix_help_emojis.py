"""Export the nine imagegen-designed help icons; reuse existing neutral motifs.

ImageMagick only crops complete tiles and exports Discord thumbnails. Source
artwork is committed and is never painted or restyled by this exporter.
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess

from publish_cloudtix_dashboard_emojis import publish

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "bot/assets/emojis/cloudtix/neutral"
DEFINITIONS = [
    ("ai", "KI", "🤖", ["ZAI", "AI_ICON"], ["ai"]),
    ("ticket", "Ticket", "🎫", ["TICKET"], ["ticket"]),
    ("counting", "Counting", "🔢", ["ZCOUNTING"], ["counting"]),
    ("welcome", "Begrüßung", "🌱", ["SEED", "WELCOME"], ["welcome"]),
    ("anonymous", "Anonymer Chat", "🎭", ["ANONYMOUS"], ["anonymous"]),
    ("join_to_create", "Join to Create", "🔊", ["JOIN_TO_CREATE"], ["join_to_create"]),
    ("custom_role", "Eigene Rollen", "🏷️", ["CUSTOM_ROLE"], ["custom_role"]),
    ("cloud", "CloudTIX", "☁️", ["ZCLOUD"], ["cloud"]),
    ("new", "Neu", "🆕", ["NEW"], ["new"]),
]
ALIASES = {
    "neutral_audit": ["CAST"], "neutral_party": ["ZTADA", "TADAA", "CELEBRATE"],
    "neutral_settings": ["ZMODULE"], "neutral_home": ["REWIND", "REWIND_ALT1"],
    "neutral_previous": ["ZBACK", "ARROW_LEFT"], "neutral_website": ["PC"],
    "neutral_mic": ["ZUNMUTE"],
}


def main():
    sheet = PACK / "sheets/help-completion.png"
    result = subprocess.run([
        "convert", str(sheet), "-alpha", "extract", "-threshold", "20%",
        "-define", "connected-components:verbose=true", "-connected-components", "4", "null:",
    ], check=True, capture_output=True, text=True)
    from PIL import Image
    with Image.open(sheet) as image:
        width, height = image.size
    bounds = {}
    for line in result.stdout.splitlines():
        match = re.search(r"\d+: (\d+)x(\d+)\+(\d+)\+(\d+) ([\d.]+),([\d.]+) (\d+) srgb\(255,255,255\)", line)
        if not match:
            continue
        w, h, x, y = map(int, match.group(1, 2, 3, 4))
        if int(match[7]) < width * height / 9 * .15:
            continue
        slot = min(2, int(float(match[6]) / (height / 3))) * 3 + min(2, int(float(match[5]) / (width / 3)))
        if slot in bounds:
            raise ValueError(f"Duplicate tile in slot {slot}")
        bounds[slot] = (w + 6, h + 6, max(0, x - 3), max(0, y - 3))
    if set(bounds) != set(range(9)):
        raise ValueError(f"Expected nine source tiles, found {sorted(bounds)}")
    entries = []
    for slot, (key, label, fallback, constants, semantic) in enumerate(DEFINITIONS):
        target = PACK / f"neutral_{key}.png"
        w, h, x, y = bounds[slot]
        subprocess.run(["convert", str(sheet), "-crop", f"{w}x{h}+{x}+{y}", "+repage",
                        "-resize", "120x120", "-background", "none", "-gravity", "center",
                        "-extent", "128x128", "-strip", str(target)], check=True)
        data = target.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        entries.append({
            "key": f"neutral_{key}", "name": f"ct_{('neutral_' + key)[:22]}_{sha[:6]}",
            "label": label, "category": "Funktionen", "fallback": fallback,
            "constants": constants, "replaces_keys": semantic,
            "keywords": [key, label], "file": f"neutral/{target.name}", "animated": False,
            "width": 128, "height": 128, "bytes": len(data), "sha256": sha,
            "provider": "CloudTIX Neutral", "style": "gray", "background": "gray",
            "visual_style": "neutral-background", "dashboard_visible": True,
            "source_file": "neutral/sheets/help-completion.png",
            "source_url": "", "equivalent_sources": [],
        })
    manifest_path = PACK / "emojis.json"
    manifest = json.loads(manifest_path.read_text())
    new_keys = {entry["key"] for entry in entries}
    manifest["emojis"] = [e for e in manifest["emojis"] if e["key"] not in new_keys] + entries
    for entry in manifest["emojis"]:
        entry["constants"] = list(dict.fromkeys(entry["constants"] + ALIASES.get(entry["key"], [])))
    manifest["source"] = "User-uploaded emoji.gg packs edited with imagegen; nine original CloudTIX help motifs generated with imagegen; unchanged user-provided artwork"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    (PACK / "help-completion.json").write_text(json.dumps({"emojis": entries, "aliases": ALIASES}, indent=2, ensure_ascii=False) + "\n")
    publish()
    print("Exported nine new help icons and reused eight existing neutral motifs.")


if __name__ == "__main__":
    main()
