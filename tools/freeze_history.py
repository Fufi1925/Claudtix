#!/usr/bin/env python3
"""
Die Git-Historie in eine Datei schreiben, die ins Image kommt.

Im Docker-Image gibt es kein ``.git`` -- der Dockerfile kopiert nur
``bot/`` und ``dashboard/``. Der Tester-Reiter braucht die Historie
aber zur Laufzeit. Also wird sie beim Build eingefroren.

Aufruf (im Dockerfile, vor dem COPY von bot/):

    python tools/freeze_history.py

Bei fehlendem Git bleibt das bestehende Archiv erhalten. Auch ein
flacher Klon ergänzt vorhandene Einträge, statt die Historie zu kürzen.
Ein fehlender Changelog darf keinen Deploy verhindern.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT = os.path.join(REPO, "bot", "deploy_history.json")


def main() -> int:
    sep, field = "\x1e", "\x1f"
    commits: list[dict] = []
    # Keep the tracked archive when the deployment snapshot contains no .git.
    try:
        with open(OUT, encoding="utf-8") as handle:
            existing = json.load(handle)
        commits = existing.get("commits", []) if isinstance(existing, dict) else existing
        if not isinstance(commits, list):
            commits = []
    except (OSError, ValueError):
        pass
    by_sha = {item.get("commit"): item for item in commits if isinstance(item, dict)}

    try:
        result = subprocess.run(
            ["git", "log",
             f"--format=%H{field}%ct{field}%s{field}%b{sep}"],
            cwd=REPO, capture_output=True, text=True, timeout=30,
        )
        if result.returncode == 0:
            for chunk in result.stdout.split(sep):
                if not chunk.strip():
                    continue
                parts = chunk.strip("\n").split(field, 3)
                if len(parts) < 3:
                    continue
                record = {
                    "commit": parts[0],
                    "at": parts[1],
                    "subject": parts[2],
                    "body": parts[3] if len(parts) > 3 else "",
                }
                by_sha[record["commit"]] = record
        else:
            print(f"[freeze_history] git log failed: {result.stderr[:200]}",
                  file=sys.stderr)
    except Exception as exc:  # pragma: no cover
        print(f"[freeze_history] {type(exc).__name__}: {exc}", file=sys.stderr)

    commits = sorted(by_sha.values(), key=lambda item: int(item.get("at") or 0), reverse=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as handle:
        json.dump({"commits": commits}, handle, ensure_ascii=False, indent=1)

    print(f"[freeze_history] {len(commits)} commits -> {OUT}")
    # Immer 0: ein fehlender Changelog ist kein Grund, den Deploy
    # abzubrechen.
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
