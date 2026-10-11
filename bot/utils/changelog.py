"""Complete, persistent change archive; five entries on the tester overview."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sqlite3
import time
from typing import Any

HERE = os.path.dirname(os.path.abspath(__file__))
BOT_DIR = os.path.dirname(HERE)
REPO_DIR = os.path.dirname(BOT_DIR)

# Beim Build erzeugt, siehe tools/freeze_history.py.
HISTORY_FILE = os.path.join(BOT_DIR, "deploy_history.json")

# Wie viele Eintraege der Reiter hoechstens zeigt.
MAX_ENTRIES = 5


# Der Commit-Praefix, uebersetzt.
#
# "feat" heisst fuer einen Tester nichts; "Neue Funktion" schon. Die
# Reihenfolge ist die Wichtigkeit, in der die Eintraege gruppiert
# werden.
_KINDS: dict[str, dict[str, str]] = {
    "feat": {"label": "Neue Funktion", "tone": "new"},
    "fix": {"label": "Fehler behoben", "tone": "fix"},
    "perf": {"label": "Schneller gemacht", "tone": "fix"},
    "refactor": {"label": "Umgebaut", "tone": "chore"},
    "docs": {"label": "Doku", "tone": "chore"},
    "test": {"label": "Tests", "tone": "chore"},
    "chore": {"label": "Aufräumen", "tone": "chore"},
    "style": {"label": "Darstellung", "tone": "chore"},
    "build": {"label": "Build", "tone": "chore"},
    "ci": {"label": "CI", "tone": "chore"},
}

# Der Bereich in Klammern, auf Deutsch. Was hier fehlt, wird
# unveraendert angezeigt -- lieber "anonchat" als gar nichts.
_SCOPES: dict[str, str] = {
    "speedrun": "Speedrun",
    "tickets": "Tickets",
    "ticket": "Tickets",
    "compose": "Eigene Nachricht",
    "templates": "Vorlagen",
    "dashboard": "Dashboard",
    "welcome": "Begrüßung",
    "premium": "Premium",
    "logging": "Logs",
    "logs": "Logs",
    "verify": "Verifizierung",
    "antinuke": "Anti-Nuke",
    "leveling": "Level-System",
    "counting": "Zählspiel",
    "music": "Musik",
    "emoji": "Emojis",
    "team": "Team",
    "api": "Schnittstelle",
}

_HEADER = re.compile(
    r"^(?P<kind>[a-z]+)"
    r"(?:\((?P<scope>[^)]+)\))?"
    r"(?P<breaking>!)?"
    r":\s*(?P<summary>.+)$"
)


def _parse_subject(subject: str) -> dict[str, Any]:
    """Aus ``feat(speedrun): drei Vorlagen`` etwas Lesbares machen."""

    match = _HEADER.match(subject.strip())
    if match is None:
        # Kein Conventional-Commit. Nicht verwerfen: ein Eintrag ohne
        # Etikett ist immer noch eine Information.
        return {
            "kind": "",
            "kind_label": "Änderung",
            "tone": "chore",
            "scope": "",
            "summary": subject.strip(),
            "breaking": False,
        }

    kind = match.group("kind").lower()
    meta = _KINDS.get(kind, {"label": kind, "tone": "chore"})
    raw_scope = (match.group("scope") or "").strip().lower()

    summary = match.group("summary").strip()
    # Erster Buchstabe gross -- Commit-Zusammenfassungen sind klein
    # geschrieben, und in einer Liste sieht das nach Fehler aus.
    if summary:
        summary = summary[0].upper() + summary[1:]

    return {
        "kind": kind,
        "kind_label": meta["label"],
        "tone": meta["tone"],
        "scope": _SCOPES.get(raw_scope, raw_scope),
        "summary": summary,
        "breaking": bool(match.group("breaking")),
    }


def _explain(entry: dict[str, Any], body: str) -> str:
    """Der kurze Satz unter dem Titel.

    Bei einer neuen Funktion will ein Tester wissen, *was* er
    ausprobieren soll -- die Commit-Zusammenfassung allein sagt das
    selten. Genommen wird der erste echte Absatz des Commit-Textes,
    gekuerzt; er erklaert in diesem Projekt durchgehend das Warum.
    """

    for block in (body or "").split("\n\n"):
        line = " ".join(block.split()).strip()
        if not line:
            continue
        # Fusszeilen und Aufzaehlungen ueberspringen: die lesen sich
        # ausserhalb des Commits nicht.
        if line.startswith(("Co-authored-by", "Signed-off-by", "*", "-", "#")):
            continue
        if len(line) < 25:
            continue
        # Abschnitts-Ueberschriften ueberspringen.
        #
        # Die Commits hier gliedern sich mit Zeilen in Grossbuchstaben
        # ("INVITE LINKS WERE THE MISSING PIECE"). Als Erklaerung
        # gelesen ist das eine Ueberschrift ohne Inhalt -- der Absatz
        # danach ist der, der etwas sagt.
        letters = [c for c in line if c.isalpha()]
        if letters and sum(c.isupper() for c in letters) / len(letters) > 0.7:
            continue
        return line[:320].rstrip() + ("…" if len(line) > 320 else "")
    return ""


DB_PATH = os.getenv("CHANGELOG_DB_PATH", os.path.join("db", "changelog.db"))
_SYNC_SIGNATURE: tuple | None = None


def _connect() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS change_archive (
        commit_sha TEXT PRIMARY KEY,
        at INTEGER NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT ''
    )""")
    conn.execute("CREATE INDEX IF NOT EXISTS change_archive_date ON change_archive(at DESC, commit_sha)")
    return conn


def _git_head() -> str:
    if not os.path.isdir(os.path.join(REPO_DIR, ".git")):
        return ""
    try:
        result = subprocess.run(["git", "rev-parse", "HEAD"], cwd=REPO_DIR,
                                capture_output=True, text=True, timeout=5)
        return result.stdout.strip() if result.returncode == 0 else ""
    except (OSError, subprocess.TimeoutExpired):
        return ""


def _from_git() -> list[dict[str, Any]]:
    # No history limit: pagination belongs to the reader, not the archive.
    sep, field = "\x1e", "\x1f"
    try:
        raw = subprocess.run(["git", "log", f"--format=%H{field}%ct{field}%s{field}%b{sep}"],
                             cwd=REPO_DIR, capture_output=True, text=True, timeout=20)
        if raw.returncode:
            return []
    except (OSError, subprocess.TimeoutExpired):
        return []
    records = []
    for chunk in raw.stdout.split(sep):
        parts = chunk.strip("\n").split(field, 3)
        if len(parts) >= 3:
            records.append({"commit": parts[0], "at": parts[1], "subject": parts[2],
                            "body": parts[3] if len(parts) > 3 else ""})
    return records


def _from_file() -> list[dict[str, Any]]:
    try:
        with open(HISTORY_FILE, encoding="utf-8") as handle:
            data = json.load(handle)
        records = data.get("commits", []) if isinstance(data, dict) else data
        return [item for item in records if isinstance(item, dict)] if isinstance(records, list) else []
    except (OSError, ValueError):
        return []


def sync() -> None:
    global _SYNC_SIGNATURE
    try:
        file_stat = os.stat(HISTORY_FILE)
        file_signature = (file_stat.st_mtime_ns, file_stat.st_size)
    except OSError:
        file_signature = None
    head = _git_head()
    runtime_sha = (os.getenv("RAILWAY_GIT_COMMIT_SHA") or "").strip().lower()
    runtime_message = (os.getenv("RAILWAY_GIT_COMMIT_MESSAGE") or "").strip()
    signature = (DB_PATH, file_signature, head, runtime_sha, runtime_message)
    if signature == _SYNC_SIGNATURE and os.path.isfile(DB_PATH):
        return
    records = _from_file()
    if head:
        records.extend(_from_git())
    with _connect() as conn:
        for item in records:
            sha = str(item.get("commit") or "").strip().lower()
            if not re.fullmatch(r"[0-9a-f]{40}", sha):
                continue
            try:
                at = max(0, int(item.get("at") or 0))
            except (TypeError, ValueError):
                at = 0
            conn.execute("""INSERT INTO change_archive(commit_sha, at, subject, body) VALUES (?, ?, ?, ?)
                ON CONFLICT(commit_sha) DO UPDATE SET at=excluded.at, subject=excluded.subject,
                body=CASE WHEN length(excluded.body) >= length(change_archive.body)
                          THEN excluded.body ELSE change_archive.body END""",
                (sha, at, str(item.get("subject") or "Änderung"), str(item.get("body") or "")))
        # Railway source snapshots may omit .git. Record every observed deployed
        # revision as well, retaining earlier revisions in the persistent DB.
        if re.fullmatch(r"[0-9a-f]{40}", runtime_sha):
            lines = runtime_message.split("\n", 1)
            conn.execute("INSERT OR IGNORE INTO change_archive(commit_sha, at, subject, body) VALUES (?, ?, ?, ?)",
                         (runtime_sha, int(time.time()), lines[0] or "Neue Bereitstellung",
                          lines[1].strip() if len(lines) > 1 else ""))
    _SYNC_SIGNATURE = signature


def _entry(row: sqlite3.Row, *, full: bool = False) -> dict[str, Any]:
    entry = _parse_subject(row["subject"])
    entry.update(id=row["commit_sha"], commit=row["commit_sha"][:7], at=row["at"],
                 detail=_explain(entry, row["body"]),
                 path=f"/dashboard/admin/tester/changelog/{row['commit_sha']}")
    if full:
        entry.update(body=row["body"], subject=row["subject"])
    return entry


def recent(limit: int = MAX_ENTRIES, offset: int = 0, *, order: str = "desc",
           query: str = "", kind: str = "") -> dict[str, Any]:
    sync()
    limit = max(1, min(int(limit or MAX_ENTRIES), 100))
    offset = max(0, int(offset or 0))
    direction = "ASC" if order == "asc" else "DESC"
    conditions, params = [], []
    if query.strip():
        # Escape wildcard characters so a search is a literal phrase.
        term = query.strip()[:200].replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        conditions.append("(subject LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')")
        params.extend([f"%{term}%", f"%{term}%"])
    if kind in _KINDS:
        conditions.append("(subject LIKE ? OR subject LIKE ? OR subject LIKE ?)")
        params.extend([f"{kind}:%", f"{kind}(%", f"{kind}!:%"])
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    with _connect() as conn:
        total = conn.execute("SELECT COUNT(*) FROM change_archive" + where, params).fetchone()[0]
        rows = conn.execute("SELECT * FROM change_archive" + where +
                            f" ORDER BY at {direction}, commit_sha {direction} LIMIT ? OFFSET ?",
                            [*params, limit, offset]).fetchall()
        latest = conn.execute("SELECT * FROM change_archive ORDER BY at DESC, commit_sha DESC LIMIT 1").fetchone()
    entries = [_entry(row) for row in rows]
    return {"entries": entries, "total": total, "offset": offset, "limit": limit,
            "has_more": offset + len(entries) < total, "source": "archive",
            "deployed_at": latest["at"] if latest else 0,
            "commit": latest["commit_sha"][:7] if latest else "",
            "features": sum(e["kind"] == "feat" for e in entries),
            "fixes": sum(e["kind"] == "fix" for e in entries)}


def detail(commit: str) -> dict[str, Any] | None:
    if not re.fullmatch(r"[0-9a-fA-F]{7,40}", commit or ""):
        return None
    sync()
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM change_archive WHERE commit_sha LIKE ? LIMIT 2",
                            (commit.lower() + "%",)).fetchall()
        if len(rows) != 1:
            return None
        row = rows[0]
        previous = conn.execute("SELECT commit_sha FROM change_archive WHERE (at, commit_sha) < (?, ?) ORDER BY at DESC, commit_sha DESC LIMIT 1",
                                (row["at"], row["commit_sha"])).fetchone()
        following = conn.execute("SELECT commit_sha FROM change_archive WHERE (at, commit_sha) > (?, ?) ORDER BY at ASC, commit_sha ASC LIMIT 1",
                                 (row["at"], row["commit_sha"])).fetchone()
    entry = _entry(row, full=True)
    entry["previous"] = previous[0] if previous else None
    entry["next"] = following[0] if following else None
    return entry
