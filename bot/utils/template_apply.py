"""
Eine Vorlage auf einen Server anwenden.

Das ist der gefaehrlichste Teil des Systems. Mit der Option "alles
loeschen" verschwinden Kanaele samt Inhalt -- unwiderruflich, Discord
kennt keinen Papierkorb. Entsprechend vorsichtig ist der Ablauf:

  1. **Erst pruefen, dann anfassen.** Fehlen dem Bot Rechte oder steht
     seine Rolle zu weit unten, wird gar nicht erst angefangen. Ein
     halb aufgesetzter Server ist schlimmer als keiner.
  2. **Nichts loeschen, was der Bot braucht.** Seine eigene Rolle, der
     Kanal, in dem er gerade spricht, und die Regelkanaele eines
     Community-Servers bleiben stehen -- Discord verbietet Letzteres
     ohnehin und wirft mitten im Lauf einen Fehler.
  3. **Weitermachen, wenn ein Schritt scheitert.** Ein Kanal, der
     nicht angelegt werden konnte, darf nicht die restlichen fuenfzig
     verhindern. Am Ende steht ein Bericht, was ging und was nicht.

Warum die Rollen zuerst kommen
------------------------------
Kanalrechte verweisen auf Rollen. Legt man die Kanaele zuerst an,
zeigen ihre Rechte ins Leere und muessten hinterher nachgetragen
werden -- zwei Durchlaeufe statt einem, und bei jedem Fehler ein
halber Zustand.
"""

from __future__ import annotations

import asyncio
import inspect
import json
import re
from typing import Any, Callable

# Discords Grenzen. Sie werden vorher geprueft, damit die Meldung
# "500 Kanaele sind das Maximum" kommt statt eines HTTP-Fehlers nach
# dem 500. Kanal.
MAX_CHANNELS = 500
MAX_ROLES = 250

# Wie lange zwischen zwei Discord-Aufrufen gewartet wird.
#
# Discord bremst bei zu vielen Aenderungen und antwortet dann mit 429.
# discord.py wartet zwar selbst, aber ein kurzer eigener Abstand haelt
# den ganzen Lauf fluessiger, statt in immer laengere Zwangspausen zu
# geraten.
STEP_PAUSE = 0.35

_PLACEHOLDER = re.compile(r"\{(channel|role):([^}]{1,205})\}")


class Cancelled(Exception):
    """Der Lauf wurde von Hand abgebrochen.

    Eigene Ausnahme statt eines Rueckgabewerts: der Abbruch muss aus
    jeder Schleifentiefe sofort heraus, und ein Rueckgabewert muesste
    dafuer durch fuenf Ebenen weitergereicht und ueberall geprueft
    werden -- eine vergessene Stelle liefe stillschweigend weiter.
    """


async def _emit(log, text: str, level: str = "info") -> None:
    """Eine Zeile ins Protokoll schreiben.

    Nimmt sowohl gewoehnliche als auch asynchrone Funktionen an. Der
    Live-Log der Route ist asynchron, die Tests reichen eine einfache
    Liste herein -- ohne diese Weiche muesste es zwei Aufrufwege
    geben, und einer davon waere irgendwann falsch.
    """

    if log is None:
        return
    result = log(text, level)
    if inspect.isawaitable(result):
        await result


async def _breathe(stop) -> None:
    """Kurz Luft holen -- und dabei auf den Abbruch hoeren.

    `stop` ist eine Funktion, die True liefert, wenn abgebrochen
    werden soll. Sie wird VOR jeder Discord-Aktion gefragt, nicht nur
    einmal am Anfang: ein Lauf ueber hundert Kanaele dauert Minuten,
    und ein Abbruch, der erst am Ende wirkt, ist keiner.
    """

    if stop is not None and stop():
        raise Cancelled()
    await asyncio.sleep(STEP_PAUSE)


class Report:
    """Was beim Anwenden passiert ist.

    Sammelt statt zu werfen: ein einzelner Fehlschlag soll den Lauf
    nicht beenden, aber am Ende muss nachvollziehbar sein, was fehlt.
    """

    def __init__(self, progress=None) -> None:
        self.created: list[str] = []
        self.deleted: list[str] = []
        self.skipped: list[str] = []
        self.errors: list[str] = []
        # Wie viele Einzelschritte geplant sind und wie viele durch
        # sind. Fuer den Fortschrittsbalken -- ohne Zahlen bliebe nur
        # ein sich drehender Kreis, der nichts ueber die Dauer sagt.
        self.total = 0
        self.done = 0
        self.cancelled = False
        self.progress = progress

    def step(self) -> None:
        self.done = min(self.done + 1, self.total) if self.total else self.done + 1
        if self.progress:
            self.progress(self.done, self.total)

    def as_dict(self) -> dict:
        return {
            "created": self.created,
            "deleted": self.deleted,
            "skipped": self.skipped,
            "errors": self.errors,
            "total": self.total,
            "done": self.done,
            "cancelled": self.cancelled,
            "ok": not self.errors and not self.cancelled,
        }


def _perms_from_names(names: list[str]):
    """Rechte-Namen zurueck in ein Discord-Objekt.

    Unbekannte Namen werden uebersprungen. Discord benennt Rechte
    gelegentlich um; eine aeltere Vorlage soll deshalb nicht komplett
    scheitern.
    """

    import discord

    permissions = discord.Permissions.none()
    valid = {name for name, _ in discord.Permissions.none()}
    for name in names or []:
        if name in valid:
            setattr(permissions, name, True)
    return permissions


def _overwrite_from(entry: dict):
    import discord

    overwrite = discord.PermissionOverwrite()
    valid = {name for name, _ in discord.Permissions.none()}
    for name in entry.get("allow") or []:
        if name in valid:
            setattr(overwrite, name, True)
    for name in entry.get("deny") or []:
        if name in valid:
            setattr(overwrite, name, False)
    return overwrite


async def precheck(guild, payload: dict, *, wipe: bool, options=None) -> list[str]:
    """Was dem Bot fehlt, um das durchzuziehen.

    Leere Liste heisst: los geht's. Alles andere wird dem Nutzer
    gezeigt, **bevor** irgendetwas angefasst wird.
    """

    problems: list[str] = []
    me = getattr(guild, "me", None)

    if me is None:
        return ["Der Bot ist nicht auf diesem Server."]

    perms = me.guild_permissions
    options = options or {"roles": True, "channels": True}
    admin = bool(getattr(perms, "administrator", False))
    if (options.get("channels", True) or wipe) and not (admin or perms.manage_channels):
        problems.append("Dem Bot fehlt das Recht »Kanäle verwalten«.")
    if (options.get("roles", True) or wipe) and not (admin or perms.manage_roles):
        problems.append("Dem Bot fehlt das Recht »Rollen verwalten«.")

    # Der Bot kann nur Rollen anlegen, die unter seiner eigenen
    # stehen. Ist seine Rolle ganz unten, geht gar nichts -- und das
    # merkt man sonst erst beim ersten Fehlschlag.
    top = getattr(me, "top_role", None)
    if (options.get("roles", True) or wipe) and top is not None and int(getattr(top, "position", 0)) <= 1:
        problems.append(
            "Die Rolle des Bots steht ganz unten. Sie muss über den Rollen "
            "stehen, die er anlegen soll — bitte in den Servereinstellungen "
            "nach oben ziehen."
        )

    roles = (payload.get("roles") or []) if options.get("roles", True) else []
    channels = (payload.get("channels") or []) if options.get("channels", True) else []
    categories = (payload.get("categories") or []) if options.get("channels", True) else []

    have_roles = len(getattr(guild, "roles", []))
    have_channels = len(getattr(guild, "channels", []))

    if not wipe:
        existing_roles = {r.name for r in getattr(guild, "roles", [])}
        existing_categories = {c.name for c in getattr(guild, "categories", [])}
        existing_channels = {(c.name, getattr(getattr(c, "category", None), "name", None))
                             for c in getattr(guild, "channels", [])}
        new_roles = sum(r.get("name") not in existing_roles for r in roles)
        new_categories = sum(c.get("name") not in existing_categories for c in categories)
        new_channels = sum((c.get("name"), c.get("category") or None) not in existing_channels for c in channels)
        if have_roles + new_roles > MAX_ROLES:
            problems.append(
                f"Der Server hätte danach mehr als {MAX_ROLES} Rollen — "
                "Discords Grenze. Bitte zuerst aufräumen oder »alles "
                "löschen« wählen."
            )
        if have_channels + new_channels + new_categories > MAX_CHANNELS:
            problems.append(
                f"Der Server hätte danach mehr als {MAX_CHANNELS} Kanäle — "
                "Discords Grenze."
            )

    return problems


def _protected_channels(guild) -> set[int]:
    """Kanaele, die nicht geloescht werden duerfen.

    Bei einem Community-Server verlangt Discord einen Regel- und einen
    Ankuendigungskanal. Der Versuch, sie zu loeschen, endet mit einem
    Fehler mitten im Lauf -- besser, sie gar nicht erst anzufassen.
    """

    keep: set[int] = set()
    for attribute in ("rules_channel", "public_updates_channel", "system_channel"):
        channel = getattr(guild, attribute, None)
        if channel is not None:
            keep.add(int(channel.id))
    return keep


async def wipe_server(guild, report: Report, log: Callable | None = None,
                      stop: Callable | None = None) -> set[int]:
    """Kanaele und Rollen entfernen. Gibt die geloeschten IDs zurueck.

    Was stehen bleibt:
      * die Rolle des Bots und alles darueber (kann er nicht loeschen)
      * von Discord verwaltete Rollen (Bot-Rollen, Booster)
      * @everyone
      * die Pflichtkanaele eines Community-Servers

    Warum die IDs zurueckkommen
    ---------------------------
    Das war ein echter Fehler, und zwar der schlimmste im ganzen
    System: `channel.delete()` schickt nur die Anfrage an Discord.
    Aus `guild.channels` verschwindet der Kanal erst, wenn das
    Gateway `CHANNEL_DELETE` zurueckmeldet -- ein eigener Frame, der
    Millisekunden bis Sekunden spaeter eintrifft, bei einem grossen
    Server auch deutlich spaeter.

    Der naechste Schritt, `apply_channels`, liest aber sofort:

        existing = {c.name for c in guild.channels}

    und ueberspringt jeden Namen, der dort steht. Bei »alles
    loeschen« standen dort noch **alle gerade geloeschten Namen** --
    also wurde geloescht und danach nichts wieder angelegt. Der
    Nutzer sass vor einem leeren Server.

    Reproduziert in `repro/bug_templates_wipe.py`. Die Loesung ist
    diese Rueckgabe: die Folgeschritte wissen damit, was trotz Cache
    nicht mehr existiert, statt sich auf den Cache zu verlassen.
    """

    me = getattr(guild, "me", None)
    my_top = int(getattr(getattr(me, "top_role", None), "position", 0))
    protected = _protected_channels(guild)
    gone: set[int] = set()

    for channel in list(getattr(guild, "channels", [])):
        if int(channel.id) in protected:
            report.skipped.append(f"Kanal {channel.name} (von Discord benötigt)")
            await _emit(
                log, f"Kanal {channel.name} bleibt (von Discord benötigt)", "warn"
            )
            continue
        try:
            await channel.delete(reason="Vorlage: Server wird neu aufgesetzt")
            gone.add(int(channel.id))
            report.deleted.append(f"Kanal {channel.name}")
            await _emit(log, f"Kanal gelöscht: #{channel.name}", "delete")
        except Exception as error:
            report.errors.append(f"Kanal {channel.name}: {error}")
            await _emit(log, f"Kanal {channel.name}: {error}", "error")
        report.step()
        await _breathe(stop)

    for role in list(getattr(guild, "roles", [])):
        if getattr(role, "is_default", lambda: False)():
            continue
        if getattr(role, "managed", False):
            continue
        if int(getattr(role, "position", 0)) >= my_top:
            report.skipped.append(f"Rolle {role.name} (steht über dem Bot)")
            await _emit(
                log, f"Rolle {role.name} bleibt (steht über dem Bot)", "warn"
            )
            report.step()
            await _breathe(stop)
            continue
        try:
            await role.delete(reason="Vorlage: Server wird neu aufgesetzt")
            gone.add(int(role.id))
            report.deleted.append(f"Rolle {role.name}")
            await _emit(log, f"Rolle gelöscht: @{role.name}", "delete")
        except Exception as error:
            report.errors.append(f"Rolle {role.name}: {error}")
            await _emit(log, f"Rolle {role.name}: {error}", "error")
        report.step()
        await _breathe(stop)

    return gone


async def apply_roles(guild, payload: dict, report: Report,
                      log: Callable | None = None,
                      gone: set[int] | None = None,
                      stop: Callable | None = None) -> dict[str, Any]:
    """Rollen anlegen. Gibt Name -> Rolle zurueck.

    Die Zuordnung braucht der naechste Schritt: Kanalrechte verweisen
    ueber den Namen auf eine Rolle.

    `gone` sind die IDs, die `wipe_server` gerade geloescht hat. Sie
    stehen unter Umstaenden noch im Cache -- siehe die Erklaerung
    dort. Ohne diese Liste galt jede geloeschte Rolle als »gibt es
    schon« und wurde nicht neu angelegt.
    """

    import discord

    made: dict[str, Any] = {}
    dead = gone or set()

    # Bestehende gleichnamige Rollen wiederverwenden, statt ein
    # zweites "Moderator" anzulegen. Zwei Rollen mit demselben Namen
    # sind in Discord erlaubt und danach kaum auseinanderzuhalten.
    for role in getattr(guild, "roles", []):
        if int(getattr(role, "id", 0)) in dead:
            continue
        made.setdefault(role.name, role)

    for entry in payload.get("roles") or []:
        name = str(entry.get("name") or "").strip()
        if not name or name in made:
            report.step()
            await _breathe(stop)
            continue

        colour = None
        raw = entry.get("colour")
        if isinstance(raw, str) and raw.startswith("#"):
            try:
                colour = discord.Colour(int(raw[1:], 16))
            except ValueError:
                colour = None

        try:
            role = await guild.create_role(
                name=name[:100],
                colour=colour or discord.Colour.default(),
                hoist=bool(entry.get("hoist")),
                mentionable=bool(entry.get("mentionable")),
                permissions=_perms_from_names(entry.get("permissions") or []),
                reason="Vorlage angewendet",
            )
            made[name] = role
            report.created.append(f"Rolle {name}")
            await _emit(log, f"Rolle angelegt: @{name}", "create")
        except Exception as error:
            report.errors.append(f"Rolle {name}: {error}")
            await _emit(log, f"Rolle {name}: {error}", "error")
        report.step()
        await _breathe(stop)

    return made


def _build_overwrites(entries: list[dict], roles: dict[str, Any], guild):
    """Die Rechte-Tabelle eines Kanals zusammenbauen."""

    out = {}
    for entry in entries or []:
        label = str(entry.get("role") or "")
        target = (
            guild.default_role if label == "@everyone" else roles.get(label)
        )
        if target is None:
            continue
        out[target] = _overwrite_from(entry)
    return out


async def apply_channels(guild, payload: dict, roles: dict[str, Any],
                         report: Report, log: Callable | None = None,
                         gone: set[int] | None = None,
                         stop: Callable | None = None) -> dict:
    """Kategorien und Kanaele anlegen.

    `gone` sind die IDs aus `wipe_server` -- siehe die Erklaerung
    dort. Ohne sie hielt dieser Schritt jeden gerade geloeschten
    Kanal fuer bestehend und legte ihn nicht wieder an.
    """

    dead = gone or set()

    made_categories: dict[str, Any] = {}
    made_channels = {c.name: c for c in getattr(guild, "channels", []) if int(c.id) not in dead}
    for channel in getattr(guild, "channels", []):
        if int(channel.id) not in dead:
            parent = getattr(getattr(channel, "category", None), "name", "")
            made_channels[f"{parent}/{channel.name}"] = channel
    for category in getattr(guild, "categories", []):
        if int(getattr(category, "id", 0)) in dead:
            continue
        made_categories.setdefault(category.name, category)

    for entry in sorted(
        payload.get("categories") or [], key=lambda c: c.get("position", 0)
    ):
        name = str(entry.get("name") or "").strip()
        if not name or name in made_categories:
            report.step()
            await _breathe(stop)
            continue
        try:
            created = await guild.create_category(
                name=name[:100],
                overwrites=_build_overwrites(entry.get("overwrites"), roles, guild),
                reason="Vorlage angewendet",
            )
            made_categories[name] = created
            made_channels.setdefault(name, created)
            made_channels[f"/{name}"] = created
            report.created.append(f"Kategorie {name}")
            await _emit(log, f"Kategorie angelegt: {name}", "create")
        except Exception as error:
            report.errors.append(f"Kategorie {name}: {error}")
            await _emit(log, f"Kategorie {name}: {error}", "error")
        report.step()
        await _breathe(stop)

    # Ein Kanal ist durch Name **und Kategorie** bestimmt, nicht durch
    # den Namen allein.
    #
    # Auch das war ein echter Fehler: Discord erlaubt zwei Kanaele mit
    # demselben Namen, solange sie in verschiedenen Kategorien liegen
    # -- »chat« unter »Team« und »chat« unter »Community« ist ein
    # voellig gewoehnlicher Aufbau. Verglichen wurde aber nur der
    # Name, also entstand nur der erste, und der zweite fiel
    # kommentarlos unter den Tisch.
    #
    # Reproduziert in `repro/bug_templates_dupnames.py`.
    existing = {
        (
            c.name,
            getattr(getattr(c, "category", None), "name", None),
        )
        for c in getattr(guild, "channels", [])
        if int(getattr(c, "id", 0)) not in dead
    }

    for entry in sorted(
        payload.get("channels") or [], key=lambda c: c.get("position", 0)
    ):
        name = str(entry.get("name") or "").strip()
        where = entry.get("category") or None
        if not name or (name, where) in existing:
            if name:
                report.skipped.append(
                    f"Kanal {name}"
                    + (f" in {where}" if where else "")
                    + " (gibt es schon)"
                )
            report.step()
            await _breathe(stop)
            continue

        kind = entry.get("kind") or "text"
        category = made_categories.get(entry.get("category") or "")
        overwrites = _build_overwrites(entry.get("overwrites"), roles, guild)

        try:
            if kind == "voice":
                channel = await guild.create_voice_channel(
                    name=name[:100],
                    category=category,
                    overwrites=overwrites,
                    user_limit=int(entry.get("user_limit") or 0),
                    reason="Vorlage angewendet",
                )
            elif kind == "forum" and hasattr(guild, "create_forum"):
                channel = await guild.create_forum(
                    name=name[:100],
                    category=category,
                    overwrites=overwrites,
                    topic=str(entry.get("topic") or "")[:1024] or None,
                    reason="Vorlage angewendet",
                )
            elif kind == "stage" and hasattr(guild, "create_stage_channel"):
                channel = await guild.create_stage_channel(
                    name=name[:100],
                    category=category,
                    overwrites=overwrites,
                    reason="Vorlage angewendet",
                )
            else:
                channel = await guild.create_text_channel(
                    name=name[:100],
                    category=category,
                    overwrites=overwrites,
                    topic=str(entry.get("topic") or "")[:1024] or None,
                    nsfw=bool(entry.get("nsfw")),
                    slowmode_delay=int(entry.get("slowmode") or 0),
                    reason="Vorlage angewendet",
                )

            existing.add((name, where))
            report.created.append(f"Kanal {name}")
            await _emit(
                log,
                f"Kanal angelegt: {'🔊 ' if kind == 'voice' else '#'}{name}"
                + (f" in {where}" if where else ""),
                "create",
            )
            made_channels.setdefault(name, channel)
            made_channels[f"{where or ''}/{name}"] = channel
        except Exception as error:
            report.errors.append(f"Kanal {name}: {error}")
            await _emit(log, f"Kanal {name}: {error}", "error")
        report.step()
        await _breathe(stop)

    return {**made_categories, **made_channels}


def resolve_placeholders(value, guild, references=None):
    """`{channel:name}` und `{role:name}` in echte IDs.

    Findet sich nichts, bleibt None stehen -- besser als eine ID von
    einem fremden Server, die hier auf irgendetwas zeigt.
    """

    references = references or {}
    def resolve(v):
        return resolve_placeholders(v, guild, references)
    if isinstance(value, dict):
        return {str(resolve(k)): resolve(v) for k, v in value.items() if resolve(k) is not None}
    if isinstance(value, list):
        return [resolve(v) for v in value if resolve(v) is not None]
    if not isinstance(value, str):
        return value
    if value.strip() == "{guild}":
        return int(guild.id)
    if value.strip() == "{id}":
        return None
    if value.lstrip().startswith(("{", "[")):
        try:
            decoded = json.loads(value)
            if isinstance(decoded, (dict, list)):
                return json.dumps(resolve(decoded), ensure_ascii=False)
        except (ValueError, TypeError):
            pass
    def managed_emoji(match):
        from utils.application_emojis import load_collection
        return load_collection().get(match[1], "")
    value = re.sub(r"\{emoji:([a-zA-Z0-9_]+)\}", managed_emoji, value)

    def find(kind, name):
        if kind == "role" and name == "@everyone":
            return guild.default_role
        def matches(item):
            parent = getattr(getattr(item, "category", None), "name", "")
            return item.name == name or kind == "channel" and f"{parent}/{item.name}" == name
        return references.get(kind, {}).get(name) or next((v for v in getattr(guild, "channels" if kind == "channel" else "roles", []) if matches(v)), None)

    match = _PLACEHOLDER.fullmatch(value.strip())
    if match:
        kind, name = match.group(1), match.group(2)
        if kind == "channel":
            found = find(kind, name)
        else:
            if name == "@everyone":
                found = guild.default_role
            else:
                found = find(kind, name)
        return int(found.id) if found is not None else None

    # Platzhalter mitten im Text -- etwa in einer Willkommensnachricht.
    def _inline(m: re.Match) -> str:
        kind, name = m.group(1), m.group(2)
        if kind == "channel":
            found = find(kind, name)
            return f"<#{found.id}>" if found else f"#{name}"
        if name == "@everyone":
            return "@everyone"
        found = find(kind, name)
        return f"<@&{found.id}>" if found else f"@{name}"

    return _PLACEHOLDER.sub(_inline, value)


async def apply_features(guild, payload: dict, wanted: dict[str, bool],
                         report: Report, log: Callable | None = None,
                         stop: Callable | None = None, *, bot=None, references=None) -> None:
    """Die Dashboard-Einstellungen uebernehmen.

    Nur die ausgewaehlten. `wanted` kommt aus dem Reiter "Dashboard
    erweitert", wo jede Funktion einzeln an- und abgeschaltet werden
    kann.
    """

    import aiosqlite

    from utils import template_scan, template_features, feature_gates
    premium = feature_gates.has_premium_access(guild.id, None, configure=True)
    identities = {}

    for key, block in (payload.get("features") or {}).items():
        if not wanted.get(key, False):
            continue

        spec = template_scan.FEATURE_TABLES.get(key)
        if spec is None:
            continue
        label, path, allowed_tables = spec

        try:
            await _breathe(stop)
            if key == "logging":
                await template_features.import_logging(guild, block, bot, lambda value: resolve_placeholders(value, guild, references), references)
                report.created.append(f"Einstellungen: {label}")
                report.step()
                continue
            await template_features.ensure_storage(key, guild.id)
            total_written = 0
            async with aiosqlite.connect(path) as db:
                db.row_factory = aiosqlite.Row
                # Serialize quota checks and writes with other dashboard saves.
                await db.execute("BEGIN IMMEDIATE")
                tables = block.get("tables") or {}
                for unknown in tables.keys() - set(allowed_tables):
                    report.skipped.append(
                        f"Einstellungen {label}: Tabelle {unknown} gehört nicht dazu"
                    )
                # Parents must exist before local category foreign keys are mapped.
                for table in allowed_tables:
                    rows = tables.get(table) or []
                    # Nur Tabellen, die zu DIESER Funktion gehoeren.
                    #
                    # Der Inhalt einer Vorlage kommt aus einer
                    # Datenbank, die jeder befuellen kann, der eine
                    # hochlaedt. Ohne diese Pruefung liesse sich eine
                    # Vorlage von Hand basteln, die unter dem
                    # harmlosen Schluessel "welcome" in die
                    # Rollentabelle schreibt -- der Tabellenname geht
                    # ungeprueft in das INSERT.
                    #
                    # Zwei Riegel: die erlaubte Liste je Funktion und
                    # die Sperrliste. Der Scan filtert schon, aber der
                    # Scan lief auf einem FREMDEN Server.
                    if table not in allowed_tables:
                        report.skipped.append(
                            f"Einstellungen {label}: Tabelle {table} "
                            "gehört nicht dazu"
                        )
                        continue
                    if table in template_scan.NEVER_EXPORT:
                        report.skipped.append(
                            f"Einstellungen {label}: {table} enthält "
                            "Nutzerdaten und wird nicht übernommen"
                        )
                        continue
                    # Welche Spalten es in der ZIELtabelle wirklich
                    # gibt.
                    #
                    # Auch das war ein echter Fehler: das INSERT wurde
                    # aus den Spalten der Quelle gebaut. Kennt das Ziel
                    # eine davon nicht -- weil die Vorlage aus einer
                    # neueren Version stammt oder die Tabelle inzwischen
                    # anders aussieht --, warf SQLite »has no column
                    # named x« und der GANZE Block ging verloren, statt
                    # der einen unpassenden Spalte.
                    #
                    # Reproduziert in `repro/bug_templates_dupnames.py`.
                    try:
                        async with db.execute(
                            f"PRAGMA table_info({table})"
                        ) as cursor:
                            known = {r[1] for r in await cursor.fetchall()}
                    except Exception:
                        known = set()

                    if not known:
                        # Die Tabelle gibt es hier gar nicht. Das ist
                        # kein Fehler des Nutzers -- die Vorlage bringt
                        # eine Funktion mit, die dieser Bot (noch)
                        # nicht kennt.
                        report.skipped.append(
                            f"Einstellungen {label}: Tabelle {table} "
                            "gibt es hier nicht"
                        )
                        continue

                    dropped: set[str] = set()
                    written = 0

                    for row in rows:
                        clean = resolve_placeholders(dict(row), guild, references)
                        clean["guild_id"] = int(guild.id)
                        # Die Nummer aus der Quelldatenbank wuerde hier
                        # mit einer fremden Zeile kollidieren.
                        try:
                            clean = template_features.prepare_row(key, table, clean, premium=premium)
                            if table in template_scan.MEDIA_TABLES:
                                clean = await template_features.decode_media(clean)
                        except ValueError as error:
                            report.skipped.append(f"{label}: {error}")
                            continue

                        dropped |= set(clean) - known
                        clean = {k: v for k, v in clean.items() if k in known}
                        if not clean:
                            continue

                        try:
                            await template_features.write_row(db, table, clean, identities, premium=premium)
                            written += 1
                            total_written += 1
                        except ValueError as error:
                            report.skipped.append(f"Einstellungen {label}: {error}")
                        except Exception as error:
                            # Eine kaputte Zeile darf die anderen nicht
                            # mitnehmen.
                            report.errors.append(
                                f"Einstellungen {label} ({table}): {error}"
                            )

                    if dropped:
                        report.skipped.append(
                            f"Einstellungen {label}: "
                            f"{', '.join(sorted(dropped))} "
                            "(kennt dieser Bot nicht)"
                        )
                    _ = written
                await db.commit()
            if total_written:
                await template_features.refresh_runtime(bot, guild.id, {key})
                report.created.append(f"Einstellungen: {label}")
                await _emit(log, f"Einstellungen übernommen: {label}", "create")
        except Cancelled:
            raise
        except Exception as error:
            report.errors.append(f"Einstellungen {label}: {error}")
            await _emit(log, f"Einstellungen {label}: {error}", "error")
        report.step()


async def apply_template(
    guild,
    payload: dict,
    options: dict,
    *,
    log: Callable | None = None,
    stop: Callable | None = None,
    bot=None,
    progress=None,
) -> dict:
    """Alles zusammen. Gibt den Bericht zurueck.

    `options` steuert, was uebernommen wird:

        roles         Rollen anlegen
        channels      Kategorien und Kanaele
        permissions   Kanalrechte (ohne das: Kanaele ohne Sonderrechte)
        features      Dashboard-Einstellungen
        wipe          vorher alles loeschen
        feature_keys  welche Funktionen einzeln (Dict key -> bool)
    """

    report = Report(progress)

    problems = await precheck(guild, payload, wipe=bool(options.get("wipe")), options=options)
    if problems:
        report.errors.extend(problems)
        for problem in problems:
            await _emit(log, problem, "error")
        return report.as_dict()

    # Wie viele Einzelschritte insgesamt anstehen.
    #
    # Vorher gab es diese Zahl nicht, und der Fortschrittsbalken haette
    # nur raten koennen. Sie wird VOR dem ersten Anfassen berechnet:
    # danach aendert sich der Serverzustand, und eine Zahl, die
    # unterwegs waechst, ist kein Fortschritt.
    report.total = _count_steps(guild, payload, options)
    if progress:
        progress(0, report.total)
    await _emit(log, f"{report.total} Schritte geplant", "info")

    try:
        # Was geloescht wurde, aber vielleicht noch im Cache steht. Ohne
        # diese Liste hielten die naechsten Schritte den geleerten Server
        # fuer voll und legten nichts an -- siehe `wipe_server`.
        gone: set[int] = set()
        if options.get("wipe"):
            await _emit(log, "Server wird geleert …", "step")
            gone = await wipe_server(guild, report, log, stop)

        roles: dict[str, Any] = {}
        channels = {}
        if options.get("roles", True):
            await _emit(log, "Rollen werden angelegt …", "step")
            role_payload = payload if options.get("permissions", True) else {**payload, "roles": [{**r, "permissions": []} for r in payload.get("roles") or []]}
            roles = await apply_roles(guild, role_payload, report, log, gone, stop)
        else:
            for role in getattr(guild, "roles", []):
                if int(getattr(role, "id", 0)) in gone:
                    continue
                roles.setdefault(role.name, role)

        if options.get("channels", True):
            await _emit(log, "Kanäle werden angelegt …", "step")
            # Ohne Rechte-Übernahme die Overwrites vorher entfernen: so
            # entstehen die Kanäle mit den Serverstandards.
            working = payload
            if not options.get("permissions", True):
                working = dict(payload)
                working["categories"] = [
                    {**c, "overwrites": []} for c in payload.get("categories") or []
                ]
                working["channels"] = [
                    {**c, "overwrites": []} for c in payload.get("channels") or []
                ]
            channels = await apply_channels(guild, working, roles, report, log, gone, stop)

        if options.get("features", False):
            await _emit(log, "Einstellungen werden übernommen …", "step")
            await apply_features(
                guild, payload, options.get("feature_keys") or {}, report, log,
                stop, bot=bot, references={"role": roles, "channel": channels},
            )

    except Cancelled:
        # Abgebrochen ist NICHT dasselbe wie fehlgeschlagen: alles bis
        # hierher ist wirklich passiert und steht im Bericht. Was schon
        # geloescht wurde, bleibt geloescht -- Discord kennt kein
        # Zurueck, und das muss die Meldung auch sagen.
        report.cancelled = True
        await _emit(
            log,
            "Abgebrochen. Was bis hier geschah, bleibt bestehen — "
            "Discord kennt kein Zurück.",
            "warn",
        )
        return report.as_dict()

    await _emit(
        log,
        f"Fertig. {len(report.created)} angelegt, {len(report.deleted)} gelöscht"
        + (f", {len(report.errors)} Fehler" if report.errors else ""),
        "error" if report.errors else "done",
    )
    return report.as_dict()


def _count_steps(guild, payload: dict, options: dict) -> int:
    """Wie viele Discord-Aufrufe der Lauf ungefaehr braucht.

    Fuer den Fortschrittsbalken. Bewusst eine Schaetzung: was wirklich
    passiert, haengt davon ab, was auf dem Server schon steht -- und
    das kann sich zwischen Zaehlen und Anlegen aendern. Lieber eine
    Zahl, die am Ende leicht danebenliegt, als gar keine.
    """

    total = 0

    if options.get("wipe"):
        protected = _protected_channels(guild)
        total += sum(
            1
            for c in getattr(guild, "channels", [])
            if int(getattr(c, "id", 0)) not in protected
        )
        total += sum(
            1
            for r in getattr(guild, "roles", [])
            if not getattr(r, "is_default", lambda: False)()
            and not getattr(r, "managed", False)
        )

    if options.get("roles", True):
        total += len(payload.get("roles") or [])
    if options.get("channels", True):
        total += len(payload.get("categories") or [])
        total += len(payload.get("channels") or [])
    if options.get("features", False):
        wanted = options.get("feature_keys") or {}
        total += sum(
            1 for key in (payload.get("features") or {}) if wanted.get(key, False)
        )

    return total
