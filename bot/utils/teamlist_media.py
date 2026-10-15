"""Validate teamlist artwork without executing files or downloading links."""
from __future__ import annotations

import base64
import binascii
import hashlib
import io
from urllib.parse import urlsplit

from PIL import Image, UnidentifiedImageError

MAX_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 4096 * 4096
FORMATS = {"PNG": ("image/png", "png"), "JPEG": ("image/jpeg", "jpg"),
    "GIF": ("image/gif", "gif"), "WEBP": ("image/webp", "webp")}


def image_url(value):
    if not isinstance(value, str) or len(value) > 2048:
        raise ValueError("Der Bildlink darf höchstens 2048 Zeichen lang sein.")
    value = value.strip()
    if not value:
        return ""
    try:
        parts = urlsplit(value)
        valid = (parts.scheme == "https" and parts.hostname and not parts.username
            and not parts.password and not any(char.isspace() or ord(char) < 32 for char in value))
        _ = parts.port
    except ValueError:
        valid = False
    if not valid:
        raise ValueError("Bitte einen direkten HTTPS-Link zu einem Bild oder GIF verwenden.")
    return value


def decode_upload(raw):
    if raw is None:
        return None
    if not isinstance(raw, dict) or not isinstance(raw.get("data_url"), str):
        raise ValueError("Bitte ein Bild oder GIF hochladen.")
    value = raw["data_url"]
    if len(value) > 4 * ((MAX_BYTES + 2) // 3) + 100:
        raise ValueError("Das Bild oder GIF darf höchstens 8 MiB groß sein.")
    try:
        header, encoded = value.split(",", 1)
        mime = header.removeprefix("data:").removesuffix(";base64")
        if header != f"data:{mime};base64" or mime not in {pair[0] for pair in FORMATS.values()}:
            raise ValueError("Bitte PNG, JPEG, GIF oder WebP verwenden.")
        data = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError("Das Bild oder GIF ist ungültig. Bitte PNG, JPEG, GIF oder WebP verwenden.") from error
    if not data or len(data) > MAX_BYTES:
        raise ValueError("Das Bild oder GIF darf höchstens 8 MiB groß sein.")
    try:
        with Image.open(io.BytesIO(data)) as picture:
            detected = FORMATS.get(picture.format)
            width, height = picture.size
            if detected is None or detected[0] != mime:
                raise ValueError("Der Dateiinhalt entspricht keinem unterstützten Bildformat.")
            if width < 1 or height < 1 or width * height > MAX_PIXELS or max(width, height) > 8192:
                raise ValueError("Das Bild ist zu groß aufgelöst. Bitte höchstens 16 Megapixel verwenden.")
            frames = getattr(picture, "n_frames", 1)
            if frames > 500:
                raise ValueError("Das GIF darf höchstens 500 Frames enthalten.")
            picture.seek(0)
            picture.load()
        # Keep the original bytes; do not flatten animated GIFs/WebP.
    except (UnidentifiedImageError, OSError, EOFError, Image.DecompressionBombError) as error:
        raise ValueError("Das Bild oder GIF ist beschädigt oder nicht lesbar.") from error
    name = str(raw.get("name") or f"teamlist.{detected[1]}").replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(char for char in name if ord(char) >= 32 and ord(char) != 127)[:100]
    return {"data": data, "digest": hashlib.sha256(data).hexdigest(), "mime": mime,
        "extension": detected[1], "name": name or f"teamlist.{detected[1]}",
        "width": width, "height": height, "animated": frames > 1}
