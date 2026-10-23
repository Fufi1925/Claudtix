"""Build the compact animated CloudTIX footer with a transparent background."""
from pathlib import Path
from hashlib import sha256
import json
import shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "bot/assets/support-footer.gif"
FONT = ImageFont.truetype("DejaVuSans-Bold.ttf", 23)
logo = Image.open(ROOT / "dashboard/public/design-logos/cloud.png").convert("RGBA")
logo.thumbnail((38, 38), Image.Resampling.LANCZOS)
frames = []
for frame in range(20):
    image = Image.new("RGBA", (1000, 64), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    for start, end in ((12, 393), (607, 988)):
        for x in range(start, end):
            mix = ((x + frame * 8) % 700) / 700
            color = tuple(int(a + (b - a) * mix) for a, b in zip((131, 200, 161), (161, 174, 221)))
            draw.line((x, 29, x, 35), fill=color)
    image.alpha_composite(logo, (419, (64 - logo.height) // 2))
    draw.text((464, 18), "CloudTIX", font=FONT, fill="white")
    # GIF supports a single transparent palette entry. Reserve index 255 so
    # opaque artwork can never accidentally become transparent after quantizing.
    palette = image.convert("RGB").quantize(colors=255)
    palette.putpalette(palette.getpalette()[:765] + [0, 0, 0])
    palette.paste(255, mask=image.getchannel("A").point(lambda a: 255 if a < 128 else 0))
    frames.append(palette)
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
frames[0].save(OUTPUT, save_all=True, append_images=frames[1:], duration=100, loop=0,
               transparency=255, background=255, disposal=2, optimize=False)
shutil.copyfile(OUTPUT, ROOT / 'dashboard/public/support-footer.gif')
metadata = {"filename": OUTPUT.name, "revision": sha256(OUTPUT.read_bytes()).hexdigest()[:12]}
(ROOT / 'dashboard/lib/advertising-banner.json').write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
print(OUTPUT)
