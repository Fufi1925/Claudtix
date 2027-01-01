"""Offline translation of bot-authored frames; parameters are never translated.

The input and output may both be English or German. Unknown/user-authored copy
is retained. Compile dynamic patterns lazily, indexed by their first word, and
cache lookups so a large language pack cannot block the Discord gateway.
"""
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
import copy
import json
import re

from utils import guild_locale

PAIRS = [
    ("Server verification", "Server-Verifizierung"),
    ("Please use the button below to verify and access the server.", "Verifiziere dich über den Button unten, um Zugang zum Server zu erhalten."),
    ("Powered by CloudTIX Bot", "Bereitgestellt von CloudTIX Bot"),
    ("Verify", "Verifizieren"),
    ("Preview — button disabled.", "Vorschau — Button deaktiviert."),
    ("Use CAPTCHA instead", "Stattdessen CAPTCHA"),
    ("Verification declined", "Verifizierung abgelehnt"),
    ("Server membership checks", "Prüfung der Servermitgliedschaften"),
    ("Privacy", "Datenschutz"),
    ("Choose your server language and command prefix. Change them here at any time.", "Wähle die Sprache deines Servers und das Befehlspräfix. Du kannst beides hier jederzeit ändern."),
    ("You're verified, {0}!", "Du bist verifiziert, {0}!"),
    ("You received {0} on **{1}**. You can now access the channels available to your roles.", "Du hast {0} auf **{1}** erhalten. Du kannst jetzt die für deine Rollen freigegebenen Kanäle sehen."),
    ("Welcome to **{0}**, {1}!", "Willkommen auf **{0}**, {1}!"),
    ("Your verification is complete and you received {0}. Please read the server rules before getting started.", "Deine Verifizierung ist abgeschlossen und du hast {0} erhalten. Bitte lies zuerst die Serverregeln."),
]
_rows = [[en, en, de] for en, de in PAIRS]
# Erzeugt aus locales/ mit tools/localization.py. Der eigene Eintrag eines
# Quelltexts hat Vorrang vor allgemeinen Rückübersetzungen gleicher Wörter.
_rows += json.loads(Path(__file__).with_name("guild_translations.json").read_text(encoding="utf-8"))
_rows += [[row["en"], row["en"], row["de"]] for row in json.loads(Path(__file__).with_name("dm_translations.json").read_text(encoding="utf-8"))]

_slot = re.compile(r"\{\d+\}")
_exact = {}
_rules = defaultdict(list)
_leading = []


def _first_word(text):
    found = re.search(r"[^\W_]+", text, re.UNICODE)
    return found[0].casefold() if found else ""


def _aligned_lines(rows):
    # Composite status panels join independently translated lines. Include
    # aligned source lines from longer frames without cutting across slots or
    # guessing which user-authored parameter might need translation.
    for original, en, de in rows:
        yield original, en, de
        lines = [part.split("\n") for part in (original, en, de)]
        if len(lines[0]) > 1 and len({len(parts) for parts in lines}) == 1:
            for triple in zip(*lines):
                if triple[0].strip() and len({frozenset(_slot.findall(part)) for part in triple}) == 1:
                    yield triple


for original, en, de in _rows:
    if not _slot.search(original):
        _exact.setdefault(original, (en, de))
for original, en, de in _aligned_lines(_rows):
    for source in dict.fromkeys((original, en, de)):
        if not _slot.search(source):
            _exact.setdefault(source, (en, de))
        else:
            literals = _slot.split(source)
            literal = max(literals, key=len)
            if not re.search(r"\w{2,}", literal):
                continue
            # Vorlagen wie "{0} for {1}" passen sonst auf fast jeden Satz. Sie
            # gelten nur für kurze eingesetzte Werte, nie für ganze Texte.
            weak = sum(map(len, re.findall(r"[^\W\d_]+", "".join(literals)))) < 5
            entry = (source, en, de, literal, weak)
            if literals[0] and _first_word(literals[0]):
                _rules[_first_word(literals[0])].append(entry)
            else:
                _leading.append(entry)
for entries in [*_rules.values(), _leading]:
    entries.sort(key=lambda row: len(row[3]), reverse=True)
del _rows


@lru_cache(maxsize=512)
def _pattern(source):
    parts, seen = [], set()
    capture = ".*?" if "\n" in source else "[^\n]*?"
    for piece in re.split(r"(\{\d+\})", source):
        if _slot.fullmatch(piece):
            key = "p" + piece[1:-1]
            parts.append(f"(?P={key})" if key in seen else f"(?P<{key}>{capture})")
            seen.add(key)
        else:
            parts.append(re.escape(piece))
    return re.compile("^" + "".join(parts) + "$", re.S)


@lru_cache(maxsize=8192)
def translate(value, language="en"):
    if not value or language not in ("en", "de"):
        return value
    index = language == "de"
    if value in _exact:
        return _exact[value][index]
    candidates = [(value, "", "")]
    decorated = re.match(r"^(\s*(?:#{1,3}\s+|-#\s+|>\s+)?(?:(?:<a?:\w+:\d+>|[^\w\s*`<])\s*)?)(.*)$", value, re.S)
    if decorated and decorated[1]:
        candidates.append((decorated[2], decorated[1], ""))
    for body, prefix, suffix in list(candidates):
        if body.startswith("**") and body.endswith("**") and len(body) > 4:
            candidates.append((body[2:-2], prefix + "**", "**" + suffix))
    for body, prefix, suffix in candidates:
        if body in _exact:
            return prefix + _exact[body][index] + suffix
    # A known frame after an icon/Markdown prefix is more precise than a
    # leading-slot rule such as "{0} in {1}". Try all anchored candidates first.
    for leading in (False, True):
        for body, prefix, suffix in candidates:
            for source, en, de, literal, weak in (_leading if leading else _rules.get(_first_word(body), ())):
                if literal not in body:
                    continue
                found = _pattern(source).fullmatch(body)
                if found and not (weak and any(len(part.split()) > 3 for part in found.groups())):
                    target = de if index else en
                    if set(_slot.findall(target)) - set(_slot.findall(source)):
                        continue
                    return prefix + _slot.sub(lambda slot: found.group("p" + slot[0][1:-1]), target) + suffix
    if "\n" in value and not value.lstrip().startswith("```"):
        return "\n".join(translate(line, language) for line in value.split("\n"))
    return value


def text(value, guild_id=None):
    return translate(str(value or ""), guild_locale.language(guild_id))


def banner(url, language):
    if isinstance(url, str) and url.endswith(("/verify-cloudtix-v2.gif", "/verify-cloudtix-de-v2.gif")):
        return url.rsplit("/", 1)[0] + ("/verify-cloudtix-de-v2.gif" if language == "de" else "/verify-cloudtix-v2.gif")
    if isinstance(url, str):
        for kind in ("welcome", "goodbye"):
            if url.endswith((f"/greetings/{kind}-cloudtix-v1.gif", f"/greetings/{kind}-de-cloudtix-v1.gif")):
                return url.rsplit("/", 1)[0] + f"/{kind}{'-de' if language == 'de' else ''}-cloudtix-v1.gif"
    return url


def payload(value, language, protected=frozenset()):
    """Only visible Discord copy changes; IDs, callbacks, URLs/values stay exact."""
    value = copy.deepcopy(value)
    def walk(node, section=""):
        if isinstance(node, list):
            for child in node: walk(child, section)
        elif isinstance(node, dict):
            for key, child in node.items():
                if isinstance(child, str) and child not in protected:
                    if key in ("label", "description") and section == "options" and re.fullmatch(r"\d{15,22}", str(node.get("value", ""))):
                        continue
                    if key in ("content", "title", "description", "label", "placeholder") or (key in ("name", "value", "text") and section in ("fields", "footer")):
                        node[key] = translate(child, language)
                    elif key == "url" and section in ("media", "image", "thumbnail"):
                        node[key] = banner(child, language)
                elif isinstance(child, (dict, list)) and key not in ("allowed_mentions", "author", "user", "member"):
                    walk(child, key if key not in ("data", "components") else section)
    walk(value)
    return value


def protect(view):
    """Collect existing custom-copy markers before Discord serializes a view."""
    values = set()
    if view is None:
        return values
    whole_view = bool(getattr(view, "_university_dm_custom_copy", False))
    for item in (view, *getattr(view, "walk_children", lambda: [])()):
        current, custom = item, whole_view
        while current is not None:
            custom |= bool(getattr(current, "_university_dm_custom_copy", False))
            current = getattr(current, "parent", None)
        if custom:
            for attr in ("content", "label", "placeholder", "description", "title"):
                value = getattr(item, attr, None)
                if isinstance(value, str): values.add(value)
            for option in getattr(item, "options", ()):
                values.update(str(v) for v in (option.label, option.description) if v)
    return values
