"""Render original partnership SVG icons; no existing raster images are edited."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import shutil

from build_cloudy_emojis import render

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "bot/assets/emojis/cloudtix/partnership"
PUBLIC = ROOT / "dashboard/public/emojis/cloudtix/partnership"

ICONS = {
    "pink": (
        "Pinker Punkt",
        "Pink dot",
        "🟣",
        '<circle cx="64" cy="64" r="38" fill="url(#pink)"/>',
    ),
    "yellow": (
        "Gelber Punkt",
        "Yellow dot",
        "🟡",
        '<circle cx="64" cy="64" r="38" fill="url(#gold)"/>',
    ),
    "green": (
        "Grüner Punkt",
        "Green dot",
        "🟢",
        '<circle cx="64" cy="64" r="38" fill="url(#green)"/>',
    ),
    "trophy": (
        "Goldener Pokal",
        "Gold trophy",
        "🏆",
        '<path d="M36 23h56v25c0 22-13 34-28 34S36 70 36 48V23Z" fill="url(#gold)"/><path d="M35 32H20v13c0 17 11 24 25 24M93 32h15v13c0 17-11 24-25 24" fill="none" stroke="#f5ac18" stroke-width="10"/><path d="M64 78v20M45 105h38" stroke="#ffc52c" stroke-width="12" stroke-linecap="round"/>',
    ),
    "globe": (
        "Weltkugel",
        "Globe",
        "🌐",
        '<circle cx="64" cy="64" r="43" fill="none" stroke="url(#silver)" stroke-width="10"/><path d="m27 36 22 5 5 20-14 10 8 19m20-68 7 19 22 8-5 16-19 4-8 29-11-6-3-20-18-10" fill="none" stroke="#bcc2cb" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
    "arrow": (
        "Grüner Pfeil",
        "Green arrow",
        "➡️",
        '<path d="M20 64h85M76 33l31 31-31 31" fill="none" stroke="url(#green)" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
    "sitemap": (
        "Partner-Netzwerk",
        "Partner network",
        "🏛️",
        '<path d="M64 44v22M26 85V66h76v19M64 66v19" fill="none" stroke="#c4cad2" stroke-width="8"/><rect x="50" y="18" width="28" height="28" rx="5" fill="url(#silver)"/><g fill="url(#silver)"><rect x="14" y="84" width="25" height="28" rx="4"/><rect x="52" y="84" width="25" height="28" rx="4"/><rect x="90" y="84" width="25" height="28" rx="4"/></g>',
    ),
    "link": (
        "Verknüpfung",
        "Link",
        "🔗",
        '<g fill="none" stroke="url(#silver)" stroke-width="12" stroke-linecap="round"><path d="m73 42 10-10a20 20 0 0 1 28 28L91 80a20 20 0 0 1-28 0M55 86 45 96a20 20 0 0 1-28-28l20-20a20 20 0 0 1 28 0"/><path d="m46 81 36-36"/></g>',
    ),
    "user": (
        "Mitglied",
        "Member",
        "👤",
        '<circle cx="64" cy="36" r="22" fill="url(#silver)"/><path d="M20 110V95c0-23 18-34 44-34s44 11 44 34v15Z" fill="url(#silver)"/>',
    ),
    "announcement": (
        "Ankündigung",
        "Announcement",
        "📣",
        '<path d="m24 45 70-22v64L24 70Z" fill="url(#silver)"/><rect x="14" y="45" width="18" height="25" rx="5" fill="#b8bec9"/><path d="m39 76 6 28h17l-8-33" fill="#b8bec9"/><path d="m105 37 9-7m-8 25h12m-13 18 10 7" fill="none" stroke="#e0e2e9" stroke-width="7" stroke-linecap="round"/>',
    ),
    "up": (
        "Oranger Aufwärtspfeil",
        "Orange up arrow",
        "⬆️",
        '<path d="M49 110V61H24l40-45 40 45H79v49Z" fill="url(#orange)"/>',
    ),
    "calendar": (
        "Kalender",
        "Calendar",
        "📅",
        '<rect x="21" y="26" width="86" height="83" rx="10" fill="url(#silver)"/><path d="M21 49V37q0-11 11-11h64q11 0 11 11v12Z" fill="#ec5d71"/><path d="M42 17v22m44-22v22" stroke="#f5f5f7" stroke-width="9" stroke-linecap="round"/><g fill="#717783"><rect x="34" y="62" width="12" height="12" rx="2"/><rect x="58" y="62" width="12" height="12" rx="2"/><rect x="82" y="62" width="12" height="12" rx="2"/><rect x="34" y="85" width="12" height="12" rx="2"/><rect x="58" y="85" width="12" height="12" rx="2"/></g>',
    ),
    "ticket": (
        "Partnerschaftsticket",
        "Partnership ticket",
        "🎟️",
        '<g transform="rotate(-39 64 64)"><path d="M21 38h86v16a11 11 0 0 0 0 22v16H21V76a11 11 0 0 0 0-22Z" fill="none" stroke="url(#silver)" stroke-width="10"/><path d="M76 44v42" stroke="#c1c7d2" stroke-width="7" stroke-dasharray="7 6"/><path d="M38 58h23m-23 15h16" stroke="#c1c7d2" stroke-width="6" stroke-linecap="round"/></g>',
    ),
    "check": (
        "Grünes Bestätigt-Siegel",
        "Green verified seal",
        "✅",
        '<path d="m64 10 13 10 16 2 5 15 12 12-4 16 1 17-14 8-9 14-17-1-16 5-12-12-16-4-3-17-9-14 9-14 2-17 16-5Z" fill="url(#green)"/><path d="m39 63 17 18 32-35" fill="none" stroke="#f7fff8" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
    "code": (
        "Grüne Code-Klammern",
        "Green code braces",
        "💻",
        '<path d="M45 22H33v26q0 16-16 16 16 0 16 16v26h12m38-84h12v26q0 16 16 16-16 0-16 16v26H83" fill="none" stroke="url(#green)" stroke-width="10" stroke-linecap="round"/><path d="m71 43-15 42" stroke="#42ef7d" stroke-width="8" stroke-linecap="round"/>',
    ),
    "important": (
        "Grünes Ausrufezeichen",
        "Green exclamation",
        "❕",
        '<path d="M54 17h20l-4 66H58Z" fill="url(#green)"/><circle cx="64" cy="104" r="10" fill="#35f17b"/>',
    ),
    "info": (
        "Information",
        "Information",
        "ℹ️",
        '<circle cx="64" cy="64" r="45" fill="url(#silver)"/><circle cx="64" cy="38" r="7" fill="#4f5660"/><path d="M64 57v33" stroke="#4f5660" stroke-width="12" stroke-linecap="round"/>',
    ),
    "enter": (
        "Bot hinzufügen",
        "Add bot",
        "📥",
        '<circle cx="76" cy="34" r="18" fill="url(#silver)"/><path d="M43 105V91c0-18 13-28 33-28s34 10 34 28v14Z" fill="url(#silver)"/><path d="M12 54h34m-13-13 14 13-14 13" fill="none" stroke="#e2e6ed" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
    "cloud": (
        "CloudTIX-Cloud",
        "CloudTIX cloud",
        "☁️",
        '<path d="M28 88C12 88 8 78 8 67c0-12 10-22 22-22 1-18 15-30 33-30 15 0 26 8 31 21 14-3 27 8 27 23 0 15-8 29-26 29Z" fill="url(#pink)"/><path d="M35 103h58" stroke="#e64dbf" stroke-width="10" stroke-linecap="round"/>',
    ),
    "settings": (
        "Dashboard-Einstellungen",
        "Dashboard settings",
        "⚙️",
        '<path d="m54 11 20 0 4 15 14 8 15-5 10 18-11 11v16l11 11-10 18-15-5-14 8-4 15H54l-4-15-14-8-15 5-10-18 11-11V58L11 47l10-18 15 5 14-8Z" fill="url(#silver)"/><circle cx="64" cy="66" r="23" fill="#454a54"/><circle cx="64" cy="66" r="10" fill="#ced4df"/>',
    ),
}


def svg(shape):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="pink" x2="0.2" y2="1"><stop stop-color="#ff42c8"/><stop offset="1" stop-color="#b6008c"/></linearGradient><linearGradient id="green" x2="0.2" y2="1"><stop stop-color="#72ff96"/><stop offset="1" stop-color="#08bd42"/></linearGradient><linearGradient id="gold" x2="0.3" y2="1"><stop stop-color="#fff47a"/><stop offset="1" stop-color="#efa700"/></linearGradient><linearGradient id="orange" x2="0.2" y2="1"><stop stop-color="#ffb46b"/><stop offset="1" stop-color="#ed6c32"/></linearGradient><linearGradient id="silver" x2="0.25" y2="1"><stop stop-color="#f1f2f5"/><stop offset="1" stop-color="#9aa2b0"/></linearGradient></defs>'
        + shape
        + "</svg>"
    )


def main():
    renderer = shutil.which("magick") or shutil.which("convert")
    if not renderer:
        raise SystemExit("ImageMagick is required for SVG supersampling")
    entries = []
    for base, (label, english, fallback, shape) in ICONS.items():
        key = "partner_" + base
        (PACK / "sources").mkdir(parents=True, exist_ok=True)
        source = PACK / "sources" / (key + ".svg")
        source.write_text(svg(shape) + "\n")
        target = PACK / (key + ".png")
        render(renderer, svg(shape), target)
        data = target.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        entries.append(
            {
                "key": key,
                "name": f"ct_{key}_{sha[:6]}",
                "label": label,
                "label_en": english,
                "category": "Partnerschaft",
                "fallback": fallback,
                "constants": [],
                "replaces_keys": [],
                "keywords": ["partner", "partnership", "Partnerschaft", base],
                "file": f"partnership/{key}.png",
                "source_file": f"partnership/sources/{key}.svg",
                "equivalent_sources": [],
                "source_url": "",
                "animated": False,
                "width": 128,
                "height": 128,
                "bytes": len(data),
                "sha256": sha,
                "provider": "CloudTIX Partnership",
                "style": "color",
                "background": "transparent",
                "visual_style": "partnership-reference",
                "dashboard_visible": True,
                "manual_only": True,
                "preview_file": f"partnership/{key}.png",
                "static_file": f"partnership/{key}.png",
                "animation_frames": 1,
                "animation_duration_ms": 0,
                "animation_playback": "still",
            }
        )
    (PACK / "emojis.json").write_text(
        json.dumps(
            {
                "schema_version": 1,
                "brand": "CloudTIX",
                "provider": "CloudTIX Partnership",
                "source": "Original vector icons inspired by the user-provided partnership message references",
                "emojis": entries,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n"
    )
    shutil.copytree(PACK, PUBLIC, dirs_exist_ok=True)
    print(f"Built {len(entries)} original partnership emojis")


if __name__ == "__main__":
    main()
