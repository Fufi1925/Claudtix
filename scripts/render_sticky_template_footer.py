"""Render the simple purple footer used by the editable Dizzy sticky preset."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]


def main():
    image = Image.new("RGBA", (1200, 62), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype("DejaVuSans-Bold.ttf", 30)
    label = "CloudTIX"
    left, _, right, _ = draw.textbbox((0, 0), label, font=font)
    width = right - left
    center = image.width // 2
    draw.rounded_rectangle((6, 26, center - width // 2 - 22, 38), radius=6, fill="#493178")
    draw.rounded_rectangle((center + width // 2 + 22, 26, 1194, 38), radius=6, fill="#493178")
    draw.text((center, 31), label, font=font, anchor="mm", fill="#f5f2ff")
    target = ROOT / "dashboard/public/images/sticky/dizzy-footer.png"
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, optimize=True)
    print(f"Rendered {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
