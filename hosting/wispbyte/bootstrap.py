"""Wispbyte launcher: explicit install/check/start, no auto-deploy or secrets.

--check is offline. --check-storage reads the selected existing database only.
--start additionally requires explicit operator cutover approval; it creates the
existing verified backup before the bot's normal startup writes anything.
"""
from __future__ import annotations

import argparse
import ctypes.util
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import time
import venv
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bot"))
from database.postgres import ConfigurationError


class SetupError(ValueError):
    pass


def https_origin(value, name):
    try:
        url = urlsplit(value)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
            raise ValueError()
        _ = url.port
        return value.rstrip("/")
    except ValueError:
        raise SetupError(f"{name} muss eine öffentliche HTTPS-Origin ohne Pfad oder Zugangsdaten sein.") from None


def environment(values):
    values = dict(values)
    required = ("TOKEN", "OWNER_IDS", "DASHBOARD_API_KEY", "AIVEN_DATABASE_URL", "AIVEN_CA_CERT", "CLOUDTIX_STORAGE_SCOPE", "NEXTAUTH_URL", "PORT", "CUSTOM_BOT_ENCRYPTION_KEY")
    missing = [name for name in required if not values.get(name, "").strip()]
    if missing:
        raise SetupError("Pflichtvariablen fehlen: " + ", ".join(missing))
    if not re.fullmatch(r"[a-f0-9]{64}", values["CLOUDTIX_STORAGE_SCOPE"]):
        raise SetupError("CLOUDTIX_STORAGE_SCOPE muss die bestehende 64-stellige SHA256-Speicherzuordnung sein.")
    if len(values["DASHBOARD_API_KEY"]) < 32:
        raise SetupError("DASHBOARD_API_KEY benötigt mindestens 32 Zeichen und muss mit Vercel übereinstimmen.")
    if not re.fullmatch(r"\s*\d{17,20}(?:\s*,\s*\d{17,20})*\s*", values["OWNER_IDS"]):
        raise SetupError("OWNER_IDS erwartet Discord-IDs, mit Komma getrennt.")
    try:
        port = int(values["PORT"])
        if not 1024 <= port <= 65535:
            raise ValueError()
    except ValueError:
        raise SetupError("PORT muss die im Wispbyte-Panel zugewiesene Portnummer sein (1024–65535).") from None
    origin = https_origin(values["NEXTAUTH_URL"], "NEXTAUTH_URL")
    # The original IDs may be used offline to calculate the scope, but must not
    # make the backup command mistake /home/container for a Railway mount.
    for name in tuple(values):
        if name.startswith("RAILWAY_") or name in {"NEXT_PUBLIC_DASHBOARD_API_KEY", "CUSTOM_BOT_WORKER", "CUSTOM_BOT_SOCKET"}:
            values.pop(name)
    values.update(CLOUDTIX_HOSTING_PROFILE="wispbyte", API_HOST="0.0.0.0", API_ENABLED="true", ALLOW_KEYLESS_API="false", NEXTAUTH_URL=origin,
                  DASHBOARD_URL=origin, DASHBOARD_PUBLIC_URL=origin, WEBSITE_URL=origin, CORS_ORIGINS=origin)
    values.setdefault("DATA_DIR", str(ROOT / "data"))
    values.setdefault("LOUCKUP_DB_PATH", str(Path(values["DATA_DIR"]) / "louckup/louckup.db"))
    values.setdefault("LOUCKUP_BASE_URL", origin + "/louckup")
    values.setdefault("LOUCKUP_OWNER_IDS", values["OWNER_IDS"])
    values.setdefault("LOUCKUP_SECRET_KEY", values["DASHBOARD_API_KEY"])
    return values


def runtime_check():
    if sys.version_info[:2] not in {(3, 11), (3, 12)}:
        raise SetupError("Python 3.11 oder 3.12 auswählen; nur diese Runtimes wurden geprüft.")
    if not shutil.which("ffmpeg") or not ctypes.util.find_library("opus"):
        raise SetupError("Die gewählte Runtime benötigt FFmpeg und libopus für Voice. Keine Audiofunktion wird heimlich abgeschaltet.")
    if not shutil.which("node"):
        raise SetupError("Node wird für die bestehenden Tester-/JavaScript-Selbsttests benötigt. Eine kompatible Runtime bereitstellen; das Dashboard läuft trotzdem ausschließlich auf Vercel.")
    subprocess.run(["ffmpeg", "-version"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=10)


def install():
    """Reuse image packages, retain a venv and install only on input changes."""
    directory = ROOT / ".venv-wispbyte"
    if directory.is_symlink():
        raise SetupError("Das Paketverzeichnis darf kein Symlink sein.")
    interpreter = directory / "bin/python"
    if not interpreter.exists():
        venv.EnvBuilder(with_pip=True, system_site_packages=True).create(directory)
    requirements = [ROOT / "bot/requirements.txt", ROOT / "louckup/requirements.txt", ROOT / "requirements-release.lock", ROOT / "bot/requirements-test.txt"]
    digest = hashlib.sha256(str(sys.version_info[:2]).encode() + b"".join(p.read_bytes() for p in requirements)).hexdigest()
    marker = directory / ".cloudtix-dependencies"
    if not marker.exists() or marker.read_text() != digest:
        subprocess.run([str(interpreter), "-m", "pip", "install", "--no-cache-dir", "--disable-pip-version-check", "-c", str(requirements[2]), "-r", str(requirements[0]), "-r", str(requirements[1]), "-r", str(requirements[3])], cwd=ROOT, check=True)
        subprocess.run([str(interpreter), "-m", "pip", "check"], check=True)
        marker.write_text(digest)
    return interpreter


def run_child(command, *, cwd, env):
    """Forward termination to the full process group, including audio workers."""
    process = subprocess.Popen(command, cwd=cwd, env=env, start_new_session=True)
    stopping_at = None
    def stop(_signum, _frame):
        nonlocal stopping_at
        if stopping_at is None:
            stopping_at = time.monotonic()
        try:
            os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    old = {sig: signal.signal(sig, stop) for sig in (signal.SIGTERM, signal.SIGINT)}
    try:
        while process.poll() is None:
            try:
                process.wait(timeout=.25)
            except subprocess.TimeoutExpired:
                # A signal can arrive inside a pre-existing 250-ms wait. Its
                # expiry is not the end of the new graceful-shutdown window.
                if stopping_at is not None and time.monotonic() - stopping_at >= 15:
                    os.killpg(process.pid, signal.SIGKILL)
        return process.returncode
    finally:
        try:
            os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        for sig, previous in old.items():
            signal.signal(sig, previous)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_mutually_exclusive_group(required=True)
    for name in ("check", "install", "check-storage", "start"):
        actions.add_argument("--" + name, action="store_true")
    args = parser.parse_args()
    if args.install:
        runtime_check()
        print("[Wispbyte] Abhängigkeiten bereit:", install().relative_to(ROOT))
        return 0
    # Some eggs expose only predefined environment fields. A private .env at
    # this explicit root is the supported alternative, loaded BEFORE storage.
    # Existing panel values win; never search parent directories for secrets.
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env", override=False)
    values = environment(os.environ)
    runtime_check()
    if args.check:
        print("[Wispbyte] Offline-Konfiguration gültig. Kein Netzwerkzugriff, keine Bot-Anmeldung.")
        return 0
    if args.start and values.get("CLOUDTIX_CUTOVER_APPROVED") != "1":
        raise SetupError("Umschaltung nicht freigegeben. Nach separater Freigabe und Stoppen des alten Hosts CLOUDTIX_CUTOVER_APPROVED=1 setzen.")
    interpreter = ROOT / ".venv-wispbyte/bin/python"
    if interpreter.exists() and Path(sys.executable).absolute() != interpreter.absolute():
        os.execve(str(interpreter), [str(interpreter), str(Path(__file__).resolve()), "--check-storage" if args.check_storage else "--start"], values)
    os.environ.clear()
    os.environ.update(values)
    from database.postgres import Settings
    Settings.from_environment()
    from database.hosting import hydrate_existing_scope
    counts = hydrate_existing_scope(Path(values["DATA_DIR"]))
    print("[Wispbyte] Bestehender Speicher ausschließlich lesend geprüft:", json.dumps(counts), flush=True)
    if args.check_storage:
        return 0
    backup_code = run_child([sys.executable, str(ROOT / "tools/aiven_deploy_backup.py"), "--before-start"], cwd=ROOT, env=values)
    if backup_code:
        raise SetupError("Die verifizierte Vorstartsicherung ist fehlgeschlagen; der Bot wird nicht gestartet.")
    return run_child([sys.executable, "university_bot.py"], cwd=ROOT / "bot", env=values)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (SetupError, ConfigurationError) as error:
        print("[Wispbyte] " + str(error), file=sys.stderr)
        raise SystemExit(2)
    except Exception as error:
        # libpq errors/argv/ENV may contain secrets; show the class only.
        print("[Wispbyte] Einrichtung gestoppt (" + type(error).__name__ + "). Verbindung und Paketinstallation prüfen; keine Secrets veröffentlichen.", file=sys.stderr)
        raise SystemExit(1)
