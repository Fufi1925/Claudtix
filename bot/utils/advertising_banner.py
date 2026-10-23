"""One advertising footer asset for every Discord module."""
from hashlib import sha256
from pathlib import Path

FILENAME = "support-footer.gif"
FOOTER = Path(__file__).resolve().parents[1] / "assets" / FILENAME
ATTACHMENT_URL = f"attachment://{FILENAME}"
REVISION = sha256(FOOTER.read_bytes()).hexdigest()[:12]
