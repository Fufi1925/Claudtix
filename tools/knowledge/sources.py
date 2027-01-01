"""Liest bestaetigte Fakten aus dem Repository. Nur Standardbibliothek."""
import ast
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
DASH = ROOT / "dashboard"
PAGES = DASH / "app/dashboard/guild/[guildId]"
QUOTED = r'"((?:[^"\\\n]|\\.)*)"'
GERMAN = re.compile(r"[äöüßÄÖÜ]|\b(?:der|die|das|und|oder|nicht|kein\w*|ist|sind|wird|werden|wähl\w*|kanal|kanäle|rolle\w*|nachricht\w*|mitglied\w*|für|mit|ohne|beim?|von|zum?|auf|aus|ein\w*|dein\w*|speichern|löschen|öffnen)\b", re.I)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


GERMAN_FOR = {}


def digest(paths):
    """Fingerabdruck der Quelldateien; Zeilenenden zaehlen nicht."""
    value = hashlib.sha256()
    for path in sorted(set(paths)):
        file = ROOT / path
        value.update(path.encode())
        value.update(file.read_bytes().replace(b"\r\n", b"\n") if file.is_file() else b"-")
    return value.hexdigest()[:16]


def unquote(value):
    try:
        value = json.loads('"' + value.replace("\n", " ") + '"')
    except ValueError:
        pass
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def navigation():
    """Name, Gruppe und Suchbegriffe jedes Bereichs aus der echten Seitenleiste."""
    result, group = {}, ""
    for line in read("dashboard/lib/workspace-navigation-items.ts").splitlines():
        head = re.match(r'\s{4}\{ name: "([^"]+)", icon: \w+,(?: description: "[^"]*",)? items: \[', line)
        if head:
            group = head[1]
        item = re.search(r'name: ?"([^"]+)", ?href: ?`\$\{root\}/?([a-z0-9/-]*)`', line)
        if item:
            words = re.search(r'keywords: "([^"]*)"', line)
            result[item[2]] = {"name": item[1], "group": group if line.startswith("      ") else "",
                               "keywords": words[1].split() if words else [], "conditional": "access." in line}
        elif re.search(r'name: "Übersicht", href: root', line):
            result[""] = {"name": "Übersicht", "group": "", "keywords": [], "conditional": False}
        if line.strip() == "] },":
            group = ""
    # In der Seitenleiste zaehlt der Bereich. Seltene Seiten stehen unter „Mehr“.
    areas = re.findall(r'name: "([^"]+)",\s+groups: \[([^\]]*)\],\s+featured: \[([^\]]*)\]', read("dashboard/lib/workspace-navigation-areas.ts"))
    for route, item in result.items():
        for name, groups, featured in areas:
            if f'"{route}"' in featured:
                item["group"] = name
                break
            if item["group"] and f'"{item["group"]}"' in groups:
                item["group"] = f"{name} → Mehr"
                break
    # Die Website zeigt manche Namen uebersetzt an; hier zaehlt, was Nutzer sehen.
    shown = json.loads(read("knowledge/_data/navigation.json")) if (ROOT / "knowledge/_data/navigation.json").is_file() else {}
    for route, item in result.items():
        visible = shown.get(route, {})
        item["code"], item["name_en"] = item["name"], visible.get("en", "")
        item["name"] = visible.get("de") or item["name"]
    return result


def visible_names(nav):
    """Ersetzt Bezeichnungen aus dem Code durch die sichtbaren Namen."""
    rules = [(f"{item['group']} → {item['code']}", f"{item['group']} → {item['name']}") for item in nav.values() if item["group"] and item["code"] != item["name"]]
    rules.sort(key=lambda rule: len(rule[0]), reverse=True)

    def apply(value):
        for old, new in rules:
            value = re.sub(re.escape(old) + r"(?![\w-])", new, value)
        return value
    return apply


def tab_details():
    text = read("dashboard/lib/dashboard-tab-details.ts")
    start = text.index("GUILD_TAB_DETAILS")
    end = text.index("\n};", start)
    rows = {}
    for key, body in re.findall(r'"([a-z0-9/-]*)":\s*\[(.*?)\]', text[start:end], re.S):
        values = [unquote(part) for part in re.findall(QUOTED, body)]
        if len(values) >= 2:
            rows[key] = values
    return rows


def translations():
    """Deutsche Beschriftung -> englische Beschriftung, wie die Website sie zeigt."""
    pairs = {}
    for de, en in json.loads(read("locales/phrases.json")):
        pairs.setdefault(de, en)
    # Ältere Ausgangstexte im Code stehen mit ihrer englischen Fassung hier.
    for source, en, de in json.loads(read("locales/website.json")):
        if source != en:
            pairs.setdefault(source, en)
        pairs.setdefault(de, en)
    for de, _, en in re.findall(r'\["([^"]+)", "([^"]+)", "([^"]+)"\]', read("dashboard/lib/i18n/navigation.ts")):
        pairs[de] = en
    return pairs


def imports(path):
    found = []
    for target in re.findall(r'from "((?:@/|\./)[^"]+)"', path.read_text(encoding="utf-8")) + \
            re.findall(r'import\("((?:@/|\./)[^"]+)"\)', path.read_text(encoding="utf-8")):
        base = DASH / target[2:] if target.startswith("@/") else path.parent / target
        file = next((base.with_name(base.name + ext) for ext in (".tsx", ".ts") if base.with_name(base.name + ext).is_file()), None)
        if file and "components/dashboard" in file.as_posix():
            found.append(file.resolve())
    return found


def page_components():
    """Komponenten je Seite; was auf vielen Seiten steckt, beschreibt kein einzelnes Modul."""
    pages, uses, direct = {}, {}, {}
    for page in sorted(PAGES.rglob("page.tsx")):
        key = page.parent.relative_to(PAGES).as_posix()
        key = "" if key == "." else key
        seen, queue = [], [(page, 0)]
        direct[key] = set(imports(page))
        while queue:
            file, depth = queue.pop(0)
            for child in imports(file):
                if child not in seen and depth < 3:
                    seen.append(child)
                    queue.append((child, depth + 1))
        pages[key] = [page.resolve()] + seen
        for file in seen:
            uses[file] = uses.get(file, 0) + 1
    return {key: [file.relative_to(ROOT).as_posix() for file in files
                  if file.stem not in COMMON and (uses.get(file, 1) <= 3 or file.stem in SHARED or file in direct[key])] for key, files in pages.items()}


# Sammeldateien: hier zaehlt nur der Abschnitt der Komponente, die die Seite einbindet.
SHARED = {"extras-panels", "team-tool-panel", "operations-workspace", "voice-panels"}
COMMON = {"dashboard-page-header", "moderation-design", "log-umgezogen", "save-bar", "dashboard-confirmation"}


def shared_section(path, page_key):
    """Ausschnitt einer Sammeldatei fuer genau diese Seite."""
    text = read(path)
    page = (PAGES / page_key / "page.tsx").read_text(encoding="utf-8")
    names = re.findall(r"import \{([^}]+)\} from \"@/components/dashboard/" + Path(path).stem, page)
    wanted = [name.strip() for name in ",".join(names).split(",") if name.strip()]
    chunks = re.split(r"(?m)^(?=export (?:default )?function )", text)
    found = [chunk for chunk in chunks if any(re.match(r"export (?:default )?function " + name + r"\b", chunk) for name in wanted)]
    return "\n".join(found) if found and len(chunks) > 3 else text


def ui_strings(path, english, page_key=""):
    """Sichtbare Texte eines Dashboard-Bausteins als (deutsch, englisch)."""
    text = shared_section(path, page_key) if Path(path).stem in SHARED else read(path)
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S)
    text = re.sub(r"(?m)^\s*//.*$", "", text)
    found = {}

    def add(position, de, en=""):
        de, en = unquote(de), unquote(en)
        if de not in english and de in GERMAN_FOR.setdefault(id(english), {value: key for key, value in english.items()}):
            # Englische Beschriftungen zeigt die deutsche Website uebersetzt an.
            en, de = de, GERMAN_FOR[id(english)][de]
        if (len(de) < 3 or len(de) > 420 or not re.search(r"[A-Za-zÄÖÜäöü]{3}", de)
                or re.search(r"[{}<>=;]|=>|\$\{|https?://|^[a-z0-9_./:-]+$|\b(?:px|rem|flex|grid|text-|bg-|rounded)\b", de)
                or "bot offline" in de.lower() or "startdatei" in de.lower() or SENSITIVE.search(de)):
            return
        if de not in found:
            found[de] = (position, en or english.get(de, ""))

    single = r"'((?:[^'\\\n]|\\.)*)'"
    escape = lambda value: value.replace('"', '\\"')
    for m in re.finditer(r"\b(?:t|tr|copy|text|l|L|say)\(\s*" + QUOTED + r",\s*" + QUOTED + r"\s*\)", text):
        add(m.start(), m[1], m[2])
    for m in re.finditer(r"\b(?:t|tr|copy|text)\(\s*" + single + r",\s*" + single + r"\s*\)", text):
        add(m.start(), escape(m[1]), escape(m[2]))
    for m in re.finditer(r"\b(?:english|en|isEnglish) \? " + QUOTED + r" : " + QUOTED, text):
        add(m.start(), m[2], m[1])
    for m in re.finditer(r"\bde:\s*" + QUOTED + r",\s*en:\s*" + QUOTED, text):
        add(m.start(), m[1], m[2])
    for m in re.finditer(r"\b(?:label|title|placeholder|description|hint|name|text|help|note|heading|subtitle|detail|empty|desc|aria-label|confirmLabel|message)\s*[=:]\s*\{?" + QUOTED, text):
        if GERMAN.search(m[1]) or m[1] in english:
            add(m.start(), m[1])
    for m in re.finditer(r">\s*([A-ZÄÖÜ0-9„][^<>{}]{2,400}?)\s*<", text):
        if GERMAN.search(m[1]) or unquote(m[1]) in english:
            add(m.start(), m[1])
    for m in re.finditer(r"(?:toast\.(?:error|success|message)|setError|Error)\(\s*" + QUOTED, text):
        add(m.start(), m[1])
    shown = displayed()
    return list(dict.fromkeys((shown.get(de, de), en) for de, (_, en) in sorted(found.items(), key=lambda item: item[1][0])))


def displayed():
    """Ausgangstext im Code -> deutscher Text, den die Website daraus macht."""
    return {source: de for source, _, de in json.loads(read("locales/website.json"))}


SENSITIVE = re.compile(r"infynix|aiven|\btoken|secret|schlüssel|totp|assertion|signatur|louckup|firewall|API[_ ]KEY|internal|env|OWNER_IDS|sqlite|postgres|traceback", re.I)


def http_errors():
    """Fehlermeldungen der Schnittstelle, die ein Nutzer im Dashboard sehen kann."""
    rows = {}
    for path in sorted((ROOT / "bot/api/routes").glob("*.py")):
        if path.stem in {"firewall", "owner_louckup", "admin", "diagnose", "bot_ban", "broadcast", "support_operations", "access",
                         "tester", "dashboard_settings", "pingreactions", "cookies", "music_bots"}:
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if not (isinstance(node, ast.Call) and getattr(node.func, "id", "") == "HTTPException"):
                continue
            status = next((k.value for k in node.keywords if k.arg == "status_code"), node.args[0] if node.args else None)
            detail = next((k.value for k in node.keywords if k.arg == "detail"), node.args[1] if len(node.args) > 1 else None)
            if not isinstance(status, ast.Constant) or detail is None:
                continue
            if isinstance(detail, ast.JoinedStr):
                message = "".join(str(part.value) if isinstance(part, ast.Constant) else "…" for part in detail.values)
            elif isinstance(detail, ast.Constant) and isinstance(detail.value, str):
                message = detail.value
            else:
                continue
            message = re.sub(r"\s+", " ", message).strip()
            if len(message) < 6 or " " not in message or SENSITIVE.search(message) or message.strip("… ") == "":
                continue
            rows.setdefault(path.stem, {}).setdefault(message, int(status.value))
    return rows


FAILURE = re.compile(r"\b(?:not|cannot|can't|couldn't|unable|missing|failed|lack|unavailable|invalid|already|no longer|reached|nicht|kein\w*|fehl\w*|bereits|erreicht|ungültig\w*|gelöscht|deaktiviert|abgelaufen)\b", re.I)


def bot_messages(path):
    """Hinweise und Fehler, die der Bot in Discord anzeigt."""
    found = []
    for node in ast.walk(ast.parse(read(path))):
        if not isinstance(node, ast.Call):
            continue
        name = getattr(node.func, "attr", getattr(node.func, "id", ""))
        if name not in {"notice", "Panel", "ticket_reply", "send_message", "reply", "send", "notify", "ticket_tr", "tr", "text", "CV2"}:
            continue
        for part in node.args:
            if isinstance(part, ast.JoinedStr):
                value = "".join(str(item.value) if isinstance(item, ast.Constant) else "…" for item in part.values)
            elif isinstance(part, ast.Constant) and isinstance(part.value, str):
                value = part.value
            else:
                continue
            value = re.sub(r"\s+", " ", re.sub(r"[*_`#]+", "", value)).strip("… ")
            if 18 <= len(value) <= 300 and value.count(" ") >= 3 and value not in found and FAILURE.search(value) and not SENSITIVE.search(value):
                found.append(value)
    return found


def routes():
    """Aufgaben der Schnittstelle je Bereich, ohne interne Adressen."""
    rows = {}
    for path in sorted((ROOT / "bot/api/routes").glob("*.py")):
        if path.stem in {"firewall", "owner_louckup", "admin", "bot_ban", "access", "dashboard_settings", "support_operations"}:
            continue
        for method, title in re.findall(r"@router\.(get|post|put|patch|delete)\([^)]*?summary=\"([^\"]+)\"", path.read_text(encoding="utf-8"), re.S):
            if not SENSITIVE.search(title):
                rows.setdefault(path.stem, []).append((method, title))
    return rows


# Discord-Aufruf im Code -> Berechtigung, die Discord dafuer verlangt.
ACTIONS = (
    (r"\.(?:add|remove)_roles\(|\.create_role\(|role\.(?:edit|delete)\(", "manage_roles"),
    (r"\.create_(?:text_channel|voice_channel|category|stage_channel)\w*\(|channel\.(?:edit|delete)\(|\.set_permissions\(", "manage_channels"),
    (r"\.ban\(|\.unban\(", "ban_members"), (r"\.kick\(", "kick_members"),
    (r"\.timeout\(|timed_out_until", "moderate_members"), (r"\.purge\(|delete_messages\(|message\.delete\(", "manage_messages"),
    (r"create_webhook\(|\.webhooks\(", "manage_webhooks"), (r"\.audit_logs\(", "view_audit_log"),
    (r"edit\([^)]*nick\s*=", "manage_nicknames"), (r"\b(?:member|user|person|author)\.move_to\(", "move_members"),
    (r"(?:channel|voice)\.connect\(", "connect"), (r"\.add_reaction\(", "add_reactions"),
    (r"\.invites\(", "manage_guild"), (r"guild\.edit\(", "manage_guild"),
)


def needed_permissions(files):
    text = "\n".join(read(path) for path in files if (ROOT / path).is_file())
    found = ["view_channel", "send_messages", "embed_links"] if re.search(r"\.send\(", text) else []
    return found + [name for pattern, name in ACTIONS if re.search(pattern, text)]


INTERNAL = re.compile(r"OWNER_IDS|Infynix|Aiven|Hosting-Variablen|Betreiber hinterlegt|\b[A-Z]{3,}_[A-Z_]{3,}\b|bot/utils/|Owner-Louckup")


def public_text(text):
    """Betreiberangaben gehoeren nicht in Antworten an Nutzer."""
    lines = []
    for line in text.split("\n"):
        if INTERNAL.search(line):
            line = " ".join(part for part in re.split(r"(?<=[.!?]) ", line) if not INTERNAL.search(part))
        lines.append(line)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def doc_sections(path):
    """Ueberschriften und Text einer Anleitung, ohne Bilder und Betreiberteile."""
    text = re.sub(r"<p align.*?</p>|<table>.*?</table>", "", read(path), flags=re.S)
    parts = re.split(r"(?m)^(#{1,3}) (.+)$", text)
    sections, chapter = [], ""
    for level, heading, body in zip(parts[1::3], parts[2::3], parts[3::3]):
        if level == "#":
            chapter = heading.strip()
        body = re.sub(r"\n{3,}", "\n\n", body).strip()
        body = public_text(body)
        body = re.sub(r"\]\((?!https?://)[^)]*\)", "]", body)
        if body and not re.search(r"für (?:betreiber|das team)|schlüssel nicht erkannt|für häufig wechselnde", heading, re.I):
            sections.append((chapter, heading.strip(), body))
    return sections
