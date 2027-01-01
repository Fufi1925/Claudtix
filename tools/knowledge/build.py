#!/usr/bin/env python3
"""Baut das Wissen der Beta Ticket-KI aus dem Repository.

    python tools/knowledge/build.py             neu bauen
    python tools/knowledge/build.py --check     nur pruefen, ob alles aktuell ist
    python tools/knowledge/build.py --accept tickets   Anleitung als geprueft markieren
    python tools/knowledge/build.py --amend     letzte Version ersetzen statt neuer Version

Ergebnis: Markdown unter knowledge/ zum Lesen und Pruefen, dazu das Paket
bot/assets/support_ai/knowledge.json.gz, das der Bot laedt. Zwei fruehere
Pakete bleiben fuer das Zurueckschalten im Dashboard erhalten.
Benoetigt nur die Standardbibliothek.
"""
import argparse
import datetime
import gzip
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import modules as curated  # noqa: E402
import sources  # noqa: E402

ROOT = sources.ROOT
OUT = ROOT / "knowledge"
PACK = ROOT / "bot/assets/support_ai"
REVIEWS = Path(__file__).resolve().parent / "reviews.json"
NOTE = "<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->\n\n"
SECTIONS = ("Beschreibung", "Funktionsweise", "Voraussetzungen", "Benötigte Berechtigungen", "Einrichtung",
            "Bedienung", "Dashboard-Navigationspfad", "Häufige Fehler", "Problemlösungen", "Einschränkungen", "Beispiele")
FILLER = "Keine Angabe im Quellstand."
PERMISSION = {
    "administrator": "Administrator", "manage_guild": "Server verwalten", "manage_roles": "Rollen verwalten",
    "manage_channels": "Kanäle verwalten", "manage_messages": "Nachrichten verwalten", "manage_webhooks": "Webhooks verwalten",
    "manage_nicknames": "Nicknames verwalten", "manage_emojis": "Ausdrücke verwalten", "manage_emojis_and_stickers": "Ausdrücke verwalten",
    "manage_expressions": "Ausdrücke verwalten", "manage_threads": "Threads verwalten", "manage_events": "Events verwalten",
    "ban_members": "Mitglieder bannen", "kick_members": "Mitglieder kicken", "moderate_members": "Mitglieder im Timeout",
    "view_audit_log": "Audit-Log einsehen", "move_members": "Mitglieder verschieben", "mute_members": "Mitglieder stummschalten",
    "deafen_members": "Ein- und Ausgabe von Mitgliedern deaktivieren", "connect": "Verbinden", "speak": "Sprechen",
    "view_channel": "Kanal ansehen", "read_messages": "Kanal ansehen", "send_messages": "Nachrichten senden", "embed_links": "Links einbetten",
    "attach_files": "Dateien anhängen", "add_reactions": "Reaktionen hinzufügen", "read_message_history": "Nachrichtenverlauf anzeigen",
    "use_external_emojis": "Externe Emojis verwenden", "external_emojis": "Externe Emojis verwenden",
}
STATUS = {
    0: ("Der Bot zeigt diesen Hinweis in Discord an.", "Folge dem Hinweis. Hilft das nicht, stehen Ursachen und Lösungen in der Anleitung des genannten Bereichs."),
    400: ("Eine Angabe fehlt oder hat das falsche Format.", "Prüfe die Eingaben im Formular und speichere erneut."),
    401: ("Die Anmeldung fehlt oder ist abgelaufen.", "Melde dich ab und mit Discord wieder an."),
    402: ("Die Funktion ist an Premium oder ein Kontingent gebunden.", "Prüfe unter Premium, ob der Server einem aktiven Platz zugewiesen ist."),
    403: ("Dir oder dem Bot fehlt eine Berechtigung.", "Prüfe deine Rechte auf dem Server, die Dashboard-Freigabe und die Rechte sowie die Rollenposition des Bots."),
    404: ("Der gesuchte Eintrag, Kanal, die Rolle oder der Server ist nicht mehr vorhanden.", "Lade die Seite neu und wähle einen vorhandenen Eintrag."),
    409: ("Der Stand hat sich geändert oder der Vorgang läuft bereits.", "Lade die Seite neu und wiederhole die Aktion."),
    410: ("Der Eintrag ist abgelaufen.", "Erstelle ihn neu."),
    413: ("Die Datei oder Eingabe ist zu groß.", "Verkleinere die Datei oder kürze den Text."),
    415: ("Das Dateiformat wird nicht unterstützt.", "Nutze eines der angezeigten Formate."),
    422: ("Eine Angabe ist ungültig.", "Prüfe die markierten Felder."),
    423: ("Die Einstellung ist gerade gesperrt, zum Beispiel weil Premium abgelaufen ist.", "Prüfe den Premium-Status dieses Servers."),
    429: ("Zu viele Anfragen in kurzer Zeit.", "Warte kurz und versuche es erneut."),
    500: ("Im Bot ist ein Fehler aufgetreten.", "Versuche es erneut. Bleibt der Fehler, melde ihn mit Uhrzeit im Ticket."),
    502: ("Discord oder ein anderer Dienst hat die Anfrage abgelehnt.", "Prüfe die Rechte des Bots im Zielkanal und versuche es erneut."),
    503: ("Der Bot oder ein Dienst ist gerade nicht erreichbar.", "Prüfe cloudtix.vercel.app/status und versuche es in einigen Minuten erneut."),
    504: ("Ein Dienst hat zu lange gebraucht.", "Versuche es in einigen Minuten erneut."),
}
SAMPLE = {"Member": "@Mitglied", "User": "@Mitglied", "Role": "@Rolle", "TextChannel": "#kanal", "VoiceChannel": "Sprachkanal",
          "GuildChannel": "#kanal", "CategoryChannel": "Kategorie", "int": "5", "bool": "true", "str": "Text", "Emoji": ":emoji:"}
AREA = {"Moderation": "moderation", "Schutz": "sicherheit", "Tickets": "tickets", "Musik": "musik", "Level": "level", "Aktivität": "aktivitaet",
        "Automatisch": "automatik", "Logs": "logs", "Sprache": "sprache", "Rollen": "rollen", "Werkzeuge": "werkzeuge", "KI": "ki", "Spaß": "spass",
        "Spiele": "spiele", "Willkommen": "willkommen", "Team": "team", "Bewerbungen": "bewerbungen", "Benachrichtigungen": "benachrichtigungen"}


def slug(value):
    value = value.lower().translate(str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss"}))
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-") or "uebersicht"


def bullets(items):
    return "\n".join(f"- {item}" for item in items)


def numbered(items):
    return "\n".join(f"{index}. {item}" for index, item in enumerate(items, 1))


def names(permissions):
    return list(dict.fromkeys(PERMISSION.get(item, item.replace("_", " ").title()) for item in permissions))


def dashboard_path(nav, key, entry):
    if entry.get("path"):
        return "Dashboard → Server auswählen → " + entry["path"]
    item = nav.get(key.split("#")[0])
    if not item:
        return ""
    parts = ["Dashboard", "Server auswählen", *([item["group"]] if item["group"] else []), *([item["name"]] if key else [])]
    return " → ".join(parts + ([entry["path_extra"]] if entry.get("path_extra") else []))


def build_features(facts):
    nav, details, english = sources.navigation(), sources.tab_details(), sources.translations()
    components, errors = sources.page_components(), sources.http_errors()
    cloudy = {item["id"]: item for item in json.loads(sources.read("dashboard/public/cloudy-knowledge.json"))}
    reviews = json.loads(REVIEWS.read_text()) if REVIEWS.is_file() else {}
    entries, interface, messages, prints = [], [], [], {}
    for key, entry in curated.MODULES.items():
        page = sources.PAGES / key.split("#")[0] / "page.tsx"
        if not page.is_file():
            continue  # Entfernte Bereiche verschwinden aus dem aktiven Wissen.
        module = entry.get("module", key)
        ident = "bereich-" + slug(entry.get("name") or key)
        title = entry.get("name") or nav[key]["name"]
        if key in nav and nav[key]["code"] != title:
            entry = {**entry, "keywords": entry.get("keywords", []) + [nav[key]["code"]]}
        detail = details.get(key) or details.get(module) or [title, "", ""]
        if entry.get("name"):
            detail = [title, entry["how"].split(". ")[0] + ".", ""] if key not in details else details[key]
        files = entry.get("components") or components.get(key.split("#")[0], [])
        watched = [f for f in files + entry["bot"] if (ROOT / f).is_file()]
        prints[key] = sources.digest(watched)
        stale = key in reviews and reviews[key] != prints[key]
        path = dashboard_path(nav, key, entry)
        permissions = names(sources.needed_permissions(entry["bot"]))
        text = cloudy.get(entry.get("cloudy", key), {}).get("text", ["", ""])
        extra = "" if text[0].startswith("Hier richtest du") else sources.public_text(text[0])
        audience = entry.get("audience", "public")
        examples = [item for item in entry.get("examples", []) if confirmed_command(item, facts)]
        requirements = ["CloudTIX ist auf dem Server.", "Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe."]
        if entry.get("premium"):
            requirements.append(entry["premium"])
        if module in facts["default_off"]:
            requirements.append("Der Bereich ist zu Beginn ausgeschaltet und muss eingeschaltet werden.")
        related = [name for name, command in facts["commands"].items() if command["source"] in entry["bot"] and "owner" not in command["flags"]]
        problems = list(entry.get("problems", []))
        if module in facts["module_keys"]:
            problems.append((f"{title} reagiert überhaupt nicht.", "Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse."))
        docs = []
        for reference in entry.get("docs", ()):
            file, _, heading = reference.partition("#")
            docs += [(head, body) for _, head, body in sources.doc_sections("docs/funktionen/" + file) if not heading or head == heading]
        sections = {
            "Beschreibung": " ".join(dict.fromkeys(part for part in (detail[1], ) if part)) or entry["how"],
            "Funktionsweise": "\n\n".join(part for part in (entry["how"], extra) if part),
            "Voraussetzungen": bullets(requirements),
            "Benötigte Berechtigungen": ("Der Bot nutzt je nach Einstellung diese Discord-Rechte:\n" + bullets(permissions) + "\n\n„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.") if permissions else "Für die Ansicht reicht der Zugriff auf das Dashboard.",
            "Einrichtung": numbered(entry["steps"]),
            "Bedienung": "\n\n".join(part for part in (entry.get("use", ""), ("Zugehörige Befehle: " + ", ".join(f"`{name}`" for name in related[:30])) if related else "Die Bedienung erfolgt im Dashboard.") if part),
            "Dashboard-Navigationspfad": path or FILLER,
            "Häufige Fehler": bullets(question for question, _ in problems) or FILLER,
            "Problemlösungen": bullets(f"**{question}** {answer}" for question, answer in problems) or FILLER,
            "Einschränkungen": bullets(entry.get("limits", [])) or "Im Quellstand ist keine besondere Grenze dokumentiert.",
            "Beispiele": bullets(examples) or bullets(entry["steps"][:1]),
        }
        keywords = nav.get(key.split("#")[0], {}).get("keywords", []) + entry.get("keywords", []) + cloudy.get(entry.get("cloudy", key), {}).get("keywords", [])
        title_en = (nav.get(key, {}).get("name_en") if not entry.get("name") else "") or english.get(title) or (detail[0] if len(detail) > 2 else title)
        base = {"module": module, "path": path, "audience": audience, "stale": stale}
        entries.append({**base, "id": ident, "kind": "feature", "title": title, "title_en": title_en,
                        "keywords": sorted(set(keywords)), "sections": sections, "en": " ".join(part for part in (detail[2] if len(detail) > 2 else "", ) if part),
                        "permissions": permissions, "premium": bool(entry.get("premium"))})
        for head, body in docs:
            entries.append({**base, "id": f"{ident}-anleitung-{slug(head)}", "kind": "guide", "title": f"{title}: {head}", "title_en": title_en,
                            "keywords": sorted(set(keywords)), "sections": {"Anleitung": body}, "en": ""})
        labels = []
        for file in files:
            if (ROOT / file).is_file():
                labels += [pair for pair in sources.ui_strings(file, english, key.split("#")[0]) if pair not in labels]
        if labels:
            interface.append({**base, "id": f"{ident}-oberflaeche", "kind": "interface", "title": f"{title}: Beschriftungen im Dashboard",
                              "title_en": f"{title_en}: dashboard labels", "keywords": sorted(set(keywords)), "labels": labels, "en": ""})
        fields = facts["module_fields"].get(module)
        if fields and "#" not in key and "/" not in key:
            entries.append({**base, "id": f"{ident}-grenzwerte", "kind": "setting", "title": f"{title}: Felder und Grenzwerte", "title_en": f"{title_en}: fields and limits",
                            "keywords": ["maximum", "minimum", "limit", "zeichen", "länge"], "sections": {"Felder": bullets(describe_field(name, spec) for name, spec in sorted(fields.items()))}, "en": ""})
        for file in entry["bot"]:
            if audience == "public" and (ROOT / file).is_file() and "/api/" not in file:
                for message in sources.bot_messages(file):
                    if not any(item["message"] == message for item in messages):
                        messages.append({**base, "id": f"hinweis-{hashlib.sha256(message.encode()).hexdigest()[:10]}", "kind": "error", "title": f"Hinweis des Bots: {message}", "title_en": english.get(message, ""),
                                         "message": message, "status": 0, "area": title, "keywords": ["fehlermeldung", "error", "hinweis"], "en": ""})
        for route in entry.get("errors", []):
            for message, status in sorted(errors.get(route, {}).items()):
                if any(item["message"] == message for item in messages):
                    continue
                messages.append({**base, "id": f"meldung-{route}-{hashlib.sha256(message.encode()).hexdigest()[:8]}", "kind": "error", "title": f"Meldung: {message}",
                                 "title_en": english.get(message, ""), "message": message, "status": status, "area": title, "keywords": ["fehlermeldung", "error"], "en": ""})
    known = {item["message"] for item in messages}
    for route, rows in errors.items():
        for message, status in sorted(rows.items()):
            if message not in known:
                known.add(message)
                messages.append({"module": "", "path": "", "audience": "public", "stale": False, "id": f"meldung-{route}-{hashlib.sha256(message.encode()).hexdigest()[:8]}", "kind": "error",
                                 "title": f"Meldung: {message}", "title_en": english.get(message, ""), "message": message, "status": status, "area": "Allgemein", "keywords": ["fehlermeldung", "error"], "en": ""})
    return entries, interface, messages, prints


def describe_field(name, spec):
    if isinstance(spec, int):
        return f"`{name}`: Text mit höchstens {spec} Zeichen"
    if isinstance(spec, list) and len(spec) == 2 and all(isinstance(item, (int, float)) and not isinstance(item, bool) for item in spec):
        return f"`{name}`: Zahl von {spec[0]} bis {spec[1]}"
    if isinstance(spec, list):
        return f"`{name}`: Auswahl aus " + ", ".join("Standard" if item is None else str(item) for item in spec)
    kinds = {"bool": "Schalter an oder aus", "channel": "vorhandener Kanal", "channels": "vorhandene Kanäle", "roles": "vorhandene Rollen",
             "url": "öffentliche https-Adresse", "discord_category": "vorhandene Discord-Kategorie"}
    return f"`{name}`: " + kinds.get(spec, "eigener Aufbau, im Dashboard bearbeiten")


def confirmed_command(text, facts):
    """Beispiele mit Befehl zaehlen nur, wenn der Befehl wirklich registriert ist."""
    match = re.match(r"[>/]([a-z][\w-]*(?: [a-z][\w-]*)?)", text)
    if not match:
        return True
    words = match[1].split()
    known = facts["commands"]
    alias = {item for command in known.values() for item in command["aliases"]}
    return any(" ".join(words[:count]) in known or words[0] in alias for count in (2, 1))


def example(name, command):
    if command["prefix"]:
        arguments = [SAMPLE.get(item["type"], "Text") for item in command["parameters"] if item["required"]]
        return " ".join([f">{name}", *arguments])
    return " ".join([f"/{name}", *(f"{item['name']}:{(item['choices'] or ['Wert'])[0]}" for item in command.get("slash_parameters", []) if item["required"])])


def build_commands(facts, features):
    owner = {}
    for key, entry in curated.MODULES.items():
        for file in entry["bot"]:
            owner.setdefault(file, slug(entry.get("name") or key))
    by_id = {item["id"]: item for item in features}
    german = {row[1]: row[0] for row in json.loads(sources.read("bot/utils/guild_translations.json"))}
    rows = []
    for name, command in facts["commands"].items():
        if "owner" in command["flags"] or command["category"] == "Besitzer":
            continue
        feature = by_id.get("bereich-" + owner.get(command["source"], ""), {})
        translated = german.get(command["description"], "")
        forms = ([f"Präfix: `>{name}{(' ' + command['signature'].removeprefix(name).strip()) if command['signature'].removeprefix(name).strip() else ''}`"] if command["prefix"] else []) + \
                ([f"Slash: `/{name}`"] if command["slash"] else [])
        if command["aliases"]:
            forms.append("Kurzformen: " + ", ".join(f"`>{' '.join(name.split()[:-1] + [alias])}`" for alias in command["aliases"]))
        arguments = command.get("slash_parameters") or command["parameters"]
        usage = [f"`{item['name']}` ({'Pflicht' if item['required'] else 'freiwillig'})" + (f": {item['description']}" if item.get("description") not in (None, "", "…") else "") +
                 (f" Auswahl: {', '.join(item['choices'])}." if item.get("choices") else "") for item in arguments]
        user, bot = names(command["user_permissions"]), names(command["bot_permissions"])
        faults, fixes = [], []
        if user:
            faults.append("Der Bot meldet fehlende Berechtigungen.")
            fixes.append(f"Du brauchst auf dem Server: {', '.join(user)}.")
        if bot:
            faults.append("Der Bot meldet, dass ihm Rechte fehlen.")
            fixes.append(f"Gib der Bot-Rolle: {', '.join(bot)}. Prüfe außerdem ihre Position in der Rollenliste.")
        if any(item["required"] for item in arguments):
            faults.append("Der Bot bittet darum, die Angaben zu prüfen.")
            fixes.append("Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `" + example(name, command) + "`")
        if command["cooldown"]:
            faults.append("Der Bot nennt eine Wartezeit.")
            fixes.append(f"Der Befehl ist {command['cooldown'][0]} Mal je {command['cooldown'][1]} Sekunden möglich. Warte die genannte Zeit ab.")
        if command["slash"]:
            faults.append("Der Slash-Befehl erscheint nicht.")
            fixes.append("Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.")
        if not faults:
            faults.append("Der Bot reagiert nicht.")
            fixes.append("Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.")
        needs = ["Der Befehl läuft auf einem Server, nicht in Direktnachrichten."] if "guild_only" in command["flags"] else ["Keine besonderen Voraussetzungen im Quellstand."]
        if feature:
            needs.append(f"Der Bereich „{feature['title']}“ ist eingeschaltet.")
        rows.append({
            "id": "befehl-" + slug(name), "kind": "command", "module": feature.get("module", ""), "path": feature.get("path", ""), "audience": "public", "stale": False,
            "title": f"Befehl {name}", "title_en": f"Command {name}", "keywords": sorted({name, *command["aliases"], command["category"].lower(), *name.split()}),
            "category": command["category"], "en": command["description"],
            "sections": {
                "Beschreibung": translated or command["description"], "Funktionsweise": bullets(forms), "Voraussetzungen": bullets(needs),
                "Benötigte Berechtigungen": bullets((["Du: " + ", ".join(user)] if user else ["Du: keine besondere Discord-Berechtigung im Befehl hinterlegt"]) + (["Bot: " + ", ".join(bot)] if bot else ["Bot: Kanal ansehen und Nachrichten senden"])),
                "Einrichtung": f"Den Bereich richtest du unter {feature['path']} ein." if feature.get("path") else "Keine eigene Einrichtung nötig.",
                "Bedienung": (bullets(usage) if usage else "Ohne weitere Angaben aufrufen.") + (("\n\nUnterbefehle: " + ", ".join(f"`{name} {child}`" for child in command["subcommands"])) if command["subcommands"] else ""),
                "Dashboard-Navigationspfad": feature.get("path") or "Kein eigener Bereich im Dashboard.",
                "Häufige Fehler": bullets(faults), "Problemlösungen": bullets(fixes),
                "Einschränkungen": f"{command['cooldown'][0]} Aufruf(e) je {command['cooldown'][1]} Sekunden." if command["cooldown"] else "Keine eigene Wartezeit im Befehl hinterlegt.",
                "Beispiele": f"`{example(name, command)}`",
            }})
    return rows


def build_discord():
    rows = []
    for path in sorted((OUT / "discord").glob("*.md")):
        for part in re.split(r"(?m)^# ", path.read_text(encoding="utf-8"))[1:]:
            title, _, body = part.partition("\n")
            meta = dict(re.findall(r"(?m)^(keywords|english): (.+)$", body))
            sections = {head.strip(): text.strip() for head, text in re.findall(r"(?ms)^## ([^\n]+)\n(.*?)(?=^## |\Z)", body)}
            rows.append({"id": "discord-" + slug(title), "kind": "discord", "module": "discord", "path": "", "audience": "public", "stale": False, "title": title.strip(),
                         "title_en": meta.get("english", ""), "keywords": [item.strip() for item in meta.get("keywords", "").split(",")], "sections": sections, "en": "", "file": path.name})
    return rows


def build_general(facts):
    rows = []
    groups = {}
    for item in facts["guild_settings"]:
        groups.setdefault(item["group"], []).append(item)
    for group, items in groups.items():
        lines = [f"**{item['label']}**: {item['description']} {item['effect'] or ''}".strip() + f" Standard: {item['default']}." +
                 (f" Bereich {item['minimum']} bis {item['maximum']}." if item["kind"] == "number" and item["maximum"] else "") + (f" Auswahl: {', '.join(item['choices'])}." if item["choices"] else "") for item in items]
        rows.append({"id": "einstellungen-" + slug(group), "kind": "setting", "module": "settings", "path": "Dashboard → Server auswählen → Allgemein → Einstellungen", "audience": "public", "stale": False,
                     "title": f"Allgemeine Einstellungen: {group}", "title_en": f"General settings: {group}", "keywords": ["einstellung", "setting", group.lower()], "sections": {"Einstellungen": bullets(lines)}, "en": ""})
    permissions = {}
    for item in facts["permissions"]:
        permissions.setdefault(item["group"], []).append(f"**{item['label']}** (`{item['key']}`): {item['description']}")
    for group, lines in permissions.items():
        rows.append({"id": "teamrechte-" + slug(group), "kind": "setting", "module": "dashboard-access", "path": "", "audience": "team", "stale": False, "title": f"Dashboard-Teamrechte: {group}",
                     "title_en": f"Dashboard team permissions: {group}", "keywords": ["teamrolle", "rechte"], "sections": {"Rechte": bullets(lines)}, "en": ""})
    for route, items in sources.routes().items():
        rows.append({"id": "schnittstelle-" + slug(route), "kind": "api", "module": route, "path": "", "audience": "team", "stale": False, "title": f"Schnittstelle: {route}", "title_en": f"API: {route}",
                     "keywords": ["api", "schnittstelle", route], "sections": {"Funktionen": bullets(f"{ {'get': 'Lesen', 'post': 'Ausführen', 'put': 'Speichern', 'patch': 'Ändern', 'delete': 'Löschen'}[method]}: {title}" for method, title in items)}, "en": ""})
    return rows


def markdown(entry):
    lines = [f"## {entry['title']}", ""]
    if entry["stale"]:
        lines += ["> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.", ""]
    if entry["kind"] in {"feature", "command"}:
        for name in SECTIONS:
            lines += [f"### {name}", "", entry["sections"][name], ""]
    elif entry["kind"] == "interface":
        lines += ["Diese Texte zeigt das Dashboard in dieser Reihenfolge. Deutsch, danach Englisch.", ""]
        for de, en in entry["labels"]:
            lines += [f"- {de}"] + ([f"  - {en}"] if en and en != de else [])
        lines.append("")
    elif entry["kind"] == "error":
        meaning, fix = STATUS.get(entry["status"], STATUS[500])
        lines += [f"- Bereich: {entry['area']}", f"- Bedeutung: {meaning}", f"- Lösung: {fix}"] + ([f"- Englisch: {entry['title_en']}"] if entry["title_en"] else []) + ([f"- Weg: {entry['path']}"] if entry["path"] else []) + [""]
    else:
        for name, text in entry["sections"].items():
            lines += [f"### {name}", "", text, ""]
    return "\n".join(lines)


def packed(entry):
    """Kompakte Form fuer den Bot; Fuelltexte und Doppeltes bleiben draussen."""
    row = {key: entry[key] for key in ("id", "kind", "module", "title", "title_en", "keywords", "path", "audience", "stale", "en")}
    if entry["kind"] == "interface":
        row["sections"] = {"Beschriftungen": bullets(de + (f" (en: {en})" if en and en != de else "") for de, en in entry["labels"])}
    elif entry["kind"] == "error":
        meaning, fix = STATUS.get(entry["status"], STATUS[500])
        row["sections"] = {"Meldung": f"{entry['message']}\nBereich: {entry['area']}\nBedeutung: {meaning}\nLösung: {fix}"}
    else:
        skip = {"Dashboard-Navigationspfad"} | ({"Häufige Fehler"} if entry["kind"] in {"feature", "command"} else set())
        row["sections"] = {name: text for name, text in entry["sections"].items() if name not in skip and text != FILLER}
    for key in ("permissions", "premium", "category"):
        if entry.get(key):
            row[key] = entry[key]
    return row


def generate():
    facts = json.loads((OUT / "_data/runtime.json").read_text(encoding="utf-8"))
    features, interface, messages, prints = build_features(facts)
    commands, discord, general = build_commands(facts, features), build_discord(), build_general(facts)
    entries = features + interface + messages + commands + discord + general
    visible = sources.visible_names(sources.navigation())
    for entry in entries:
        if "sections" in entry:
            entry["sections"] = {name: visible(text) for name, text in entry["sections"].items()}
    seen = set()
    for entry in entries:
        assert entry["id"] not in seen, "Doppelte Kennung: " + entry["id"]
        seen.add(entry["id"])
    files = {}

    def put(path, title, rows):
        files[path] = NOTE + f"# {title}\n\n" + "\n".join(markdown(row) for row in rows)
    root = "knowledge/cloudtix/"
    feature_file = {}
    for row in features:
        if row["kind"] == "feature":
            feature_file[row["id"]] = root + "features/" + row["id"].removeprefix("bereich-") + ".md"
    for ident, path in feature_file.items():
        rows = [row for row in features if row["id"] == ident or (row["kind"] != "feature" and max((key for key in feature_file if row["id"].startswith(key + "-")), key=len, default="") == ident)]
        put(path, rows[0]["title"], rows)
    for row in interface:
        put(root + "dashboard/" + row["id"].removeprefix("bereich-").removesuffix("-oberflaeche") + ".md", row["title"], [row])
    for category in sorted({row["category"] for row in commands}):
        put(root + "commands/" + AREA.get(category, slug(category)) + ".md", f"Befehle: {category}", [row for row in commands if row["category"] == category])
    for area in sorted({row["area"] for row in messages}):
        put(root + "troubleshooting/meldungen-" + slug(area) + ".md", f"Meldungen: {area}", [row for row in messages if row["area"] == area])
    put(root + "settings/allgemein.md", "Allgemeine Einstellungen", [row for row in general if row["kind"] == "setting" and row["audience"] == "public"])
    put(root + "settings/teamrechte.md", "Teamrechte im Dashboard (nur Team)", [row for row in general if row["kind"] == "setting" and row["audience"] == "team"])
    put(root + "api/uebersicht.md", "Schnittstelle nach Bereichen (nur Team)", [row for row in general if row["kind"] == "api"])
    rows = [packed(entry) for entry in entries]
    content = hashlib.sha256(json.dumps(rows, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    return rows, files, prints, content


def refresh_guides(check=False):
    """Bilder gelten nur, solange sich die abgebildeten Bausteine nicht aendern."""
    path = PACK / "guides/guides.json"
    if not path.is_file():
        return True
    data, components = json.loads(path.read_text(encoding="utf-8")), sources.page_components()
    before = json.dumps(data, sort_keys=True)
    for row in data["guides"]:
        now = sources.digest(components.get(row["module"], []))
        row.setdefault("digest", now)
        row["stale"] = row["digest"] != now
    if before == json.dumps(data, sort_keys=True):
        return True
    if not check:
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return False


def pack(rows, meta):
    raw = json.dumps({**meta, "entries": rows}, ensure_ascii=False, separators=(",", ":")).encode()
    return gzip.compress(raw, 9, mtime=0)


def load(path):
    return json.loads(gzip.decompress(path.read_bytes())) if path.is_file() else None


def index(files, meta, versions, rows):
    lines = sum(text.count("\n") + 1 for text in files.values()) + sum(path.read_text(encoding="utf-8").count("\n") for path in (OUT / "discord").glob("*.md"))
    kinds = {}
    for row in rows:
        kinds[row["kind"]] = kinds.get(row["kind"], 0) + 1
    label = {"feature": "Bereiche mit vollständiger Anleitung", "guide": "Abschnitte aus der Dokumentation", "interface": "Oberflächen mit Beschriftungen", "setting": "Einstellungsgruppen",
             "error": "Fehlermeldungen", "command": "Befehle", "discord": "Allgemeine Discord-Themen", "api": "Schnittstellenbereiche (nur Team)"}
    text = NOTE + "# CloudTIX Wissen der Beta Ticket-KI\n\nDieses Wissen stammt aus Code, Dashboard und Dokumentation dieses Repositorys. Die Beta Ticket-KI lädt je Frage nur passende Abschnitte daraus.\n\n"
    text += f"| | |\n|---|---|\n| Version | `{meta['version']}` |\n| Einträge | {len(rows)} |\n| Zeilen Markdown | {lines} |\n| Zu prüfen | {sum(row['stale'] for row in rows if row['kind'] == 'feature')} |\n\n## Inhalt\n\n| Art | Anzahl |\n|---|---:|\n"
    text += "\n".join(f"| {label[key]} | {value} |" for key, value in kinds.items())
    text += "\n\n## Aktualisieren\n\n```bash\npython tools/knowledge/build.py\n```\n\nWie das Wissen entsteht und zurückgeschaltet wird, steht in [Beta Ticket-KI](../docs/funktionen/beta-ticket-ki.md).\n\n## Dateien\n\n"
    for path in sorted(files):
        title = re.search(r"(?m)^# (.+)$", files[path])[1]
        text += f"- [{title}]({path.removeprefix('knowledge/')})\n"
    for path in sorted((OUT / "discord").glob("*.md")):
        text += f"- [Discord: {path.stem.replace('-', ' ')}](discord/{path.name})\n"
    return text + "\n## Versionen\n\n" + "\n".join(f"- `{item['version']}`: {item['entries']} Einträge, {item['added']} neu, {item['changed']} geändert, {item['removed']} entfernt" for item in versions[:20]) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--amend", action="store_true")
    parser.add_argument("--accept", nargs="*", default=None, help="Bereiche als geprueft markieren, ohne Angabe alle")
    options = parser.parse_args()
    if options.accept is not None:
        _, _, prints, _ = generate()
        reviews = json.loads(REVIEWS.read_text()) if REVIEWS.is_file() else {}
        for key in options.accept or prints:
            if key not in prints:
                raise SystemExit(f"Unbekannter Bereich: {key}")
            reviews[key] = prints[key]
        REVIEWS.write_text(json.dumps(dict(sorted(reviews.items())), indent=1) + "\n")
    rows, files, prints, content = generate()
    log = OUT / "VERSIONS.json"
    versions = json.loads(log.read_text()) if log.is_file() else []
    current = load(PACK / "knowledge.json.gz")
    if options.check:
        stale = [key for key, value in prints.items() if json.loads(REVIEWS.read_text()).get(key) not in (None, value)] if REVIEWS.is_file() else []
        if stale:
            print("Zu pruefen: " + ", ".join(stale))
        broken = [path for path, text in files.items() if not (ROOT / path).is_file() or (ROOT / path).read_text(encoding="utf-8") != text]
        if not refresh_guides(check=True) or not versions or versions[0]["digest"] != content or not current or current["digest"] != content or broken:
            print("Wissen ist veraltet. Bitte ausfuehren: python tools/knowledge/build.py")
            raise SystemExit(1)
        print(f"Wissen aktuell: {versions[0]['version']}, {len(rows)} Eintraege")
        return
    refresh_guides()
    if not versions or versions[0]["digest"] != content:
        if options.amend and versions:
            versions.pop(0)
            previous = load(PACK / "knowledge-1.json.gz")
        else:
            for older, newer in (("knowledge-2.json.gz", "knowledge-1.json.gz"), ("knowledge-1.json.gz", "knowledge.json.gz")):
                if (PACK / newer).is_file():
                    shutil.copyfile(PACK / newer, PACK / older)
            previous = current
        before = {row["id"]: row for row in previous["entries"]} if previous else {}
        now = {row["id"]: row for row in rows}
        today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y.%m.%d")
        versions.insert(0, {"version": f"{today}-{content[:8]}", "digest": content, "date": today.replace(".", "-"), "entries": len(rows),
                            "added": len(now.keys() - before.keys()), "removed": len(before.keys() - now.keys()),
                            "changed": sum(before[key] != now[key] for key in now.keys() & before.keys()), "stale": sum(row["stale"] for row in rows if row["kind"] == "feature")})
    meta = {key: versions[0][key] for key in ("version", "digest", "date", "added", "changed", "removed")}
    PACK.mkdir(parents=True, exist_ok=True)
    (PACK / "knowledge.json.gz").write_bytes(pack(rows, meta))
    for name in ("knowledge-1.json.gz", "knowledge-2.json.gz"):
        if not (PACK / name).is_file():  # Das Startpaket erwartet immer dieselben Dateien.
            (PACK / name).write_bytes(pack([], {"version": "", "digest": "", "date": "", "added": 0, "changed": 0, "removed": 0}))
    shutil.rmtree(OUT / "cloudtix", ignore_errors=True)
    for path, text in files.items():
        (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / path).write_text(text, encoding="utf-8")
    log.write_text(json.dumps(versions[:100], indent=1) + "\n")
    (OUT / "CLOUDTIX_KNOWLEDGE.md").write_text(index(files, meta, versions, rows), encoding="utf-8")
    print(f"{meta['version']}: {len(rows)} Eintraege, {len(files)} Dateien, Paket {(PACK / 'knowledge.json.gz').stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
