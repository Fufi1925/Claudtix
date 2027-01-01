"""Die Bio des Hauptbots: Text mit Emojis aus dem Paket „mono“ und einmalige Übernahme bei Discord.

Discord führt die Bio als Beschreibung der Anwendung. Jede Fassung wird genau
einmal gesetzt. Wer die Bio danach im Developer Portal ändert, behält seinen Text.
"""
import asyncio
import hashlib
import json
import logging
import os
from pathlib import Path
import tempfile

LOG = logging.getLogger("cloudtix.bio")
BOT_DIR = Path(__file__).resolve().parents[1]
PACK = BOT_DIR / "assets/emojis/cloudtix/mono/emojis.json"
LIMIT = 400
# Nur eine Bio mit dieser Adresse gehört zu CloudTIX. Eigene Bots und fremde
# Installationen mit demselben Quelltext behalten ihre Beschreibung.
OWN_MARK = "cloudtix.vercel.app"
KEYS = ("rocket", "shield_check", "globe", "link_blue", "love")
# 1791633600 ist der 10. Oktober 2026, 12 Uhr UTC. Discord zeigt daraus „vor … Monaten“.
TEXT = """{rocket} All-in-one Discord server management
{shield_check} Powerful, reliable, and fully customizable
{globe} Trusted by 100+ servers since <t:1791633600:R>

{link_blue} https://cloudtix.vercel.app/

**OUR PARTNER** {love}
https://vibrmusicproject.vercel.app/"""


def _state_path():
    return Path(os.getenv("DATA_DIR") or BOT_DIR).expanduser() / "jsondb/cloudtix-bio.json"


def revision():
    return hashlib.sha256(TEXT.encode()).hexdigest()[:16]


def _applied():
    try:
        return json.loads(_state_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _remember(application_id, previous):
    path = _state_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent,
                                     prefix=".cloudtix-bio-", delete=False) as handle:
        json.dump({"application_id": application_id, "revision": revision(), "previous": previous}, handle,
                  ensure_ascii=False, indent=2)
    os.replace(handle.name, path)


def render(codes):
    text = TEXT.format(**codes)
    if len(text) > LIMIT:
        raise ValueError(f"Bio hat {len(text)} statt höchstens {LIMIT} Zeichen")
    return text


async def _emoji_codes(request, application_id):
    """Codes der fünf Emojis oder None, solange eines noch hochgeladen wird."""
    names = {entry["key"]: entry["name"] for entry in json.loads(PACK.read_text(encoding="utf-8"))["emojis"]}
    ids = {item["name"]: item["id"] for item in
           (await request("GET", f"/applications/{application_id}/emojis"))["items"]}
    if any(names["mono_" + key] not in ids for key in KEYS):
        return None
    # Discord zeigt Emojis anhand der ID an und zählt den ganzen Code zur
    # Länge. Mit den vollen Paketnamen wäre die Bio über 400 Zeichen lang.
    return {key: f"<:{key}:{ids[names['mono_' + key]]}>" for key in KEYS}


async def update(request):
    """Setzt die aktuelle Fassung. None heißt: Emojis fehlen noch, später erneut."""
    application = await request("GET", "/applications/@me")
    application_id, previous = str(application["id"]), application.get("description") or ""
    state = _applied()
    if state.get("application_id") == application_id and state.get("revision") == revision():
        return False
    if OWN_MARK not in previous:
        return False
    codes = await _emoji_codes(request, application_id)
    if codes is None:
        return None
    wanted = render(codes)
    if previous != wanted:
        await request("PATCH", "/applications/@me", {"description": wanted})
        stored = (await request("GET", "/applications/@me")).get("description") or ""
        # Discord darf Leerraum am Rand kürzen, mehr nicht.
        if stored.strip() != wanted:
            raise RuntimeError("Discord hat die Bio nicht wie gesendet gespeichert")
    _remember(application_id, previous)
    return True


async def update_from_bot(bot):
    """Nach der Anmeldung starten. Ein Fehler betrifft nur die Bio, nie den Bot."""
    from discord.http import Route

    async def request(method, path, payload=None):
        # Der Client von discord.py wartet Rate-Limits selbst ab.
        return await bot.http.request(Route(method, path), **({"json": payload} if payload else {}))

    try:
        await bot.wait_until_ready()
        # Fehlende Emojis lädt panel_emojis.worker im Hintergrund hoch.
        for _ in range(60):
            result = await update(request)
            if result is not None:
                if result:
                    LOG.info("Bio des Bots aktualisiert")
                return
            await asyncio.sleep(60)
    except Exception as error:
        LOG.warning("Bio des Bots nicht aktualisiert (%s), nächster Versuch beim Neustart", type(error).__name__)
