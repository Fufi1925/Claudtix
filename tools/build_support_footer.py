"""Build the compact animated CloudTIX footer used by support case cards."""
from pathlib import Path
import shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "bot/assets/support-footer.gif"
FONT = ImageFont.truetype("DejaVuSans-Bold.ttf", 23)
logo = Image.open(ROOT / "dashboard/public/design-logos/cloud.png").convert("RGBA")
logo.thumbnail((38, 38), Image.Resampling.LANCZOS)
frames = []
for frame in range(20):
    image = Image.new("RGB", (1000, 64), "#0b0b0b")
    draw = ImageDraw.Draw(image)
    for start, end in ((12, 393), (607, 988)):
        for x in range(start, end):
            mix = ((x + frame * 8) % 700) / 700
            color = tuple(int(a + (b - a) * mix) for a, b in zip((131, 200, 161), (161, 174, 221)))
            draw.line((x, 29, x, 35), fill=color)
    image.paste(logo, (419, (64 - logo.height) // 2), logo)
    draw.text((464, 18), "CloudTIX", font=FONT, fill="white")
    frames.append(image)
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
frames[0].save(OUTPUT, save_all=True, append_images=frames[1:], duration=100, loop=0, optimize=True)
shutil.copyfile(OUTPUT, ROOT / 'dashboard/public/support-footer.gif')
print(OUTPUT)
