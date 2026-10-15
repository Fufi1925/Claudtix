#!/usr/bin/env python3
"""Compose generated action artwork over the original animated CloudTIX clouds.

ffmpeg performs all animation composition. No runtime generation or network.
The generated sprite source is committed so deployment needs neither image AI
nor this build tool. Rebuild with: python tools/build_moderation_banners.py
"""
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "bot/assets/moderation"
BACKGROUND = ROOT / "dashboard/public/banner_cloudtix_nur_wolken_weiss.gif"
LOGO = ROOT / "dashboard/public/emojis/cloudtix/neutral/neutral_cloud.png"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

COPY = [
    ("ban", ("Access", "restricted"), ("Zugang", "gesperrt"), "#e79b94"),
    ("kick", ("Time to", "step out"), ("Server", "verlassen"), "#edba6f"),
    ("mute", ("Take a", "moment"), ("Eine kurze", "Pause"), "#9cace1"),
    ("unmute", ("Your voice", "is back"), ("Du kannst", "wieder reden"), "#83c8a1"),
    ("unban", ("A fresh", "start"), ("Ein neuer", "Anfang"), "#83c8a1"),
    ("warn", ("A friendly", "reminder"), ("Beachte bitte", "die Regeln"), "#edba6f"),
    ("warnings_cleared", ("A clean", "slate"), ("Wieder", "bei null"), "#83c8a1"),
    ("honeypot", ("Keep your", "account safe"), ("Schütze deinen", "Account"), "#e79b94"),
    ("warning_removed", ("One less", "warning"), ("Verwarnung", "entfernt"), "#83c8a1"),
]


def run(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-filter_complex_threads", "1", *args], check=True)


def main():
    if not shutil.which("ffmpeg"):
        raise SystemExit("Install ffmpeg before rebuilding the bundled banners.")
    with tempfile.TemporaryDirectory(prefix="cloudtix-action-banners-") as folder:
        temp = Path(folder)
        # The generated artwork is 1280 square, four columns and two rows.
        for index, (action, english, german, colour) in enumerate(COPY):
            # Single/all warning removals have different typography and images.
            index = 6 if action == "warning_removed" else index
            icon = temp / f"{action}.png"
            run("-i", str(ART / "action-artwork.png"), "-vf",
                f"crop=320:640:{index % 4 * 320}:{index // 4 * 640},crop=320:440:0:{150 if index < 4 else 0},scale=210:240:force_original_aspect_ratio=decrease,pad=240:240:(ow-iw)/2:(oh-ih)/2:black",
                "-frames:v", "1", str(icon))
            for language, lines in (("en", english), ("de", german)):
                # Text files preserve UTF-8 and avoid ffmpeg drawtext escaping.
                text_files = []
                for number, line in enumerate(lines):
                    path = temp / f"line{number}.txt"
                    path.write_text(line, encoding="utf-8")
                    text_files.append(path)
                filters = (
                    "[0:v]crop=1000:320:0:0,fps=12,drawbox=x=30:y=32:w=940:h=256:color=0x151518@0.76:t=fill,"
                    f"drawbox=x=30:y=32:w=5:h=256:color={colour}:t=fill[bg];"
                    "[1:v]format=rgba,colorkey=0x000000:0.08:0.03[icon];"
                    "[2:v]scale=28:28,format=rgba[logo];"
                    "[bg][icon]overlay=x=722:y='40+3*sin(t*2.3)':shortest=1[art];"
                    "[art][logo]overlay=66:58:shortest=1,"
                    f"drawtext=fontfile={FONT}:text='CLOUDTIX':x=106:y=64:fontsize=16:fontcolor=0xbebec5,"
                    f"drawtext=fontfile={FONT}:textfile={text_files[0]}:x=66:y=110:fontsize=48:fontcolor=white,"
                    f"drawtext=fontfile={FONT}:textfile={text_files[1]}:x=66:y=171:fontsize=48:fontcolor={colour},"
                    "split[frames][colors];[colors]palettegen=max_colors=128[palette];"
                    "[frames][palette]paletteuse=dither=bayer:bayer_scale=4"
                )
                output = ART / f"{action}-{language}-v1.gif"
                run("-stream_loop", "-1", "-t", "5.4", "-i", str(BACKGROUND),
                    "-loop", "1", "-t", "5.4", "-i", str(icon),
                    "-loop", "1", "-t", "5.4", "-i", str(LOGO),
                    "-filter_complex", filters, "-t", "5.4", "-loop", "0", str(output))
                print(f"Created {output.relative_to(ROOT)} ({output.stat().st_size // 1024} KiB)", flush=True)


if __name__ == "__main__":
    main()
