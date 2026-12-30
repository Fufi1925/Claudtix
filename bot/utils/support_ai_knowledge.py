"""Hybride Suche im geprueften CloudTIX-Wissen: BM25, Zeichenfolgen und Modulbezug.

Das Wissen liegt als gepacktes Paket neben dem Bot, nicht in der Datenbank. So
belastet es weder Aiven noch den Cache der Datenbankschicht. Der Suchindex
entsteht einmal im Hintergrundthread und wird danach nur gelesen.
"""
from __future__ import annotations

from collections import OrderedDict, defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path
import re
import threading
import unicodedata

PACK = Path(__file__).resolve().parents[1] / "assets/support_ai"
FILES = ("knowledge.json.gz", "knowledge-1.json.gz", "knowledge-2.json.gz")
CHUNK = 1100
STOP = frozenset("""aber alle als am an auch auf aus bei bin bis bitte da damit dann das dass de dein deine dem den der des die dies diese dir doch du ein eine
einem einen einer er es etwas euch euer für geht gibt hab habe haben hallo hat hi hier hilfe ich ihr im in ist ja jetzt kann kannst kein keine können könnt man mein meine mich mir
mit möchte muss nach nein nicht nichts noch nur ob oder schon sehr sein seine sich sie sind so soll über um und uns vom von vor wann warum was wenn wer wie will wir wird wo wurde zu zum zur
a an and any are as at be been but by can could did do does for from get got had has have hello help hey how i if in is it its just me my need no not of on or our please so some that
the their them then there they this to too up us want was we were what when where which who why will with would yes you your server cloudtix bot discord dashboard funktioniert funktionieren mal
je ne pas le la les un une des est mon ma pour el los las una con por qué""".split())
# Umgangssprache, Synonyme und andere Sprachen auf Begriffe des Wissens abbilden.
SYNONYMS = {
    "stats": "statistiken server-stats zähler", "statistik": "statistiken server-stats", "statistics": "statistiken server-stats", "counter": "zähler server-stats", "statistiques": "statistiken server-stats", "estadísticas": "statistiken server-stats", "istatistik": "statistiken server-stats",
    "welcome": "begrüßung willkommen", "willkommensnachricht": "begrüßung willkommen", "willkommen": "begrüßung", "bienvenida": "begrüßung willkommen", "bienvenue": "begrüßung willkommen", "greeting": "begrüßung", "goodbye": "abschied", "leave": "abschied",
    "verify": "verifizierung", "verifizieren": "verifizierung", "verification": "verifizierung", "captcha": "verifizierung captcha", "doğrulama": "verifizierung", "role": "rolle rollen", "roles": "rolle rollen", "rang": "rolle", "rôle": "rolle rollen", "rol": "rolle rollen", "ruolo": "rolle rollen",
    "channel": "kanal", "channels": "kanäle kanal", "chat": "kanal", "salon": "kanal", "canal": "kanal", "kanał": "kanal", "category": "kategorie", "permission": "berechtigung rechte", "permissions": "berechtigungen rechte", "rechte": "berechtigungen berechtigung", "perms": "berechtigungen rechte", "uprawnienia": "berechtigungen rechte", "autorisations": "berechtigungen rechte", "permisos": "berechtigungen rechte",
    "hide": "verstecken unsichtbar kanal ansehen", "ausblenden": "verstecken unsichtbar", "verhindere": "verhindern", "sehen": "ansehen sehen", "see": "ansehen sehen", "ban": "bann bannen", "gebannt": "bann bannen", "bannen": "bann", "unban": "entbannen bann", "kick": "kicken", "mute": "timeout stummschalten", "timeout": "timeout",
    "giveaway": "giveaways gewinnspiel", "gewinnspiel": "giveaways", "verlosung": "giveaways gewinnspiel", "çekiliş": "giveaways gewinnspiel", "sorteo": "giveaways gewinnspiel", "level": "level-system xp", "xp": "level-system level", "rank": "level-system level", "music": "musik", "musique": "musik", "música": "musik", "müzik": "musik", "song": "musik titel", "lied": "musik titel", "play": "musik play",
    "logs": "logs protokoll logging", "log": "logs protokoll", "protokoll": "logs", "backup": "backup sicherung", "sicherung": "backup", "wiederherstellen": "backup wiederherstellen", "restore": "backup wiederherstellen", "template": "vorlage vorlagen", "vorlage": "vorlagen", "language": "sprache setup", "sprache": "sprache setup", "langue": "sprache setup", "prefix": "präfix prefix", "präfix": "prefix",
    "apply": "bewerbung bewerbungen", "application": "bewerbung bewerbungen", "bewerben": "bewerbungen", "slash": "slash-befehle slash", "command": "befehl befehle", "commands": "befehle befehl", "befehle": "befehl", "befehl": "befehle", "cmd": "befehl", "temp": "join to create temporär", "tempvoice": "join to create sprachkanal", "youtube": "benachrichtigungen youtube", "twitch": "benachrichtigungen",
    "abwesend": "abmeldung", "urlaub": "abmeldung", "vacation": "abmeldung", "absence": "abmeldung", "dienst": "schichtsystem schicht", "shift": "schichtsystem schicht", "schicht": "schichtsystem", "premium": "premium", "boost": "premium booster boost", "kaufen": "premium", "buy": "premium", "kostenlos": "premium", "spam": "automod spam", "raid": "anti-nuke verifizierung", "nuke": "anti-nuke", "antinuke": "anti-nuke",
    "sound": "ton musik", "ton": "ton musik", "dm": "direktnachricht dm", "dms": "direktnachrichten dm", "pn": "direktnachricht dm", "ticket": "tickets ticket", "tickets": "ticket", "talep": "ticket tickets", "zgłoszenie": "ticket tickets", "warteraum": "support-warteraum", "queue": "support-warteraum", "nickname": "nickname spitzname", "umbenennen": "nickname umbenennen",
    "login": "anmelden anmeldung", "einloggen": "anmelden anmeldung", "zugriff": "dashboard-zugriff freigeben", "access": "dashboard-zugriff freigeben", "teamler": "teammitglied team", "supporter": "teamrolle team", "schließen": "schließen close", "close": "schließen", "übernehmen": "claim übernehmen", "claim": "übernehmen", "aktivieren": "einschalten aktivieren", "aktiviere": "einschalten aktivieren", "enable": "einschalten aktivieren", "activer": "einschalten aktivieren", "activar": "einschalten aktivieren", "disable": "ausschalten", "deaktivieren": "ausschalten",
    "löschen": "löschen delete clear purge", "lösche": "löschen delete clear purge", "delete": "löschen delete", "nachrichten": "nachrichten messages", "messages": "nachrichten messages", "angezeigt": "angezeigt erscheint", "zeigt": "angezeigt erscheint", "zusammenführen": "zusammenführen",
    "id": "id kopieren entwicklermodus", "offline": "offline status", "einladen": "einladen einladung", "invite": "einladen einladung", "ping": "erwähnung ping", "everyone": "erwähnung everyone",
}
WEIGHT = {"feature": 1.25, "guide": 1.0, "discord": 1.1, "command": 0.85, "error": 0.8, "setting": 0.8, "interface": 0.7, "api": 0.3}


def fold(value: str) -> str:
    value = unicodedata.normalize("NFKC", str(value)).casefold()
    return value.translate(str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss"}))


def stem(token: str) -> str:
    if len(token) > 5:
        for suffix in ("ungen", "ung", "ern", "en", "er", "es", "em", "e", "s", "n"):
            if token.endswith(suffix) and len(token) - len(suffix) >= 4:
                return token[:-len(suffix)]
    return token


_STOP = frozenset(fold(word) for word in STOP)
_SYNONYMS = {fold(key): value for key, value in SYNONYMS.items()}


def tokens(text: str) -> list[str]:
    return [stem(part) for part in re.findall(r"[^\W_]+", fold(text)) if len(part) > 1 and part not in _STOP]


def query_terms(text: str) -> dict[str, float]:
    terms: dict[str, float] = {}
    for word in re.findall(r"[^\W_]+", fold(text)):
        if len(word) < 2:
            continue
        if word not in _STOP:
            terms[stem(word)] = 1.0
        for extra in tokens(_SYNONYMS.get(word, "")):
            terms.setdefault(extra, 0.7)
    return terms


def grams(word: str) -> set[str]:
    word = f"#{word}#"
    return {word[i:i + 3] for i in range(len(word) - 2)}


class Index:
    """Unveraenderlich nach dem Aufbau, deshalb ohne Sperre lesbar."""

    def __init__(self, pack: dict, blocked: frozenset[str] = frozenset()):
        self.meta = {key: pack.get(key) for key in ("version", "digest", "date", "added", "changed", "removed")}
        self.entries = {row["id"]: row for row in pack["entries"]}
        self.blocked = blocked
        self.chunks, self.postings, self.lengths = [], defaultdict(list), []
        titles = defaultdict(list)
        for row in pack["entries"]:
            head = tokens(" ".join([row["title"], row["title_en"], *row["keywords"], row["module"].replace("-", " ")]))
            for section, body in self._split(row):
                number = len(self.chunks)
                self.chunks.append((row["id"], section, body))
                words = tokens(body) + tokens(row.get("en", ""))
                counts: dict[str, float] = defaultdict(float)
                for word in words:
                    counts[word] += 1.0
                for word in head:
                    counts[word] += 2.2
                for word in tokens(section):
                    counts[word] += 0.8
                self.lengths.append(len(words) + len(head))
                for word, count in counts.items():
                    self.postings[word].append((number, count))
            for word in set(head):
                titles[word].append(row["id"])
        self.average = sum(self.lengths) / max(1, len(self.lengths))
        self.vocabulary = defaultdict(set)
        for word in self.postings:
            if len(word) >= 4 and not word.isdigit():
                for gram in grams(word):
                    self.vocabulary[gram].add(word)

    @staticmethod
    def _split(row):
        for section, text in row["sections"].items():
            buffer = ""
            for block in re.split(r"\n(?=\n|- |\d+\. |\|)", text):
                if buffer and len(buffer) + len(block) > CHUNK:
                    yield section, buffer.strip()
                    buffer = ""
                buffer += "\n" + block
            if buffer.strip():
                yield section, buffer.strip()

    def similar(self, word: str) -> list[tuple[str, float]]:
        """Tippfehler und Zusammensetzungen ueber gemeinsame Zeichenfolgen."""
        if len(word) < 4:
            return []
        own = grams(word)
        shared = defaultdict(int)
        for gram in own:
            for candidate in self.vocabulary.get(gram, ()):
                shared[candidate] += 1
        found = [(candidate, 2 * count / (len(own) + len(candidate))) for candidate, count in shared.items() if count >= 2]
        found = [(candidate, score) for candidate, score in found if score >= 0.55]
        return sorted(found, key=lambda item: item[1], reverse=True)[:3]

    def search(self, question: str, *, context: str = "", module: str = "", audience: str = "public", limit: int = 5) -> tuple[list[dict], float]:
        terms = query_terms(question)
        for word, weight in query_terms(context).items():
            terms.setdefault(word, weight * 0.35)
        weighted: dict[str, float] = {}
        known = 0.0
        for word, weight in terms.items():
            if word in self.postings:
                weighted[word] = max(weighted.get(word, 0), weight)
                known += weight
            else:
                near = self.similar(word)
                for candidate, score in near:
                    weighted[candidate] = max(weighted.get(candidate, 0), weight * score * 0.8)
                known += weight * (near[0][1] if near else 0)
        if not weighted:
            return [], 0.0
        total, scores, matched = len(self.chunks), defaultdict(float), defaultdict(float)
        for word, weight in weighted.items():
            rows = self.postings[word]
            idf = math.log(1 + (total - len(rows) + 0.5) / (len(rows) + 0.5))
            for number, count in rows:
                scores[number] += weight * idf * count * 2.2 / (count + 1.2 * (0.35 + 0.65 * self.lengths[number] / self.average))
                matched[number] += weight * idf
        ideal = sum(weight * math.log(1 + (total - len(self.postings[word]) + 0.5) / (len(self.postings[word]) + 0.5)) for word, weight in weighted.items())
        best: dict[str, list] = {}
        for number, score in scores.items():
            ident, section, body = self.chunks[number]
            row = self.entries[ident]
            if audience == "public" and row["audience"] != "public" or ident in self.blocked:
                continue
            score *= WEIGHT.get(row["kind"], 0.8) * (0.8 if row["stale"] else 1.0) * (1.35 if module and row["module"] == module else 1.0)
            entry = best.setdefault(ident, [0.0, 0.0, []])
            entry[0] = max(entry[0], score) if not entry[2] else max(entry[0], score) + 0.04 * min(entry[0], score)
            entry[1] = max(entry[1], matched[number])
            entry[2].append((score, section, body))
        ranked = sorted(best.items(), key=lambda item: item[1][0], reverse=True)
        results = []
        for ident, (score, coverage, parts) in ranked[:limit * 3]:
            row = self.entries[ident]
            if len(results) >= limit or (results and score < results[0]["score"] * 0.42):
                break
            if row["kind"] in ("interface", "guide") and sum(item["module"] == row["module"] for item in results) >= 2:
                continue
            results.append({"id": ident, "title": row["title"], "title_en": row["title_en"], "kind": row["kind"], "module": row["module"], "path": row["path"], "stale": row["stale"],
                            "score": round(score, 3), "parts": [(section, body) for _, section, body in sorted(parts, key=lambda item: item[0], reverse=True)[:4]],
                            "coverage": round(min(1.0, coverage / max(ideal, 0.01)), 3)})
        confidence = (results[0]["coverage"] if results else 0.0) * (known / max(0.01, sum(terms.values())))
        return results, round(confidence, 3)

    def excerpt(self, results: list[dict], budget: int = 6500) -> str:
        """Nur die passenden Abschnitte; Einrichtung und Loesungen des besten Treffers zuerst."""
        text, used = [], set()
        for position, item in enumerate(results):
            row = self.entries[item["id"]]
            wanted = list(item["parts"][: 4 if position == 0 else 2])
            if position == 0 and row["kind"] == "feature":
                have = {section for section, _ in wanted}
                wanted += [(name, row["sections"][name]) for name in ("Einrichtung", "Problemlösungen", "Voraussetzungen", "Benötigte Berechtigungen") if name in row["sections"] and name not in have]
            block = [f"[{row['title']}]" + (f" Weg: {row['path']}" if row["path"] else "") + (" (Anleitung wird gerade geprüft, Abweichungen möglich)" if row["stale"] else "")]
            for section, body in wanted:
                key = hashlib.sha256(body.encode()).digest()
                if key not in used:
                    used.add(key)
                    block.append(f"{section}: {body[:CHUNK + 200]}")
            block = "\n".join(block)
            if sum(map(len, text)) + len(block) > budget:
                block = block[: max(0, budget - sum(map(len, text)))]
            if len(block) > 120:
                text.append(block)
        return "\n\n".join(text)


def read_pack(position: int) -> dict:
    return json.loads(gzip.decompress((PACK / FILES[position]).read_bytes()))


_lock = threading.Lock()
_loaded: OrderedDict[str, Index] = OrderedDict()
_versions: list[dict] | None = None


def versions() -> list[dict]:
    """Aktuelles Wissen und die mitgelieferten frueheren Staende."""
    global _versions
    if _versions is None:
        found = []
        for position, name in enumerate(FILES):
            if (PACK / name).is_file():
                pack = read_pack(position)
                if pack["entries"]:
                    kinds = defaultdict(int)
                    for row in pack["entries"]:
                        kinds[row["kind"]] += 1
                    found.append({"version": pack["version"], "date": pack["date"], "entries": len(pack["entries"]), "added": pack["added"], "changed": pack["changed"], "removed": pack["removed"],
                                  "stale": [row["title"] for row in pack["entries"] if row["stale"] and row["kind"] == "feature"], "kinds": dict(kinds), "position": position})
        _versions = found
    return _versions


def load(version: str = "") -> Index:
    """Gewuenschte Version; fehlt sie, gilt die aktuelle."""
    available = versions()
    chosen = next((row for row in available if row["version"] == version), available[0] if available else None)
    if chosen is None:
        raise FileNotFoundError("knowledge_missing")
    with _lock:
        index = _loaded.get(chosen["version"])
        if index is None:
            index = _loaded[chosen["version"]] = Index(read_pack(chosen["position"]))
            while len(_loaded) > 1:  # Eine Version im Speicher genuegt.
                _loaded.popitem(last=False)
        return index


def ready(version: str = "") -> Index | None:
    available = versions() if _versions is not None else []
    wanted = version if any(row["version"] == version for row in available) else (available[0]["version"] if available else "")
    return _loaded.get(wanted)
