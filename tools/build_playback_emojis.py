"""Build original music/support symbols in the existing neutral tile style.

These are SVG source drawings, not edits of existing emoji artwork. Discord
names include the image digest so a changed drawing cannot reuse a stale ID.
"""
import hashlib
import json
from pathlib import Path
import shutil

from build_cloudy_emojis import render

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "bot/assets/emojis/cloudtix/playback"

# key, German/English labels, offline fallback, constant, original SVG geometry
ICONS = (
    ("play", "Abspielen", "Play", "▶️", "PLAYER_PLAY", '<path d="m40 23 60 41-60 41Z" fill="url(#ink)"/>'),
    ("pause", "Pause", "Pause", "⏸️", "PLAYER_PAUSE", '<path d="M34 24h21v80H34Zm39 0h21v80H73Z" fill="url(#ink)"/>'),
    ("skip", "Überspringen", "Skip", "⏭️", "PLAYER_SKIP", '<path d="m22 27 54 37-54 37Zm63 0h15v74H85Z" fill="url(#ink)"/>'),
    ("stop", "Stopp", "Stop", "⏹️", "PLAYER_STOP", '<rect x="28" y="28" width="72" height="72" rx="9" fill="url(#ink)"/>'),
    ("repeat", "Schleife", "Loop", "🔁", "PLAYER_REPEAT", '<path d="M24 51V39q0-12 13-12h63m-16-15 17 15-17 15M104 77v12q0 12-13 12H28m16 15-17-15 17-15"/>'),
    ("autoplay", "Automatische Wiedergabe", "Autoplay", "♾️", "PLAYER_AUTOPLAY", '<path d="M64 64 43 43a24 24 0 1 0 0 42l42-42a24 24 0 1 1 0 42Z"/>'),
    ("previous", "Vorheriger Titel", "Previous track", "⏮️", "PLAYER_PREVIOUS", '<path d="m106 27-54 37 54 37ZM28 27h15v74H28Z" fill="url(#ink)" stroke="none"/>'),
    ("shuffle", "Zufällig", "Shuffle", "🔀", "PLAYER_SHUFFLE", '<path d="M18 30h13q12 0 19 13l28 43q7 12 19 12h12m-17-15 17 15-17 15M18 98h13q12 0 19-13l28-43q7-12 19-12h12m-17-15 17 15-17 15"/>'),
    ("rewind", "10 Sekunden zurück", "Rewind 10 seconds", "⏪", "PLAYER_REWIND", '<path d="m62 34-37 30 37 30Zm42 0L67 64l37 30Z" fill="url(#ink)" stroke="none"/>'),
    ("forward", "10 Sekunden vor", "Forward 10 seconds", "⏩", "PLAYER_FORWARD", '<path d="m24 34 37 30-37 30Zm42 0 37 30-37 30Z" fill="url(#ink)" stroke="none"/>'),
    ("replay", "Titel neu starten", "Restart track", "↩️", "PLAYER_REPLAY", '<path d="M26 45a43 43 0 1 1-4 36M26 19v28h28"/><path d="m58 46 25 18-25 18Z" fill="url(#ink)" stroke="none"/>'),
    ("track", "Musiktitel", "Track", "🎵", "PLAYER_TRACK", '<path d="M55 89V32l49-10v57M55 47l49-10"/><ellipse cx="39" cy="91" rx="19" ry="14" fill="url(#ink)" stroke="none"/><ellipse cx="88" cy="81" rx="19" ry="14" fill="url(#ink)" stroke="none"/>'),
    ("artist", "Interpret", "Artist", "🎤", "PLAYER_ARTIST", '<rect x="48" y="14" width="32" height="60" rx="16" fill="url(#ink)" stroke="none"/><path d="M32 53v9a32 32 0 0 0 64 0v-9M64 94v20m-18 0h36"/>'),
    ("duration", "Dauer", "Duration", "⏱️", "PLAYER_DURATION", '<circle cx="64" cy="64" r="43"/><path d="M64 37v28l19 13"/>'),
    ("user", "Nutzer", "User", "👤", "PANEL_USER", '<circle cx="64" cy="37" r="23" fill="url(#ink)" stroke="none"/><path d="M20 111V98c0-23 18-33 44-33s44 10 44 33v13Z" fill="url(#ink)" stroke="none"/>'),
    ("channel", "Kanal", "Channel", "#️⃣", "PANEL_CHANNEL", '<path d="m49 22-15 84m60-84-15 84M23 48h86M19 80h86"/>'),
)


def svg(shape):
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">'
            '<defs><linearGradient id="ink" x2="0" y2="1"><stop stop-color="#e0e2e5"/>'
            '<stop offset="1" stop-color="#b9bec5"/></linearGradient>'
            '<linearGradient id="tile" x2="0.2" y2="1"><stop stop-color="#3b3e41"/>'
            '<stop offset="1" stop-color="#303337"/></linearGradient></defs>'
            '<rect x="5" y="5" width="118" height="118" rx="24" fill="url(#tile)"/>'
            '<g transform="translate(18 18) scale(.72)" fill="none" stroke="url(#ink)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">'
            + shape + '</g></svg>')


def main():
    renderer = shutil.which("magick") or shutil.which("convert")
    if not renderer:
        raise SystemExit("ImageMagick is required for SVG supersampling")
    (PACK / "sources").mkdir(parents=True, exist_ok=True)
    previous = {}
    if (PACK / "emojis.json").exists():
        previous = {entry["key"]: entry for entry in json.loads((PACK / "emojis.json").read_text())["emojis"]}
    entries = []
    for key, label, english, fallback, constant, shape in ICONS:
        source = PACK / "sources" / (key + ".svg")
        source.write_text(svg(shape) + "\n")
        target = PACK / (key + ".png")
        render(renderer, svg(shape), target)
        data = target.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        old = previous.get("player_" + key, {})
        old_names = list(old.get("previous_names", []))
        name = f"ct_player_{key}_{sha[:6]}"
        if old.get("name") and old["name"] != name and old["name"] not in old_names:
            old_names.append(old["name"])
        entries.append({
            "key": "player_" + key, "name": name, "previous_names": old_names,
            "label": label, "label_en": english, "category": "Support" if key in ("user", "channel") else "Musik",
            "fallback": fallback, "constants": [constant], "replaces_keys": [],
            "keywords": [key, label, english], "file": f"playback/{key}.png",
            "source_file": f"playback/sources/{key}.svg", "source_url": "",
            "animated": False, "width": 128, "height": 128, "bytes": len(data), "sha256": sha,
            "provider": "CloudTIX Player", "style": "gray", "background": "gray",
            "visual_style": "neutral-background",
            "dashboard_visible": False, "manual_only": False,
        })
    (PACK / "emojis.json").write_text(json.dumps({
        "schema_version": 1, "brand": "CloudTIX", "provider": "CloudTIX Player",
        "source": "Original CloudTIX SVG control symbols and member silhouette", "emojis": entries,
    }, ensure_ascii=False, indent=2) + "\n")
    print(f"Built {len(entries)} original playback/support emojis")


if __name__ == "__main__":
    main()
