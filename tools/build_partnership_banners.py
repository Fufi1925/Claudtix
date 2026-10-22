"""Reuse the original animated CloudTIX clouds, logo and monochrome branding.

Only fixed typography and the existing bot icon are composed over the original
animation. ffmpeg keeps the background moving; no generated magenta artwork is
used. Run locally; deployment sends the bundled GIFs without running this tool.
"""

from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "bot/assets/partnership"
BACKGROUND = ROOT / "dashboard/public/banner_cloudtix_nur_wolken_weiss.gif"
LOGO = ROOT / "bot/assets/cloudtix-icon.png"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cloudtix-partner-banners-") as folder:
        for key, first, second in (
            ("benefits-de", "PARTNER", "VORTEILE"),
            ("benefits-en", "PARTNER", "BENEFITS"),
            ("introduction", "CLOUDTIX", "PARTNER"),
        ):
            top, bottom = Path(folder) / "top.txt", Path(folder) / "bottom.txt"
            top.write_text(first)
            bottom.write_text(second)
            filters = (
                "[0:v]fps=15,format=rgba[clouds];"
                "[1:v]scale=270:270,format=rgba,colorkey=0x000000:0.045:0.04[logo];"
                "[clouds][logo]overlay=680:35:shortest=1,"
                f"drawtext=fontfile={FONT}:textfile={top}:x=62:y=111:fontsize=46:fontcolor=0xb4b4b4:shadowcolor=black:shadowx=2:shadowy=3,"
                f"drawtext=fontfile={FONT}:textfile={bottom}:x=58:y=168:fontsize=70:fontcolor=white:shadowcolor=black:shadowx=2:shadowy=4,"
                "split[frames][colors];[colors]palettegen=max_colors=128[palette];"
                "[frames][palette]paletteuse=dither=bayer:bayer_scale=4"
            )
            subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-filter_complex_threads",
                    "1",
                    "-stream_loop",
                    "-1",
                    "-t",
                    "5.4",
                    "-i",
                    str(BACKGROUND),
                    "-loop",
                    "1",
                    "-t",
                    "5.4",
                    "-i",
                    str(LOGO),
                    "-filter_complex",
                    filters,
                    "-t",
                    "5.4",
                    "-loop",
                    "0",
                    str(ASSETS / (key + ".gif")),
                ],
                check=True,
            )
            print(f"Built {key}.gif", flush=True)


if __name__ == "__main__":
    main()
