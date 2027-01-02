# ╔══════════════════════════════════════════════════════════════════╗
# ║   Design -- wie der Bot auf diesem Server aussieht               ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
Der Design-Reiter: Nickname, Server-Avatar, Server-Banner und Guild-Bio.
Sammlungslogos verwenden eigene lokale Dateien. Schrift, Effekt und Farben sind
Discords eigene Namensstile, siehe utils/name_style.py.

Nur das Server-Profil
---------------------
Alles hier gilt ausschliesslich auf dem gewaehlten Server. Der globale
Bot-Name bleibt unangetastet -- Discord laesst davon nur zwei
Aenderungen pro Stunde zu, und eine davon traefe alle 154 Server
gleichzeitig.

Wer darf
--------
Bestehende Premium-Freigabe für Server und Nutzer sowie eine der
Inhaber-/Freischaltbedingungen:

  * Inhaber des Servers, oder
  * der Server steht auf der Freischaltliste des Admin-Dashboards.

Die Freischaltliste taucht in der Antwort an das Nutzer-Dashboard
nirgends auf -- weder als Feld noch als Text. Fuer den Nutzer sieht
ein freigeschalteter Server genauso aus wie einer, auf dem er Inhaber
ist. Ausdrueckliche Vorgabe.
"""

from __future__ import annotations

import base64
import binascii
import asyncio
import re
import time
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException, Request

from api.db_manager import db_manager
from api.dependencies import get_bot
from utils import feature_audit, guild_locale, guild_settings, name_style
from utils import guild_design as store
from utils import feature_gates

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()

LARGE_IMAGE_ACTOR = "1033826242270609449"
LARGE_IMAGE_BYTES = 50 * 1024 * 1024
CHUNK_BYTES = 2304 * 1024
_uploads: dict[str, dict] = {}


def _image_limit(actor: str) -> int:
    return LARGE_IMAGE_BYTES if actor == LARGE_IMAGE_ACTOR else store.MAX_IMAGE_BYTES


def _expire_uploads() -> None:
    now = time.monotonic()
    for key in list(_uploads):
        if _uploads[key]["expires"] < now:
            del _uploads[key]


def _expire_one(upload_id: str, expires: float) -> None:
    upload = _uploads.get(upload_id)
    if upload and upload["expires"] == expires and time.monotonic() >= expires:
        _uploads.pop(upload_id, None)


async def _db():
    connection = await db_manager.get_connection(store.DB_PATH)
    await store.ensure_schema(connection)
    return connection


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(
            status_code=404, detail="Der Bot ist nicht auf diesem Server."
        )
    return guild


def _hat_premium(guild_id: int, *, configure: bool = False) -> bool:
    return (feature_gates.can_configure_premium_guild(guild_id) if configure
            else feature_gates.is_premium_guild(guild_id))

def _bild_daten(roh: str, feld: str) -> bytes:
    """Ein Bild aus dem Browser in Bytes verwandeln.

    Erwartet wird eine Data-URL (`data:image/png;base64,...`), so wie
    ein `<input type="file">` sie ueber `FileReader` liefert. Der
    Umweg ueber base64 ist bewusst: der Dashboard-Proxy reicht JSON
    durch, und ein zweiter Weg fuer Formulardaten waere eine weitere
    Stelle, an der etwas schieflaufen kann.
    """
    if not roh.startswith("data:"):
        raise HTTPException(
            status_code=400,
            detail=f"{feld}: erwartet wird ein hochgeladenes Bild.",
        )

    try:
        kopf, nutzdaten = roh.split(",", 1)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{feld}: Bild unlesbar.")

    typ = kopf.split(";")[0].removeprefix("data:").lower()
    if typ not in store.ERLAUBTE_TYPEN:
        raise HTTPException(
            status_code=400,
            detail=(
                f"{feld}: {typ or 'unbekanntes Format'} geht nicht. "
                "Erlaubt sind PNG, JPEG, GIF und WebP."
            ),
        )

    try:
        daten = base64.b64decode(nutzdaten, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail=f"{feld}: Bild unlesbar.")

    if not daten:
        raise HTTPException(status_code=400, detail=f"{feld}: Bild ist leer.")
    if len(daten) > store.MAX_IMAGE_BYTES:
        grenze = store.MAX_IMAGE_BYTES // (1024 * 1024)
        raise HTTPException(
            status_code=400,
            detail=f"{feld}: höchstens {grenze} MB.",
        )
    return daten


def _aktuelles_aussehen(guild, member=None) -> dict:
    """Wie der Bot auf diesem Server GERADE aussieht.

    Das ist die Grundlage der Live-Vorschau: sie zeigt den echten
    Zustand, nicht den gespeicherten. Beides kann auseinanderlaufen,
    wenn jemand den Nickname von Hand in Discord aendert.
    """
    me = member if member is not None else getattr(guild, "me", None)
    if me is None:
        return {}

    def _url(wert):
        return str(wert.url) if wert is not None else None

    return {
        "name": getattr(me, "name", ""),
        "display_name": getattr(me, "display_name", ""),
        "nickname": getattr(me, "nick", None),
        # `display_avatar` faellt auf den globalen zurueck, wenn es
        # keinen Server-Avatar gibt -- genau das zeigt Discord auch.
        "avatar": _url(getattr(me, "display_avatar", None)),
        "guild_avatar": _url(getattr(me, "guild_avatar", None)),
        "global_avatar": _url(getattr(getattr(me, "_user", me), "avatar", None)),
        "banner": _url(getattr(me, "guild_banner", None)),
    }


def _weicht_ab(guild) -> dict:
    """Sieht der Bot hier anders aus als im Developer Portal?

    Das Portal-Profil ist das GLOBALE Profil: Name, globaler Avatar,
    kein Server-Banner. Alles, was ein Server-Profil zusaetzlich
    setzt, ist eine Abweichung -- und genau dann soll der Knopf
    „Auf Standard“ erscheinen.

    Gemessen wird am echten Zustand aus Discord, nicht an der eigenen
    Tabelle. Wer den Nickname von Hand in Discord setzt, hat auch
    eine Abweichung, obwohl in der Datenbank nichts steht.
    """
    me = getattr(guild, "me", None)
    if me is None:
        return {"abweichung": False, "felder": []}

    felder = []
    if getattr(me, "nick", None):
        felder.append("nickname")
    if getattr(me, "guild_avatar", None) is not None:
        felder.append("avatar")
    if getattr(me, "guild_banner", None) is not None:
        felder.append("banner")

    return {"abweichung": bool(felder), "felder": felder}


def _rechte(guild) -> dict:
    """Kann der Bot sein eigenes Profil ueberhaupt aendern?

    Den Nickname darf er nur mit „Nickname ändern" setzen. Ohne das
    Recht wird gespeichert und nichts passiert -- der haeufigste Fall
    von „es tut sich nichts".
    """
    me = getattr(guild, "me", None)
    if me is None:
        return {"ok": False, "detail": "Der Bot ist nicht auf dem Server."}

    rechte = getattr(me, "guild_permissions", None)
    if rechte is not None and not getattr(rechte, "change_nickname", False):
        return {
            "ok": False,
            "detail": (
                "Dem Bot fehlt das Recht „Nickname ändern“. Ohne das kann er "
                "seinen Namen auf diesem Server nicht setzen."
            ),
        }
    return {"ok": True, "detail": ""}


def _editable_name(current: dict, record: dict) -> str:
    base = record.get("nickname") or ""
    font = record.get("display_name_style", store.DEFAULT_STYLE)["font"]
    expected = store.render_name(base or current.get("name") or "CloudTIX", font) if font != "standard" else base
    return base if (current.get("nickname") or "") == expected else current.get("nickname") or ""


def _unicode_name(current: dict, record: dict) -> bool:
    """Der Name steht noch in Unicode-Zeichen der früheren Schriftarten in Discord."""
    font = record.get("display_name_style", store.DEFAULT_STYLE)["font"]
    return font != "standard" and bool(current.get("nickname")) and _editable_name(current, record) != current.get("nickname")


async def _stil(bot, guild, record: dict) -> dict:
    """Gespeicherter Schriftstil und ob Discord ihn gerade wirklich zeigt."""
    chosen = record.get("name_style")
    try:
        live = await name_style.live(bot, guild.id)
        state = "ok" if name_style.matches(chosen, live) else "differs"
    except Exception:  # noqa: BLE001 - die Seite bleibt auch ohne diese Auskunft nutzbar
        state = "unknown"
    return {"value": chosen, "state": state, "suggested": None if chosen else name_style.suggestion(record.get("display_name_style") or {}),
            **name_style.options()}


def _abgleich(record: dict, current: dict, stil: dict) -> dict:
    """Je Bereich: stimmt Discord mit dem gespeicherten Design überein?"""
    felder = {
        "nickname": "ok" if (_editable_name(current, record) or "") == (record.get("nickname") or "") else "differs",
        "avatar": "ok" if (current.get("guild_avatar") or None) == (record.get("avatar_url") or None) else "differs",
        "banner": "ok" if (current.get("banner") or None) == (record.get("banner_url") or None) else "differs",
        "name_style": stil["state"],
    }
    return {"checked_at": int(time.time()), "fields": felder}


async def _antwort(db, guild, record: dict, user_id: str, current: dict | None = None, *, bot=None, warning=None) -> dict:
    """Was das Dashboard bekommt.

    Enthaelt bewusst KEIN Feld darueber, ob der Server freigeschaltet
    wurde. `may_edit` ist ein einzelnes Ja/Nein -- warum, geht das
    Nutzer-Dashboard nichts an.
    """
    premium = feature_gates.has_premium_access(guild.id, user_id)
    darf = feature_gates.has_premium_access(guild.id, user_id, configure=True)
    current = current if current is not None else _aktuelles_aussehen(guild)
    stil = await _stil(bot, guild, record)
    fields = [key for key, value in (("nickname", current.get("nickname")), ("avatar", current.get("guild_avatar")), ("banner", current.get("banner")), ("bio", record.get("bio")), ("name_style", record.get("name_style"))) if value]
    setup = await guild_settings.setup_state(guild.id, "design")

    return {
        "guild_id": str(guild.id),
        "premium": premium,
        # Ein einziges Ja/Nein. Weder „owner" noch „unlocked" stehen
        # hier -- sonst waere die Freischaltliste aus dem Browser
        # ablesbar.
        "may_edit": bool(darf and await store.may_edit(db, guild, user_id)),
        "nickname": record.get("nickname"),
        "editable_nickname": _editable_name(current, record),
        "bio": record.get("bio") or "",
        "logo_id": record.get("logo_id") if current.get("guild_avatar") == record.get("avatar_url") else None,
        "logos": [{"id": key, "name": logo["name"], "url": logo["url"], "category": "Standard"} for key, logo in store.LOGOS.items()],
        "name_style": stil,
        "unicode_name": _unicode_name(current, record),
        "sync": _abgleich(record, current, stil),
        "setup": {**setup, "configured": bool(fields or record.get("updated_at"))},
        "warning": warning,
        "avatar_url": record.get("avatar_url"),
        "banner_url": record.get("banner_url"),
        "updated_at": record.get("updated_at") or 0,
        "current": current,
        # Woran das Dashboard erkennt, ob „Auf Standard“ ueberhaupt
        # etwas zu tun haette.
        "deviates": {"abweichung": bool(fields), "felder": fields},
        "permissions": _rechte(guild),
        "limits": {
            "nickname": store.MAX_NICK,
            "bio": store.MAX_BIO,
            "image_bytes": _image_limit(user_id),
            "types": list(store.ERLAUBTE_TYPEN),
        },
        "guild_name": getattr(guild, "name", ""),
        "guild_icon": (
            str(guild.icon.url) if getattr(guild, "icon", None) else None
        ),
    }


# ══════════════════════════════════════════════════════════════════════
#  Freischaltliste -- nur fuers Admin-Dashboard
# ══════════════════════════════════════════════════════════════════════
#
# Diese Routen stehen ABSICHTLICH vor `/{guild_id}`.
#
# Starlette nimmt die erste passende Route. Stuende `/{guild_id}`
# davor, faenge es zwar `/admin/unlocked` nicht ab (weil `guild_id`
# ein int ist und "admin" keiner), aber das ist Zufall: ein spaeterer
# Wechsel auf `str` wuerde die Admin-Routen still unerreichbar
# machen, und der Fehler waere ein 422 statt einer Liste.
#
# Im Nutzer-Dashboard wird die Liste nirgends erwaehnt.


@router.get("/admin/unlocked", summary="Freigeschaltete Server")
async def list_unlocked():
    db = await _db()
    return {"servers": await store.unlocked_list(db)}


@router.post("/admin/unlocked", summary="Server freischalten")
async def add_unlocked(data: dict, bot: "universitybot" = Depends(get_bot)):
    roh = str(data.get("guild_id") or "").strip()
    if not roh.isdigit():
        raise HTTPException(status_code=400, detail="Keine gültige Server-ID.")

    db = await _db()
    await store.unlock(
        db, int(roh),
        by=str(data.get("actor") or "dashboard"),
        note=str(data.get("note") or ""),
    )
    await feature_audit.log_action(
        "design_unlocked",
        actor=str(data.get("actor") or "dashboard"),
        detail=f"guild {roh}",
    )
    return {"servers": await store.unlocked_list(db)}


@router.delete("/admin/unlocked/{guild_id}", summary="Freischaltung zurücknehmen")
async def remove_unlocked(guild_id: int, actor: str = ""):
    db = await _db()
    entfernt = await store.lock(db, guild_id)
    if not entfernt:
        raise HTTPException(status_code=404, detail="Dieser Server war nicht freigeschaltet.")

    await feature_audit.log_action(
        "design_locked", actor=actor or "dashboard", detail=f"guild {guild_id}"
    )
    return {"servers": await store.unlocked_list(db)}


@router.post("/{guild_id}/standard", summary="Zurück auf das Portal-Profil")
async def reset_design(
    guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)
):
    """Server-Nickname, -Avatar und -Banner entfernen.

    Danach sieht der Bot hier wieder genau so aus wie im Developer
    Portal: globaler Name, globaler Avatar, kein Server-Banner.

    Warum eine eigene Route und nicht `POST /{guild_id}` mit lauter
    `null`: dort heisst ein fehlendes Feld „nicht anfassen“, und ein
    `null` im Bildfeld kam im Dashboard nie an -- gemessen in
    `repro/bug_design_reset.py`. Eine Route, deren einziger Zweck das
    Loeschen ist, kann man nicht versehentlich halb ausfuehren.

    Auch die Guild-Bio wird entfernt. Das globale Anwendungsprofil bleibt
    unberührt; der Schriftstil fällt auf Discords Standard zurück.
    """
    import discord

    guild = _guild_or_404(bot, guild_id)
    db = await _db()
    actor = str(data.get("actor") or "")

    if not feature_gates.has_premium_access(guild_id, actor, configure=True):
        raise HTTPException(status_code=403, detail="Dafür wird Premium benötigt.")

    if not await store.may_edit(db, guild, actor):
        raise HTTPException(
            status_code=403,
            detail="Das Design darf hier nur der Server-Inhaber ändern.",
        )

    me = getattr(guild, "me", None)
    if me is None:
        raise HTTPException(status_code=400, detail="Der Bot ist nicht erreichbar.")

    # Das gesamte Serverprofil auf einmal: ein halb zurueckgesetztes Profil waere
    # schlimmer als gar keins.
    try:
        edited = await me.edit(
            nick=None, avatar=None, banner=None, bio="",
            reason=f"Auf Standard zurückgesetzt von {actor}",
        )
    except discord.Forbidden as exc:
        raise HTTPException(
            status_code=400,
            detail=(
                "Discord hat abgelehnt. Meist fehlt dem Bot das Recht "
                f"„Nickname ändern“. ({exc.text or exc})"
            ),
        ) from exc
    except discord.HTTPException as exc:
        raise HTTPException(
            status_code=400, detail=f"Discord hat abgelehnt: {exc.text or exc}"
        ) from exc

    warning = None
    if (await store.get(db, guild_id)).get("name_style"):
        try:
            await name_style.apply(bot, guild_id, None, f"Auf Standard zurückgesetzt von {actor}")
        except name_style.StyleError as error:
            warning = {"de": error.de, "en": error.en}
    record = await store.clear(db, guild_id, actor=actor)

    await feature_audit.log_action(
        "design_reset", actor=actor, detail=f"guild {guild_id}"
    )
    current = _aktuelles_aussehen(guild)
    if edited is not None:
        current = _aktuelles_aussehen(guild, edited)
    return await _antwort(db, guild, record, actor, current, bot=bot, warning=warning)


@router.get("/{guild_id}", summary="Design dieses Servers")
async def get_design(
    guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)
):
    guild = _guild_or_404(bot, guild_id)
    db = await _db()
    record = await store.get(db, guild_id)
    return await _antwort(db, guild, record, actor, bot=bot)


@router.patch("/{guild_id}/setup", summary="Stand der geführten Einrichtung")
async def save_setup(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    actor, done = str(data.get("actor") or ""), data.get("done")
    if not feature_gates.has_premium_access(guild_id, actor, configure=True) or not await store.may_edit(await _db(), guild, actor):
        raise HTTPException(status_code=403, detail="Das Design darf hier nur der Server-Inhaber ändern.")
    if done is not None and type(done) is not bool:
        raise HTTPException(status_code=400, detail="Invalid request.")
    try:
        return await guild_settings.save_setup(guild_id, "design", step=data.get("step"), done=done)
    except (guild_settings.SettingError, TypeError) as error:
        raise HTTPException(status_code=400, detail=error.en if isinstance(error, guild_settings.SettingError) else "Invalid request.") from error


@router.post("/{guild_id}/image-chunk", summary="Designbild übertragen")
async def upload_image_chunk(guild_id: int, data: dict, request: Request, bot: "universitybot" = Depends(get_bot)):
    actor = str(data.get("actor") or "")
    claim = getattr(request.state, "trusted_actor", None) or {}
    if actor != LARGE_IMAGE_ACTOR or claim.get("service") != "bff" or claim.get("actor") != actor:
        raise HTTPException(403, "Upload nicht erlaubt.")
    guild = _guild_or_404(bot, guild_id)
    db = await _db()
    if not feature_gates.has_premium_access(guild_id, actor, configure=True) or not await store.may_edit(db, guild, actor):
        raise HTTPException(403, "Upload nicht erlaubt.")
    upload_id, field = data.get("upload_id"), data.get("field")
    index, total, typ, encoded = data.get("index"), data.get("size"), data.get("type"), data.get("chunk")
    if (not isinstance(upload_id, str) or not re.fullmatch(r"[a-f0-9-]{36}", upload_id)
            or field not in ("avatar", "banner") or type(index) is not int or index < 0
            or type(total) is not int or not 0 < total <= LARGE_IMAGE_BYTES
            or typ not in store.ERLAUBTE_TYPEN or not isinstance(encoded, str)
            or len(encoded) > (CHUNK_BYTES * 4 // 3 + 4)):
        raise HTTPException(400, "Ungültiger Upload.")
    try:
        chunk = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "Bild unlesbar.")
    if not chunk or len(chunk) > CHUNK_BYTES:
        raise HTTPException(400, "Ungültiger Bildteil.")
    _expire_uploads()
    upload = _uploads.get(upload_id)
    if upload is None:
        if index == 0:
            for old_id in list(_uploads):
                old = _uploads[old_id]
                if old["actor"] == actor and old["guild"] == guild_id and old["field"] == field:
                    del _uploads[old_id]
        if index != 0 or len(_uploads) >= 2:
            raise HTTPException(409, "Upload abgelaufen oder belegt. Bitte erneut versuchen.")
        upload = {"actor": actor, "guild": guild_id, "field": field, "type": typ,
                  "total": total, "index": 0, "bytes": bytearray(), "expires": 0}
        _uploads[upload_id] = upload
    if (upload["actor"] != actor or upload["guild"] != guild_id or upload["field"] != field
            or upload["type"] != typ or upload["total"] != total or upload["index"] != index
            or len(upload["bytes"]) + len(chunk) > total):
        raise HTTPException(400, "Ungültige Upload-Reihenfolge.")
    upload["bytes"].extend(chunk)
    upload["index"] += 1
    upload["expires"] = time.monotonic() + 600
    asyncio.get_running_loop().call_later(601, _expire_one, upload_id, upload["expires"])
    return {"complete": len(upload["bytes"]) == total}


@router.post("/{guild_id}", summary="Design ändern")
async def save_design(
    guild_id: int, data: dict, request: Request, bot: "universitybot" = Depends(get_bot)
):
    """Serverprofil und seine Vorschauwerte aktualisieren.

    Geaendert wird sofort auf Discord -- eine Vorschau, die nach dem
    Speichern nicht der Wirklichkeit entspricht, waere schlimmer als
    keine.
    """
    import discord

    guild = _guild_or_404(bot, guild_id)
    db = await _db()
    actor = str(data.get("actor") or "")

    if not feature_gates.has_premium_access(guild_id, actor, configure=True):
        raise HTTPException(
            status_code=403,
            detail="Dafür wird Premium benötigt.",
        )

    if not await store.may_edit(db, guild, actor):
        # Bewusst dieselbe knappe Auskunft in beiden Faellen: dass es
        # eine Freischaltliste gibt, steht hier nicht.
        raise HTTPException(
            status_code=403,
            detail="Das Design darf hier nur der Server-Inhaber ändern.",
        )

    me = getattr(guild, "me", None)
    if me is None:
        raise HTTPException(status_code=400, detail="Der Bot ist nicht erreichbar.")

    aenderungen: dict = {}
    felder: dict = {}
    previous = await store.get(db, guild_id)
    current = _aktuelles_aussehen(guild)
    unicode_name = _unicode_name(current, previous)
    style_given, style = "name_style" in data, None
    if style_given:
        try:
            style = name_style.clean(data["name_style"])
        except name_style.StyleError as error:
            raise HTTPException(status_code=400, detail=error.de if guild_locale.language(guild_id) == "de" else error.en) from error

    # Die echte Schrift braucht normale Buchstaben. Ein Name aus den früheren
    # Unicode-Zeichen wird deshalb beim Setzen des Stils mit umgestellt.
    if "nickname" in data or style_given and unicode_name:
        roh = data.get("nickname", _editable_name(current, previous))
        text = str(roh or "").strip()
        if len(text) > store.MAX_NICK:
            raise HTTPException(
                status_code=400,
                detail=f"Der Name darf höchstens {store.MAX_NICK} Zeichen haben.",
            )
        # Leer heisst: zurueck auf den globalen Namen.
        aenderungen["nick"] = text or None
        felder["nickname"] = text or None
        felder["display_name_style"] = {**previous["display_name_style"], "font": "standard"}

    if "bio" in data:
        bio = data["bio"]
        if not isinstance(bio, str) or len(bio) > store.MAX_BIO:
            raise HTTPException(status_code=400, detail=f"Die Guild-Bio darf höchstens {store.MAX_BIO} Zeichen haben.")
        aenderungen["bio"] = bio
        felder["bio"] = bio

    if "logo_id" in data:
        logo_id = data["logo_id"]
        if not isinstance(logo_id, str) or logo_id not in store.LOGOS:
            raise HTTPException(status_code=400, detail="Dieses Logo ist nicht verfügbar.")
        if "avatar" in data:
            raise HTTPException(status_code=400, detail="Bitte wähle ein Sammlungslogo oder einen Upload.")
        try:
            aenderungen["avatar"] = await asyncio.to_thread(store.LOGOS[logo_id]["path"].read_bytes)
        except OSError as exc:
            raise HTTPException(status_code=503, detail="Das Logo ist momentan nicht verfügbar.") from exc
        felder["logo_id"] = logo_id

    for schluessel, ziel in (("avatar", "avatar"), ("banner", "banner")):
        if schluessel not in data:
            continue
        roh = data[schluessel]
        if schluessel == "avatar":
            felder["logo_id"] = None
        if roh in (None, "", "null"):
            aenderungen[ziel] = None
            felder[f"{schluessel}_url"] = None
        else:
            if isinstance(roh, dict) and set(roh) == {"upload_id"}:
                _expire_uploads()
                upload = _uploads.get(roh["upload_id"]) if isinstance(roh["upload_id"], str) else None
                claim = getattr(request.state, "trusted_actor", None) or {}
                if (actor != LARGE_IMAGE_ACTOR or claim.get("service") != "bff" or claim.get("actor") != actor
                        or not upload or upload["actor"] != actor
                        or upload["guild"] != guild_id or upload["field"] != schluessel
                        or len(upload["bytes"]) != upload["total"]):
                    raise HTTPException(400, "Bild-Upload fehlt oder ist abgelaufen.")
                aenderungen[ziel] = bytes(upload["bytes"])
            else:
                aenderungen[ziel] = _bild_daten(str(roh), schluessel)
            # Die Adresse steht erst nach dem Setzen fest -- Discord
            # vergibt sie. Deshalb wird sie unten nachgetragen.
            felder[f"{schluessel}_url"] = None

    if not aenderungen and not felder and not style_given:
        raise HTTPException(status_code=400, detail="Nichts zu ändern.")

    try:
        edited = await me.edit(**aenderungen, reason=f"Design geändert von {actor}") if aenderungen else None
    except discord.Forbidden as exc:
        raise HTTPException(
            status_code=400,
            detail=(
                "Discord hat abgelehnt. Meist fehlt dem Bot das Recht "
                f"„Nickname ändern“, oder der Server hat kein Level für "
                f"Banner. ({exc.text or exc})"
            ),
        ) from exc
    except discord.HTTPException as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Discord hat abgelehnt: {exc.text or exc}",
        ) from exc

    for field in ("avatar", "banner"):
        value = data.get(field)
        if isinstance(value, dict) and isinstance(value.get("upload_id"), str):
            _uploads.pop(value["upload_id"], None)

    # Jetzt stehen die Adressen fest.
    frisch = _aktuelles_aussehen(guild, edited)
    if "avatar" in aenderungen:
        felder["avatar_url"] = frisch.get("guild_avatar")
    if "banner" in aenderungen:
        felder["banner_url"] = frisch.get("banner")

    # Eigene Anfrage: lehnt Discord nur den Stil ab, bleibt alles andere gespeichert.
    warning = None
    if style_given:
        try:
            await name_style.apply(bot, guild_id, style, f"Design geändert von {actor}")
            felder["name_style"] = style
            felder["display_name_style"] = dict(store.DEFAULT_STYLE)
        except name_style.StyleError as error:
            warning = {"de": error.de, "en": error.en}
            if not aenderungen:
                raise HTTPException(status_code=400, detail=error.de if guild_locale.language(guild_id) == "de" else error.en) from error

    record = await store.save(db, guild_id, actor=actor, **felder)

    await feature_audit.log_action(
        "design_updated",
        actor=actor,
        detail=f"guild {guild_id}: {', '.join(sorted(felder))}",
    )
    return await _antwort(db, guild, record, actor, frisch, bot=bot, warning=warning)
