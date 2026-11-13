# ╔══════════════════════════════════════════════════════════════════╗
# ║   Sicherungen -- ein Knopf, eine Kennung                         ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
Der Backup-Reiter im Nutzer-Dashboard.

Ein Knopf legt eine Sicherung an -- keine Rueckfragen, keine
Auswahlfelder. Was hineingehoert, steht fest: Aufbau des Servers und
Dashboard-Einstellungen.

Grenzen
-------
Gratis eine Sicherung, mit Premium zehn. Wer ohne Premium eine zweite
will, loescht die erste -- das sagt die Fehlermeldung auch.

Warum das Erstellen im Hintergrund laeuft
-----------------------------------------
Mit Nachrichten dauert es Minuten: 500 Stueck bei 50 Kanaelen sind
250 Anfragen an Discord, und die Schnittstelle bremst. Ein Browser,
der so lange auf eine Antwort wartet, laeuft in einen Zeitfehler.
Deshalb antwortet die Route sofort mit einer Kennung, und der Bot
arbeitet weiter.

Ohne Nachrichten ist es in Sekunden fertig -- dann wird trotzdem
derselbe Weg genommen, damit es nur einen gibt.
"""

from __future__ import annotations

import asyncio
import time
from typing import TYPE_CHECKING, Any, Optional

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot, run_on_bot_loop
from utils import backup_runner
from utils import feature_audit
from utils import guild_backup as store
from utils import feature_gates

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


# Laufende Arbeiten je Server.
#
# `asyncio` haelt auf Tasks nur schwache Referenzen -- ohne dieses
# Dict koennte die Speicherbereinigung einen laufenden Lauf
# einsammeln. Derselbe Grund wie beim Speedrun.
_LAEUFT: dict[int, dict[str, Any]] = {}
_ERGEBNISSE: dict[int, dict[str, Any]] = {}
_TASKS: dict[int, asyncio.Task] = {}


def _merke_ergebnis(guild_id: int, kennung: str, bericht: dict) -> None:
    _ERGEBNISSE.pop(guild_id, None)
    if len(_ERGEBNISSE) >= 256:
        _ERGEBNISSE.pop(next(iter(_ERGEBNISSE)))
    _ERGEBNISSE[guild_id] = {"kennung": kennung, "zeit": int(time.time()), "bericht": bericht}


def _hat_premium(
    guild_id: int, actor: str = "", *, configure: bool = False
) -> bool:
    return feature_gates.has_premium_access(
        guild_id, actor, configure=configure
    )


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(
            status_code=404, detail="Der Bot ist nicht auf diesem Server."
        )
    return guild


def _zustand(guild_id: int) -> dict[str, Any]:
    lauf = _LAEUFT.get(int(guild_id))
    if not lauf:
        return {"aktiv": False, "schritt": "", "art": "", "ergebnis": _ERGEBNISSE.get(int(guild_id))}
    return {
        "aktiv": True,
        "schritt": lauf.get("schritt", ""),
        "art": lauf.get("art", ""),
        "seit": lauf.get("seit", 0),
    }


@router.get("/{guild_id}", summary="Sicherungen dieses Servers")
async def uebersicht(guild_id: int, actor: str = "",
                     bot: "universitybot" = Depends(get_bot)):
    _guild_or_404(bot, guild_id)
    premium = _hat_premium(guild_id, actor)

    return {
        "guild_id": str(guild_id),
        "restore_capabilities": {"fill": True, "permission_refresh": True},
        "premium": premium,
        "backups": store.liste(guild_id),
        "grenze": store.grenze(premium),
        "auto": store.auto_zustand(guild_id),
        "limits": {
            "gratis": store.MAX_GRATIS,
            "premium": store.MAX_PREMIUM,
            "nachrichten": store.MAX_NACHRICHTEN,
            "min_auto_stunden": store.MIN_AUTO_STUNDEN,
        },
        "lauf": _zustand(guild_id),
    }


async def _arbeite(bot, guild, guild_id: int, *, actor: str,
                   mit_nachrichten: bool, quelle: str = "hand") -> None:
    """Die eigentliche Sicherung -- im Hintergrund."""

    def melde(text: str) -> None:
        eintrag = _LAEUFT.get(guild_id)
        if eintrag is not None:
            eintrag["schritt"] = text

    try:
        inhalt = await run_on_bot_loop(backup_runner.erstelle(
            bot, guild,
            mit_nachrichten=mit_nachrichten,
            max_nachrichten=store.MAX_NACHRICHTEN,
            fortschritt=melde,
        ))
        eintrag = store.speichere(
            guild_id, inhalt,
            erstellt_von=actor,
            quelle=quelle,
            mit_nachrichten=mit_nachrichten,
        )
        await feature_audit.log_action(
            "backup_created", actor=actor,
            detail=f"guild {guild_id}: {eintrag['kennung']}",
        )
    except Exception as exc:  # noqa: BLE001
        eintrag = _LAEUFT.get(guild_id)
        if eintrag is not None:
            eintrag["fehler"] = str(exc)
        await feature_audit.log_action(
            "backup_failed", actor=actor,
            detail=f"guild {guild_id}: {exc}",
        )
    finally:
        _LAEUFT.pop(guild_id, None)
        _TASKS.pop(guild_id, None)


@router.post("/{guild_id}/create", summary="Sicherung anlegen")
async def anlegen(guild_id: int, data: dict,
                  bot: "universitybot" = Depends(get_bot)):
    """Ein Knopf, keine Rueckfragen.

    Einzige Ausnahme: Nachrichten. Die kosten Minuten statt Sekunden,
    und das muss man wollen -- deshalb ein eigenes Ja/Nein davor, und
    nur mit Premium.
    """
    guild = _guild_or_404(bot, guild_id)
    actor = str(data.get("actor") or "")
    premium = _hat_premium(guild_id, actor, configure=True)

    if guild_id in _LAEUFT:
        raise HTTPException(
            status_code=409,
            detail="Für diesen Server läuft schon eine Sicherung.",
        )

    vorhanden = store.anzahl(guild_id)
    erlaubt = store.grenze(premium)
    if vorhanden >= erlaubt:
        if premium:
            detail = (
                f"Mehr als {erlaubt} Sicherungen gehen nicht. Lösche eine "
                "alte, dann geht es weiter."
            )
        else:
            detail = (
                "Ohne Premium ist eine Sicherung möglich. Lösche die "
                "vorhandene, oder hol dir Premium für bis zu "
                f"{store.MAX_PREMIUM}."
            )
        raise HTTPException(status_code=409, detail=detail)

    mit_nachrichten = bool(data.get("mit_nachrichten"))
    if mit_nachrichten and not premium:
        raise HTTPException(
            status_code=403,
            detail="Nachrichten sichern geht nur mit Premium.",
        )

    _LAEUFT[guild_id] = {
        "schritt": "Wird vorbereitet",
        "art": "erstellen",
        "seit": int(time.time()),
    }
    # Die Referenz festhalten: `asyncio` haelt auf Tasks nur schwache.
    _TASKS[guild_id] = asyncio.create_task(
        _arbeite(bot, guild, guild_id, actor=actor,
                 mit_nachrichten=mit_nachrichten)
    )

    return {"status": "gestartet", "lauf": _zustand(guild_id)}


# Ab hier: feste Pfade VOR den Mustern.
#
# Starlette nimmt die erste passende Route. Stuende
# `/{guild_id}/{kennung}` davor, faenge es `/status` und `/auto`
# mit ab -- „status" ist eine gueltige Zeichenkette und passt auf
# `{kennung}`. Heute rettet die Methode (DELETE gegen GET), aber
# das ist Zufall: die naechste GET-Route unter `/{kennung}` waere
# still unerreichbar.


@router.get("/{guild_id}/status", summary="Läuft gerade etwas?")
async def lauf_status(guild_id: int):
    """Der Fortschritt -- kein Protokoll, nur der aktuelle Schritt.

    Ausdrueckliche Vorgabe: keine Live-Logs. Ein Satz reicht, damit
    man sieht, dass etwas passiert.
    """
    return _zustand(guild_id)


@router.post("/{guild_id}/auto", summary="Automatische Sicherung einstellen")
async def auto(guild_id: int, data: dict,
               bot: "universitybot" = Depends(get_bot)):
    """Nur mit Premium.

    Die Pruefung steht hier und nicht nur im Browser: eine Sperre, die
    allein im Dashboard sitzt, ist keine.
    """
    _guild_or_404(bot, guild_id)
    actor = str(data.get("actor") or "")

    if not _hat_premium(guild_id, actor, configure=True):
        raise HTTPException(
            status_code=403,
            detail="Automatische Sicherungen gibt es mit Premium.",
        )

    felder: dict[str, Any] = {}
    for name in ("aktiv", "alte_loeschen", "mit_nachrichten"):
        if name in data:
            felder[name] = bool(data[name])
    if "stunden" in data:
        try:
            felder["stunden"] = int(data["stunden"])
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=400, detail="stunden muss eine Zahl sein."
            )

    zustand = store.auto_setze(guild_id, **felder)

    await feature_audit.log_action(
        "backup_auto_changed", actor=actor,
        detail=f"guild {guild_id}: {zustand}",
    )
    return {"status": "ok", "auto": zustand}


@router.get("/{guild_id}/{kennung}/vorschau", summary="Was steckt drin?")
async def vorschau(guild_id: int, kennung: str,
                   bot: "universitybot" = Depends(get_bot)):
    """Der Inhalt einer Sicherung -- zum Ansehen, bevor man sie einspielt.

    Wiederherstellen ist nicht rueckgaengig zu machen. Wer nur eine
    Kennung und ein Datum sieht, weiss nicht, ob er die richtige
    erwischt -- und merkt es erst, wenn der Server umgebaut ist.

    Gekuerzt auf das, was man ueberblicken kann: die Namen. Die
    vollstaendigen Rechte-Ueberschreibungen waeren mehrere hundert
    Zeilen und helfen beim Wiedererkennen nicht.
    """
    _guild_or_404(bot, guild_id)

    eintrag = store.hole(guild_id, kennung, mit_daten=True)
    if eintrag is None:
        raise HTTPException(status_code=404, detail="Diese Sicherung gibt es nicht.")

    daten = eintrag.pop("daten", {}) or {}

    # Private snapshots use category IDs, including duplicate category names.
    categories = daten.get("categories") or []
    def category_key(row):
        return "id:" + str(row["id"]) if row.get("id") else "name:" + str(row.get("name") or "")
    nach_kategorie: dict[str, list[dict]] = {}
    category_names: dict[str, str] = {}
    ohne = []
    for kanal in daten.get("channels") or []:
        entry = {"id": kanal.get("id"), "name": str(kanal.get("name") or ""),
                 "kind": str(kanal.get("kind") or "text")}
        key = ("id:" + str(kanal["category_id"])) if kanal.get("category_id") else ("name:" + str(kanal["category"])) if kanal.get("category") else None
        if key:
            nach_kategorie.setdefault(key, []).append(entry)
            category_names[key] = str(kanal.get("category") or "Kategorie")
        else:
            ohne.append(entry)
    kategorien = [{"id": category_key(row), "name": str(row.get("name") or ""),
                   "channels": nach_kategorie.get(category_key(row), [])}
                  for row in categories]
    bekannt = {row["id"] for row in kategorien}
    for key, kanaele in nach_kategorie.items():
        if key not in bekannt:
            kategorien.append({"id": key, "name": category_names[key], "channels": kanaele})

    rollen = [
        {
            "name": str(r.get("name") or ""),
            "colour": r.get("colour") or r.get("color"),
            # Wie viele Rechte -- die Liste selbst waere zu lang.
            "rechte": len(r.get("permissions") or []),
        }
        for r in (daten.get("roles") or [])
    ]

    # Welche Einstellungen sind dabei? Nur die Bereiche, mit den
    # Namen, die auch im Dashboard stehen.
    from utils import template_scan

    einstellungen = []
    for schluessel, inhalt in (daten.get("features") or {}).items():
        eintrag_ft = template_scan.FEATURE_TABLES.get(schluessel)
        label = eintrag_ft[0] if eintrag_ft else schluessel
        zeilen = sum(len(rows) for rows in (inhalt.get("tables") or {}).values() if isinstance(rows, list)) + len(inhalt.get("config") or {})
        if zeilen:
            einstellungen.append({"key": schluessel, "label": label,
                                  "zeilen": zeilen})
    einstellungen.sort(key=lambda e: e["label"].lower())

    kanal_namen = {str(k["id"]): k["name"] for k in daten.get("channels", []) if k.get("id")}
    nachrichten = [
        {"kanal": kanal_namen.get(name, name), "anzahl": len(eintraege or [])}
        for name, eintraege in (daten.get("messages") or {}).items()
    ]
    nachrichten.sort(key=lambda e: e["anzahl"], reverse=True)

    return {
        **eintrag,
        "guild_name": str((daten.get("guild") or {}).get("name") or ""),
        "kategorien": kategorien,
        "ohne_kategorie": ohne,
        "rollen": rollen,
        "einstellungen": einstellungen,
        "nachrichten_kanaele": nachrichten,
    }


@router.delete("/{guild_id}/{kennung}", summary="Sicherung löschen")
async def entfernen(guild_id: int, kennung: str, actor: str = "",
                    bot: "universitybot" = Depends(get_bot)):
    _guild_or_404(bot, guild_id)

    if not store.loesche(guild_id, kennung):
        raise HTTPException(status_code=404, detail="Diese Sicherung gibt es nicht.")

    await feature_audit.log_action(
        "backup_deleted", actor=actor or "dashboard",
        detail=f"guild {guild_id}: {kennung}",
    )
    return {"status": "ok", "backups": store.liste(guild_id)}


async def _stelle_her(bot, guild, guild_id: int, inhalt: dict, *,
                      actor: str, alles_loeschen: bool,
                      mit_einstellungen: bool, mit_nachrichten: bool,
                      kennung: str, modus: str | None = None,
                      rechte_auffrischen: bool = False) -> None:
    def melde(text: str) -> None:
        eintrag = _LAEUFT.get(guild_id)
        if eintrag is not None:
            eintrag["schritt"] = text

    try:
        if modus == "auffuellen":
            inhalt = {**inhalt, "_restore_ids": await asyncio.to_thread(store.restore_ids, guild_id, kennung)}
        async def save_identity(source, target):
            await asyncio.to_thread(store.merke_restore_id, guild_id, kennung, source, target)
        bericht = await run_on_bot_loop(backup_runner.stelle_wieder_her(
            bot, guild, inhalt,
            alles_loeschen=alles_loeschen,
            modus=modus, rechte_auffrischen=rechte_auffrischen,
            save_identity=save_identity if modus == "auffuellen" else None,
            mit_einstellungen=mit_einstellungen,
            mit_nachrichten=mit_nachrichten,
            fortschritt=melde,
        ))
        _merke_ergebnis(guild_id, kennung, bericht)

        await feature_audit.log_action(
            "backup_restored", actor=actor,
            detail=(f"guild {guild_id}: {kennung}, "
                    f"{bericht['erstellt']['kanaele']} Kanäle, "
                    f"{bericht['erstellt']['rollen']} Rollen"),
        )
    except Exception as exc:  # noqa: BLE001
        _merke_ergebnis(guild_id, kennung, {"fehler": [str(exc)], "fehler_gesamt": 1})
        await feature_audit.log_action(
            "backup_restore_failed", actor=actor,
            detail=f"guild {guild_id}: {exc}",
        )
    finally:
        _LAEUFT.pop(guild_id, None)
        _TASKS.pop(guild_id, None)


@router.post("/{guild_id}/{kennung}/restore", summary="Sicherung einspielen")
async def wiederherstellen(guild_id: int, kennung: str, data: dict,
                           bot: "universitybot" = Depends(get_bot)):
    """Zurueckspielen -- mit den beiden Ja/Nein-Fragen aus der Oberflaeche.

    `alles_loeschen`: erst Kanaele und Rollen entfernen, dann neu
    aufbauen. Ohne das wird nur ergaenzt, was fehlt.

    `mit_einstellungen`: die Dashboard-Konfiguration mit
    zurueckspielen.
    """
    guild = _guild_or_404(bot, guild_id)
    actor = str(data.get("actor") or "")

    if guild_id in _LAEUFT:
        raise HTTPException(
            status_code=409,
            detail="Für diesen Server läuft schon eine Sicherung.",
        )

    eintrag = store.hole(guild_id, kennung, mit_daten=True)
    if eintrag is None:
        raise HTTPException(status_code=404, detail="Diese Sicherung gibt es nicht.")

    modus = data.get("modus")
    if modus not in (None, "auffuellen", "ersetzen"):
        raise HTTPException(status_code=400, detail="Unbekannte Wiederherstellungsart.")
    rechte_auffrischen = data.get("rechte_auffrischen", False)
    if not isinstance(rechte_auffrischen, bool):
        raise HTTPException(status_code=400, detail="Berechtigungen auffrischen muss Ja oder Nein sein.")
    if modus == "auffuellen" and data.get("alles_loeschen"):
        raise HTTPException(status_code=400, detail="Auffüllen darf keine Inhalte löschen.")
    if modus == "ersetzen" and data.get("alles_loeschen") is not True:
        raise HTTPException(status_code=400, detail="Das Löschen muss ausdrücklich bestätigt werden.")
    if rechte_auffrischen and modus != "auffuellen":
        raise HTTPException(status_code=400, detail="Rechte auffrischen ist nur beim Auffüllen auswählbar.")
    mit_nachrichten = bool(data.get("mit_nachrichten"))
    if mit_nachrichten and not _hat_premium(guild_id, actor, configure=True):
        raise HTTPException(
            status_code=403,
            detail="Nachrichten zurückschreiben geht nur mit Premium.",
        )
    if mit_nachrichten and not eintrag["daten"].get("messages"):
        raise HTTPException(
            status_code=400,
            detail="In dieser Sicherung sind keine Nachrichten.",
        )

    _LAEUFT[guild_id] = {
        "schritt": "Wird vorbereitet",
        "art": "wiederherstellen",
        "seit": int(time.time()),
    }
    _ERGEBNISSE.pop(guild_id, None)
    _TASKS[guild_id] = asyncio.create_task(
        _stelle_her(
            bot, guild, guild_id, eintrag["daten"],
            actor=actor,
            alles_loeschen=bool(data.get("alles_loeschen")),
            mit_einstellungen=bool(data.get("mit_einstellungen", True)),
            mit_nachrichten=mit_nachrichten,
            kennung=kennung, modus=modus, rechte_auffrischen=rechte_auffrischen,
        )
    )

    return {"status": "gestartet", "lauf": _zustand(guild_id)}


