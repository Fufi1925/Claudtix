#!/usr/bin/env python3
"""Zentrale Werkzeuge für die Übersetzungen von Bot und Website.

    python tools/localization.py build     Auslieferungsdateien neu erzeugen
    python tools/localization.py check     Alles prüfen, Fehler beenden mit 1
    python tools/localization.py files     Nur Sprachdateien prüfen, ohne Node.js
    python tools/localization.py missing   Texte ohne Übersetzung auflisten

Gepflegt werden nur die Dateien unter ``locales/``. Regeln: LOCALIZATION.md.
Es wird kein Übersetzungsdienst aufgerufen.
"""
from __future__ import annotations

import ast
import collections
import functools
import html
from itertools import product
import json
from pathlib import Path
import re
import runpy
import subprocess
import sys
import types

ROOT = Path(__file__).resolve().parents[1]
LOCALES = ROOT / "locales"
BOT_PACK = ROOT / "bot/utils/guild_translations.json"
WEB_PACK = ROOT / "dashboard/lib/i18n/website-copy.json"
DM_COPY = ROOT / "bot/utils/dm_translations.json"

SLOT = re.compile(r"\{[^{}\s]*\}")
LANGUAGE_TEST = re.compile(r"\b(lang|language|german|locale|de|is_de|sprache|LANG)\b")
PAIR_CALLS = {"tr", "text", "t", "label", "say", "both", "SettingError", "StyleError"}
# Interne Aufrufe zeigen ihre Texte nie an.
INTERNAL_CALL = re.compile(
    r"(router|app)\.|APIRouter|re\.|print$|(log|logger|LOG|logging|_log|self\.log)\.|os\.(getenv|environ)"
    r"|(get|set|has)attr$|\w*\.?(execute|executemany|executescript|fetchone|fetchall)$"
)
PROMPT_NAME = re.compile("PROMPT|SYSTEM|INSTRUCT|KNOWLEDGE|TOOLS|SCHEMA")
# KI-Anweisungen, Werkzeugbeschreibungen und Entwicklerprüfungen sind keine Oberfläche.
INTERNAL_FILES = re.compile(
    r"ai_server_plan|claudex_knowledge|cloudy_knowledge|slash_sync|self_test|sync_emojis|db_open|support_ai"
    r"|cloudy_intents|cloudy_dialogue|/mcp/|emoji-search|announcements|link-preview|public-seo|legal-content|lib/brand"
)
SQL = re.compile(
    r"= ?\?|IS NOT NULL|IS NULL\b|BOOLEAN DEFAULT|^BEGIN |^(WHERE|AND|ORDER BY|SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|PRAGMA|DROP|WITH|UNION) "
    r"|VALUES ?\(|(TEXT|INTEGER|REAL)( NOT NULL)? (DEFAULT|PRIMARY)|COLLATE NOCASE"
)
MARKUP = re.compile(
    r"(?:@/|className|=>|function\(|\b(?:px|py|mt|mb|bg|text|border|flex|grid|rounded|inline|absolute|h|w|gap|min|max|dark|focus)-"
    r"|\d+px|rgba?\(|var\(|calc\(|@keyframes|<svg|\[data-|\[href|\[aria-)|^(?:ct-|cloudtix-|data-|--|[MmLl] ?-?\d|/|https?:|\.)"
)
GERMAN = re.compile(
    r"[äöüÄÖÜß]|\b(der|die|das|den|dem|ein|eine|einen|und|oder|ist|sind|wird|werden|mit|für|von|zum|zur|auf|aus|nicht|kein|keine"
    r"|wenn|noch|kann|muss|haben|hat|bitte|hier|dein|deine|jetzt|auch|nur|wie|bis|Mitglied|Kanal|Rolle|Nachricht|Einstellungen|Nutzer)\b"
)
ENGLISH = re.compile(
    r"\b(the|is|are|you|your|to|of|for|this|that|and|or|with|not|was|has|have|be|can|by|from|please|members|channel|role|settings|user)\b",
    re.I,
)
FORMAL = re.compile(
    r"\b(Ihnen|Ihrem|Ihren|Ihres|Ihrer)\b|\b(Möchten|Können|Wollen|Haben|Sind|Wenn|dass|ob|bevor|damit|sobald|falls) Sie\b"
    r"|\b(Wählen|Geben|Klicken|Prüfen|Versuchen|Verwenden|Warten|Öffnen|Speichern|Aktivieren|Senden|Stellen|Bestätigen|Melden|Laden|Fügen|Erstellen|Legen) Sie\b"
)
# Begriff im deutschen Text -> festgelegter Begriff, siehe LOCALIZATION.md.
FORBIDDEN_DE = {
    r"\bGilden?\b": "Server", r"\bBenutzern?\b": "Nutzer", r"\bKn(opf|öpfen?|opfes)\b": "Button",
    r"\bMitglied links\b": "Mitglied hat den Server verlassen", r"\bWhitelist\b": "Ausnahmeliste",
    r"\bgepostet\b": "gesendet", r"\b(Oskar|University)[- ]Bot\b": "CloudTIX",
}
FORBIDDEN_EN = {
    r"\bguilds?\b": "server", r"\bwhitelist(ed)?\b": "exception list", r"\bblacklist(ed)?\b": "blocklist",
    r"\bsaved successful\b": "saved", r"\bcanceled\b": "cancelled", r"\b(Oskar|University)[- ]Bot\b": "CloudTIX",
}
DECORATION = re.compile(r"^\s*(?:#{1,3}\s+|-#\s+|>\s+)?(?:(?:<a?:\w+:\d+>|[^\w\s*`<])\s*)?(?:\*\*)?")
# Technische Namen, die der Terminologie nicht folgen: Discord-Berechtigungen der Anmeldung.
TECHNICAL = re.compile(r"\bguilds\.(join|members\.read)\b|\bidentify (and|und) guilds\b|/log ignore[^.]*")
# Paare im Code mit unterschiedlich vielen Einsetzungen, zum Beispiel wegen der Mehrzahl.
UNEVEN_SLOTS = {"{0} übersprungen — {1} fehlt", "{0}: {1}: {2}", "Abschlussquote", "{1} Treffer", "circle(0px at {1}px {2}px)"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, rows):
    """Eine Zeile je Eintrag hält Änderungen im Git-Vergleich lesbar."""
    path.write_text("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n", encoding="utf-8")


def sources():
    return {name: read(LOCALES / f"{name}.json") for name in ("phrases", "patterns", "messages", "website")}


def norm(value):
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def slots(value):
    return sorted(set(SLOT.findall(value)))


# ── Auslieferung ──────────────────────────────────────────────────
def bundles(data):
    bot = [*data["messages"], *data["website"], *([de, en, de] for de, en in data["phrases"])]
    # Zweisprachige Texte aus dem Bot-Code folgen der Serversprache. Im Katalog
    # lassen sie sich auch für Direktnachrichten in die Sprache des Nutzers übersetzen.
    known = {norm(text) for row in bot for text in row} | {norm(row[lang]) for row in read(DM_COPY) for lang in ("de", "en")}
    _, pairs = bot_copy()
    for de, en in sorted({(de, en) for rel, de, en in pairs if rel.startswith("bot/")}):
        if slots(de) == slots(en) and not (norm(de) in known or norm(en) in known) and len(norm(SLOT.sub("", de))) > 3:
            bot.append([en, en, de])
    web = {"phrases": data["phrases"], "patterns": data["patterns"], "messages": data["website"]}
    compact = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"
    return {BOT_PACK: compact(bot), WEB_PACK: compact(web)}


def build():
    for path, content in bundles(sources()).items():
        path.write_text(content, encoding="utf-8")
        print(f"{path.relative_to(ROOT)}: {len(content) // 1024} KiB")


# ── Texte im Quellcode finden ─────────────────────────────────────
def literal(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    if isinstance(node, ast.JoinedStr):
        out, index = "", 0
        for part in node.values:
            if isinstance(part, ast.Constant):
                out += str(part.value)
            else:
                out += "{" + str(index) + "}"
                index += 1
        return out
    return None


def literal_choices(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return [node.value]
    if isinstance(node, ast.IfExp):
        left, right = literal_choices(node.body), literal_choices(node.orelse)
        if left and right:
            return left + right
    return []


def conditional_frames(node):
    """Feste Auswahlwerte ausschreiben, Namen und IDs bleiben Platzhalter."""
    choices, index, expanded = [], 0, False
    for part in node.values:
        if isinstance(part, ast.Constant):
            choices.append([str(part.value)])
        else:
            fixed = literal_choices(part.value)
            choices.append(fixed or ["{" + str(index) + "}"])
            expanded |= bool(fixed)
            index += 1
    count = functools.reduce(lambda total, options: total * len(options), choices, 1)
    return ["".join(parts) for parts in product(*choices)] if expanded and count <= 16 else []


def python_copy(text, rel):
    """(einzelne Texte, zweisprachige Paare) einer Python-Datei."""
    tree = ast.parse(text)
    paired, pairs, found = set(), [], []

    def pair(left, right, german_first=None):
        for side in (left, right):
            paired.update(id(child) for child in ast.walk(side))
        a, b = literal(left), literal(right)
        if a and b and " " in a + b:
            pairs.append((a, b) if german_first or german_first is None and looks_german(a) >= looks_german(b) else (b, a))

    for node in ast.walk(tree):
        if isinstance(node, ast.IfExp) and LANGUAGE_TEST.search(ast.unparse(node.test)):
            pair(node.body, node.orelse)
        elif isinstance(node, ast.Dict):
            keys = {key.value: value for key, value in zip(node.keys, node.values) if isinstance(key, ast.Constant)}
            if "de" in keys and "en" in keys:
                pair(keys["de"], keys["en"], True)
        elif isinstance(node, ast.Call) and ast.unparse(node.func).split(".")[-1] in PAIR_CALLS and len(node.args) >= 2:
            left, right = node.args[-2:]
            if all(literal(side) is not None or isinstance(side, (ast.IfExp, ast.Call, ast.BinOp)) for side in (left, right)):
                pair(left, right)
        elif isinstance(node, ast.If):
            test = ast.unparse(node.test)
            if LANGUAGE_TEST.search(test) and len(test) < 60:
                paired.update(id(child) for child in ast.walk(node))

    def walk(node, prompt):
        if id(node) in paired:
            return
        value = literal(node)
        if value is not None:
            if not prompt:
                found.append(value)
            if isinstance(node, ast.JoinedStr):
                if not prompt:
                    found.extend(conditional_frames(node))
                for part in node.values:
                    if isinstance(part, ast.FormattedValue):
                        walk(part.value, prompt)
            return
        if isinstance(node, ast.Call) and INTERNAL_CALL.match(ast.unparse(node.func)):
            return
        if isinstance(node, ast.Expr) and literal(node.value) is not None:
            return  # Docstring
        if isinstance(node, ast.keyword) and node.arg == "custom_id":
            return
        prompt = prompt or isinstance(node, ast.Assign) and bool(PROMPT_NAME.search(ast.unparse(node.targets[0])))
        for child in ast.iter_child_nodes(node):
            walk(child, prompt)

    walk(tree, False)
    return found, pairs


def looks_german(value):
    return len(GERMAN.findall(value)) - len(ENGLISH.findall(value))


SENTENCE = re.compile(r"[A-Za-zÄÖÜäöüß]{2,}[ \n][A-Za-zÄÖÜäöüß{]")


def visible(value, website):
    if not 2 <= len(value) <= 4000 or not re.search(r"[A-Za-zÄÖÜäöüß]{2}", value) or SQL.search(value):
        return False
    if re.match(r"^\s*(?:You are (?:CloudTIX|Cloudy|the strictly|a helpful|a friendly)|Du bist (?:der |die |ein )|Return (?:only )?JSON|Erlaubte Operationen:)", value):
        return False
    if re.search(r"^Universitätsbot$|Bearer |sk-[A-Za-z0-9]{20}|gh[pousr]_[A-Za-z0-9]|(?:postgres(?:ql)?|mysql|redis)://", value):
        return False
    if website:
        return not MARKUP.search(value) and bool(
            re.search(r"[a-zäöü] [A-Za-zÄÖÜ{]", value) or re.search("[äöüÄÖÜß]", value)
            or re.match("^(?:[A-ZÄÖÜ][a-zäöüß]+|[A-Z]{2,}(?=-))(?:-[A-ZÄÖÜa-zäöüß]+)*[.!?…:]?$", value))
    short_frame = re.search(r"\{\d+\}", value) and re.search(r"[A-Za-zÄÖÜäöüß]{3,}\s*[:!?](?:\*\*)?(?:\s|$)", value)
    return bool(SENTENCE.search(value) or re.search("[äöüÄÖÜß]", value) or short_frame)


@functools.lru_cache(maxsize=1)
def bot_copy():
    """Texte und Paare aus dem Bot, ohne Node.js und weitere Pakete."""
    texts, pairs = collections.defaultdict(set), []
    for folder in ("cogs", "utils", "api/routes"):
        for path in sorted((ROOT / "bot" / folder).rglob("*.py")):
            rel = path.relative_to(ROOT).as_posix()
            if INTERNAL_FILES.search(rel):
                continue
            found, own = python_copy(path.read_text(encoding="utf-8"), rel)
            pairs += [(rel, *row) for row in own]
            for value in found:
                if visible(value, False):
                    texts[value].add(rel)
    return texts, pairs


@functools.lru_cache(maxsize=1)
def source_copy():
    """Text -> Dateien, und alle zweisprachig im Code stehenden Paare."""
    found, own = bot_copy()
    texts, pairs = collections.defaultdict(set, {text: set(files) for text, files in found.items()}), list(own)
    data = json.loads(subprocess.check_output(["node", str(ROOT / "tools/localization_extract.cjs")], cwd=ROOT))
    for value, rel, kind in data["out"]:
        # Text direkt im Markup ist immer sichtbar, auch kurze Satzteile wie "· seit".
        shown = re.search(r"[A-Za-zÄÖÜäöüß]{2}", value) if kind == "jsx" else visible(norm(value), True)
        if not INTERNAL_FILES.search("/" + rel) and shown:
            texts[norm(value)].add("dashboard/" + rel)
    for rel, left, right, *unsure in data["pairs"]:
        # Listen wie ["Von", "Bis"] sind zwei Texte derselben Sprache, kein Paar.
        scores = looks_german(left), looks_german(right)
        if scores[0] > 0 < scores[1] or unsure and unsure[0] and (scores[0] == scores[1] or scores[1] > 0):
            for value in (left, right):
                if visible(norm(value), True):
                    texts[norm(value)].add("dashboard/" + rel)
            if unsure and unsure[0]:
                continue
        if " " in left + right:
            pairs.append(("dashboard/" + rel, *((left, right) if looks_german(left) >= looks_german(right) else (right, left))))
    return texts, pairs


def bot_translate():
    """Die Übersetzung des Bots laden, ohne discord.py zu benötigen."""
    package = types.ModuleType("utils")
    package.guild_locale = types.SimpleNamespace(language=lambda guild=None: "en")
    previous = sys.modules.get("utils")
    sys.modules["utils"] = package
    try:
        return runpy.run_path(str(ROOT / "bot/utils/guild_i18n.py"))["translate"]
    finally:
        sys.modules.pop("utils") if previous is None else sys.modules.__setitem__("utils", previous)


def missing(data):
    """Sichtbare Texte, die weder übersetzt noch bewusst ausgenommen sind."""
    known = {norm(text) for name in ("messages", "website", "phrases", "patterns") for row in data[name] for text in row}
    known |= {norm(row[lang]) for row in read(DM_COPY) for lang in ("de", "en")}
    texts, pairs = source_copy()
    # Die Website kennt weder den Bot-Katalog noch Paare aus anderen Komponenten.
    website = {norm(text) for name in ("website", "phrases", "patterns") for row in data[name] for text in row}
    website_folded = {value.casefold() for value in website}
    known |= {norm(text) for rel, de, en in pairs if rel.startswith("bot/") for text in (de, en)}
    folded = {value.casefold() for value in known}
    ignored = {norm(value) for value in read(LOCALES / "ignore.json")}
    translate = bot_translate()
    result = {}
    for value, files in sorted(texts.items()):
        key = norm(value)
        if key not in ignored and any(rel.startswith("dashboard/") for rel in files):
            if key not in website and key.casefold() not in website_folded:
                result[value] = sorted(files)
            continue
        if key in known or key in ignored or key.casefold() in folded:
            continue
        # Symbole und Fettschrift vor dem Text gehören nicht zum Schlüssel. Treffer
        # über eine Vorlage wie "Delete {0}" zählen nicht, sie ergeben Mischtexte.
        bare = norm(DECORATION.sub("", value).removesuffix("**"))
        if bare in known or bare in ignored:
            continue
        if SLOT.search(value) and translate(value, "de") != translate(value, "en"):
            continue
        result[value] = sorted(files)
    return result


# ── Prüfungen ─────────────────────────────────────────────────────
def check_data(data, dm):
    """Alle Regeln, die allein an den Sprachdateien prüfbar sind."""
    errors = []
    def fail(name, text, why):
        errors.append(f"{name}: {why}: {text[:110]!r}")
    for name, width in (("phrases", 2), ("patterns", 2), ("messages", 3), ("website", 3)):
        seen = set()
        for row in data[name]:
            if not isinstance(row, list) or len(row) != width or not all(isinstance(text, str) for text in row):
                fail(name, str(row), "ungültiger Eintrag")
                continue
            source, en, de = row if width == 3 else (row[0], row[1], row[0])
            if not en.strip() or not de.strip() or not source.strip():
                fail(name, source, "leere Übersetzung")
            if not slots(source) == slots(en) == slots(de):
                fail(name, source, "Platzhalter unterscheiden sich")
            if en.count("**") % 2 != de.count("**") % 2:
                fail(name, source, "Fettschrift ist nur in einer Sprache geschlossen")
            if norm(source) in seen:
                fail(name, source, "doppelter Schlüssel")
            seen.add(norm(source))
            check_words(fail, name, en, de)
    own = {norm(row[0]): row for name in ("messages", "website") for row in data[name] if len(row) == 3}
    for source, row in own.items():
        other = own.get(norm(row[2]))
        if other and norm(row[1]) == source != norm(row[2]) and norm(other[1]) == norm(row[2]) and norm(other[2]) == source:
            fail("locales", row[0], "Deutsch und Englisch vertauscht")
    for row in dm:
        if set(row) - {"de", "en", "localized"} or not row.get("de") or not row.get("en"):
            fail("dm", str(row), "ungültiger oder leerer Eintrag")
        elif slots(row["de"]) != slots(row["en"]):
            fail("dm", row["en"], "Platzhalter unterscheiden sich")
        else:
            check_words(fail, "dm", row["en"], row["de"])
    return errors


CODE = re.compile(r"`[^`]*`|```.*?```|https?://\S+|„[^“]*“|“[^”]*”|\"[^\"]*\"|'[^']{2,}'|\*\*[^*]*\*\*", re.S)


def check_words(fail, name, en, de):
    de_plain, en_plain = (CODE.sub(" ", TECHNICAL.sub(" ", text)) for text in (de, en))
    if FORMAL.search(de_plain):
        fail(name, de, "förmliche Anrede statt Du")
    for pattern, wanted in FORBIDDEN_DE.items():
        if re.search(pattern, de_plain):
            fail(name, de, f"Begriff laut Terminologie: {wanted}")
    for pattern, wanted in FORBIDDEN_EN.items():
        if re.search(pattern, en_plain, re.I):
            fail(name, en, f"Begriff laut Terminologie: {wanted}")
    if len(de_plain.split()) >= 4 and looks_german(de_plain) <= -3:
        fail(name, de, "englischer Text in der deutschen Spalte")
    if len(en_plain.split()) >= 4 and looks_german(en_plain) >= 3:
        fail(name, en, "deutscher Text in der englischen Spalte")


def check_files(data):
    """Sprachdateien und Auslieferung prüfen. Braucht nur Python."""
    errors = check_data(data, read(DM_COPY))
    for path, content in bundles(data).items():
        if not path.exists() or path.read_text(encoding="utf-8") != content:
            errors.append(f"{path.relative_to(ROOT)}: veraltet, bitte `python tools/localization.py build` ausführen")
    return errors


def check():
    data = sources()
    errors = check_files(data)
    _, pairs = source_copy()
    for rel, de, en in pairs:
        if de not in UNEVEN_SLOTS and len(slots(de)) != len(slots(en)):
            errors.append(f"{rel}: Platzhalter unterscheiden sich: {de[:110]!r}")
        check_words(lambda name, text, why: errors.append(f"{name}: {why}: {text[:110]!r}"), rel, en, de)
    gaps = missing(data)
    errors += [f"{files[0]}: ohne Übersetzung: {text[:110]!r}" for text, files in gaps.items()]
    texts, _ = source_copy()
    print(json.dumps({"Texte im Quellcode": len(texts), "Zweisprachig im Code": len(pairs),
                      **{name: len(rows) for name, rows in data.items()}, "Fehler": len(errors)}, ensure_ascii=False))
    for line in errors[:None if "--all" in sys.argv else 100]:
        print("  - " + line)
    return 1 if errors else 0


def main():
    command = sys.argv[1] if len(sys.argv) > 1 else "check"
    if command == "build":
        build()
    elif command == "missing":
        print(json.dumps(missing(sources()), ensure_ascii=False, indent=1))
    elif command == "files":
        errors = check_files(sources())
        print("\n".join(errors) or "Sprachdateien in Ordnung.")
        raise SystemExit(bool(errors))
    elif command == "check":
        raise SystemExit(check())
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
