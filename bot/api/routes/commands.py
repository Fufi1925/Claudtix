# ╔══════════════════════════════════════════════════════════════════╗
# ║   Befehlsverzeichnis                                             ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
Alle Befehle des Bots, fuer die oeffentliche Seite ``/commands``.

Eine Route:

  GET /  jeder Befehl mit Kategorie, Beschreibung, Aliasen und der
         Angabe, ob es ihn als Slash-Befehl gibt

Warum aus dem laufenden Bot und nicht aus einer Liste
-----------------------------------------------------
Eine gepflegte Liste ist am Tag nach dem naechsten neuen Befehl
falsch. Hier wird ``bot.walk_commands()`` und der Slash-Baum
befragt -- was der Bot anbietet, steht auf der Seite, ohne dass
jemand daran denken muss.

Die »besten 100«
----------------
Sortiert nach echter Nutzung aus ``command_stats``. Solange dort
nichts steht -- frischer Deploy, leere Datenbank --, faellt die
Reihenfolge auf eine handverlesene Rangfolge der Kategorien zurueck.
Beides zusammen, damit die Seite nie leer oder zufaellig aussieht.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends

from api.dependencies import get_bot
from utils import command_stats

if TYPE_CHECKING:
    from core.universitybot import universitybot

logger = logging.getLogger(__name__)
router = APIRouter()

# Wie viele oben stehen.
TOP_COUNT = 100

# Cog-Name -> Anzeigename und Rang.
#
# Der Rang entscheidet die Reihenfolge, solange keine Nutzungszahlen
# vorliegen. Kleinere Zahl heisst weiter oben: Moderation und Tickets
# sind das, wofuer der Bot geholt wird; Spiele sind Beiwerk.
from utils.command_catalog import KATEGORIEN, VERSTECKT, prefix_commands, public_slash_commands
from utils.command_metadata import command_description


def _kategorie(cog_name: str) -> tuple[str, int]:
    return KATEGORIEN.get(cog_name, ("Sonstiges", 50))


def _slash_namen(bot) -> set[str]:
    """Jeder Name im Slash-Baum, Untergruppen eingeschlossen."""

    return set(public_slash_commands(bot))


@router.get("/", summary="Alle Befehle des Bots")
async def alle(bot: "universitybot" = Depends(get_bot), days: int = 30):
    slash = _slash_namen(bot)

    # Die Nutzungszahlen. Fehlen sie, ist das kein Fehler -- dann
    # zaehlt allein die handverlesene Rangfolge.
    nutzung: dict[str, int] = {}
    try:
        zahlen = await command_stats.summary(days=days)
        for eintrag in zahlen.get("commands", []):
            name = str(eintrag.get("command", "")).lstrip("/")
            nutzung[name] = max(nutzung.get(name, 0), int(eintrag.get("uses", 0)))
    except Exception as exc:
        logger.debug(f"[commands] Nutzung nicht lesbar: {exc}")

    befehle: list[dict] = []
    gesehen: set[str] = set()

    for befehl in prefix_commands(bot):
        if befehl.hidden:
            continue
        cog = befehl.cog_name or ""
        if cog in VERSTECKT:
            continue
        name = befehl.qualified_name
        if name in gesehen:
            continue
        gesehen.add(name)

        gruppe, rang = _kategorie(cog)
        beschreibung = (
            command_description(befehl).split("\n")[0]
        )

        befehle.append({
            "name": name,
            "category": gruppe,
            "rank": rang,
            "description": beschreibung[:200],
            "aliases": list(befehl.aliases or [])[:5],
            "slash": name in slash,
            # Wie viele Pflichtangaben der Befehl braucht -- das
            # Dashboard zeigt daraus die Benutzung.
            "signature": str(befehl.signature or "").strip()[:120],
            "uses": nutzung.get(name, 0),
        })

    # Slash-Befehle, die es nicht als Prefix gibt.
    def slash_details(items, parent=""):
        details = {}
        from discord import app_commands
        for item in items:
            name = f"{parent} {item.name}".strip()
            if isinstance(item, app_commands.Group): details.update(slash_details(item.commands, name))
            else: details[name] = item.description or ""
        return details
    descriptions = slash_details(bot.tree.get_commands())
    for name in sorted(slash):
        if name in gesehen:
            continue
        befehle.append({
            "name": name, "category": "Slash", "rank": 8,
            "description": descriptions.get(name, ""), "aliases": [], "slash": True,
            "signature": "", "uses": nutzung.get(name, 0),
        })

    # Sortierung: erst nach echter Nutzung, dann nach Rang, dann
    # alphabetisch. Ohne Zahlen greift Stufe zwei -- die Seite sieht
    # also auch auf einem frischen Deploy geordnet aus.
    befehle.sort(key=lambda c: (-c["uses"], c["rank"], c["name"]))

    kategorien: dict[str, int] = {}
    for eintrag in befehle:
        kategorien[eintrag["category"]] = kategorien.get(eintrag["category"], 0) + 1

    return {
        "commands": befehle,
        "total": len(befehle),
        "top_count": min(TOP_COUNT, len(befehle)),
        "categories": [
            {"name": name, "count": anzahl}
            for name, anzahl in sorted(kategorien.items(),
                                       key=lambda x: (-x[1], x[0]))
        ],
        # Ob die Reihenfolge auf echten Zahlen beruht. Die Seite sagt
        # das dazu, statt eine Rangliste zu behaupten, die keine ist.
        "ranked_by_usage": bool(nutzung),
        "prefix": ">",
    }
