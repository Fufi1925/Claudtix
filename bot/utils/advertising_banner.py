"""One advertising footer asset for every Discord module."""
from hashlib import sha256
from pathlib import Path
import json
import logging
import threading
import time

FILENAME = "support-footer.gif"
FOOTER = Path(__file__).resolve().parents[1] / "assets" / FILENAME
ATTACHMENT_URL = f"attachment://{FILENAME}"
REVISION = sha256(FOOTER.read_bytes()).hexdigest()[:12]
PUBLIC_URL = f"https://cloudtix.vercel.app/{FILENAME}?v={REVISION}"
_limited = {}
_limit_lock = threading.Lock()
_log = logging.getLogger(__name__)


def _without_upload(kwargs):
    """Only the shipped public footer may use its existing HTTPS image URL.

    Never drop or publish user attachments. Changing the wire representation
    leaves the original view, callbacks, nonce and allowed mentions intact.
    """
    files = kwargs.get("files")
    if not files or len(files) != 1:
        return None
    file = files[0]
    try:
        own = file.filename == FILENAME and Path(file.fp.name).resolve() == FOOTER.resolve()
    except (AttributeError, TypeError, ValueError):
        return None
    if not own:
        return None
    form = kwargs.get("form") or kwargs.get("multipart")
    if not form:
        return None
    try:
        payload = json.loads(next(part["value"] for part in form if part.get("name") == "payload_json"))
    except (ValueError, KeyError, StopIteration, TypeError):
        return None
    replaced = False
    def rewrite(value):
        nonlocal replaced
        if isinstance(value, str) and value == ATTACHMENT_URL:
            replaced = True
            return PUBLIC_URL
        if isinstance(value, dict):
            result = {}
            for key, item in value.items():
                if key == "attachments" and isinstance(item, list):
                    # Interaction callbacks nest these inside data; ordinary
                    # messages/webhooks carry them at the top level.
                    item = [entry for entry in item if not (isinstance(entry, dict)
                            and str(entry.get("id")) == "0" and entry.get("filename") == FILENAME)]
                result[key] = rewrite(item)
            return result
        if isinstance(value, list):
            return [rewrite(item) for item in value]
        return value
    payload = rewrite(payload)
    if not replaced:
        return None
    result = {key: value for key, value in kwargs.items() if key not in ("files", "form", "multipart")}
    result["payload" if "multipart" in kwargs else "json"] = payload
    return result


async def request(original, route, *, guild_id=None, **kwargs):
    """400001 restricts guild uploads, not channel access or ordinary messages."""
    from discord import HTTPException
    alternate = _without_upload(kwargs)
    now = time.monotonic()
    with _limit_lock:
        limited = bool(guild_id and _limited.get(guild_id, 0) > now)
    if alternate is not None and limited:
        return await original(route, **alternate)
    try:
        return await original(route, **kwargs)
    except HTTPException as error:
        if error.status != 403 or error.code != 400001 or alternate is None:
            raise
        if guild_id:
            # A bounded, temporary observation; a later request can try uploads again.
            with _limit_lock:
                if len(_limited) >= 512:
                    _limited.pop(next(iter(_limited)))
                _limited[guild_id] = time.monotonic() + 600
        _log.info("Discord upload restriction 400001: using the existing public animated footer; guild=%s", guild_id)
        return await original(route, **alternate)
