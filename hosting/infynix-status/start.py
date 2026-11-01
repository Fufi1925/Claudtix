"""Rootless Python entry for a separate Infynix status server."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
import venv


def configuration(root: Path) -> dict:
    target = root / "status-config.json"
    if target.is_symlink():
        raise ValueError("status-config.json darf keine Verknuepfung sein")
    if not target.exists():
        with target.open("x", encoding="utf-8") as handle:
            os.chmod(target, 0o600)
            handle.write((root / "status-config.example.json").read_text(encoding="utf-8"))
        if not json.loads(target.read_text(encoding="utf-8")).get("STATUS_PUBLIC_URL"):
            raise ValueError("status-config.json wurde angelegt. Dort STATUS_PUBLIC_URL auf die HTTPS-Adresse mit Port aus dem Panel setzen und erneut starten")
    data = json.loads(target.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("status-config.json muss ein JSON-Objekt enthalten")
    allowed = {"STATUS_PUBLIC_URL", "WEBSITE_URL", "MAIN_BOT_URL", "MAIN_BOT_CA_FILE", "MAIN_BOT_CA_CERT", "DASHBOARD_API_KEY", "STATUS_BOT_TOKEN", "STATUS_CHANNEL_ID", "STATUS_ALERT_ROLE_ID", "STATUS_HISTORY_KEEP_DAYS", "STATUS_POLL_SECONDS", "STATUS_SAMPLE_SECONDS", "HOME_GUILD_ID", "PARTNER_SERVER", "BOT_INVITE_URL", "PORT", "CLOUDTIX_EMOJI_SYNC", "STATUS_PREFIX", "STATUS_FAILURES_BEFORE_DOWN", "STATUS_RATELIMIT_WAIT", "STATUS_HISTORY_DAYS", "BRAND_NAME", "NEXT_PUBLIC_BRAND_NAME", "GITHUB_TOKEN"}
    if set(data) - allowed:
        raise ValueError("Unbekannte Einstellungsnamen in status-config.json")
    result = {name: str(value).strip() for name, value in data.items() if value is not None and str(value).strip()}
    public = urlsplit(result.get("STATUS_PUBLIC_URL") or os.getenv("STATUS_PUBLIC_URL", ""))
    if public.scheme != "https" or not public.hostname or public.username or public.password or public.path not in ("", "/") or public.query or public.fragment or public.hostname in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("STATUS_PUBLIC_URL muss die oeffentliche HTTPS-Adresse mit Port des zweiten Servers sein")
    result["STATUS_PUBLIC_URL"] = public.geturl().rstrip("/")
    port = result.get("PORT") or os.getenv("SERVER_PORT") or os.getenv("PORT") or str(public.port or 443)
    if not port.isdigit() or not 1 <= int(port) <= 65535:
        raise ValueError("PORT muss dem zugewiesenen Serverport entsprechen")
    result["PORT"] = port
    result.setdefault("WEBSITE_URL", "https://cloudtix.vercel.app")
    for name in ("WEBSITE_URL", "MAIN_BOT_URL"):
        if name in result:
            url = urlsplit(result[name])
            if url.scheme != "https" or not url.hostname or url.username or url.password:
                raise ValueError(name + " muss eine HTTPS-Adresse ohne Zugangsdaten sein")
    for name, default, low, high in (("STATUS_POLL_SECONDS", 30, 15, 300), ("STATUS_SAMPLE_SECONDS", 300, 30, 900), ("STATUS_HISTORY_KEEP_DAYS", 90, 7, 365)):
        value = result.get(name, str(default))
        if not value.isdigit() or not low <= int(value) <= high:
            raise ValueError(name + " liegt ausserhalb des erlaubten Bereichs")
        result[name] = value
    if result.get("STATUS_BOT_TOKEN") and result["STATUS_BOT_TOKEN"] == os.getenv("TOKEN"):
        raise ValueError("Fuer Discord einen eigenen Statusbot-Token verwenden")
    for name in ("STATUS_CHANNEL_ID", "STATUS_ALERT_ROLE_ID", "HOME_GUILD_ID"):
        if result.get(name) and not result[name].isdigit() and not (name == "STATUS_ALERT_ROLE_ID" and result[name] == "everyone"):
            raise ValueError(name + " muss eine Discord-ID sein")
    result.pop("GITHUB_TOKEN", None)
    return result


def install(root: Path, requirements: Path | None = None, constraints: Path | None = None) -> Path:
    environment = root / ".venv-status"
    if environment.is_symlink():
        raise ValueError("Verknuepfte Python-Umgebungen werden nicht verwendet")
    python = environment / "bin/python"
    requirements = requirements or root / "requirements-status.txt"
    constraints = constraints or root / "constraints-status.txt"
    fingerprint = hashlib.sha256(requirements.read_bytes() + constraints.read_bytes() + sys.version.encode()).hexdigest()
    marker = environment / ".requirements.sha256"
    if python.is_file() and marker.is_file() and marker.read_text().strip() == fingerprint:
        return python
    print("[CloudTIX Status] Kleine Python-Laufzeit einrichten; vorhandener Verlauf bleibt erhalten.", flush=True)
    venv.EnvBuilder(with_pip=True).create(environment)
    with tempfile.TemporaryDirectory(prefix=".status-install-", dir=root) as temporary:
        env = {**os.environ, "TMPDIR": temporary, "PIP_DISABLE_PIP_VERSION_CHECK": "1", "PIP_NO_CACHE_DIR": "1"}
        subprocess.run([str(python), "-m", "pip", "install", "--only-binary=:all:", "-c", str(constraints), "-r", str(requirements)], check=True, env=env)
        subprocess.run([str(python), "-m", "pip", "check"], check=True, env=env)
    marker.write_text(fingerprint + "\n")
    return python


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check-config", action="store_true")
    parser.add_argument("--runtime-ready", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    try:
        if not (root / "statusbot/status_bot.py").is_file():
            raise ValueError("Das komplette Statuspaket muss neben start.py entpackt sein")
        config = configuration(root)
        if args.check_config:
            print("[CloudTIX Status] Einstellungen gueltig; keine Zugangsdaten ausgegeben.")
            return 0
        os.environ.update(config)
        if not args.runtime_ready:
            python = install(root)
            os.execv(str(python), [str(python), str(root / "start.py"), "--runtime-ready"])
        data = root / "status-data"
        if data.is_symlink():
            raise ValueError("status-data darf keine Verknuepfung sein")
        data.mkdir(mode=0o700, exist_ok=True)
        os.environ["STATUS_DATA_DIR"] = str(data)
        os.environ["STATUS_STORAGE_MODE"] = "local"
        os.environ["CLOUDTIX_EMOJI_SYNC"] = "false"
        sys.path.insert(0, str(root / "statusbot"))
        from tls import prepare_local_tls, seed_local_tls
        seed_local_tls(data, root / ".status-initial-tls")
        files = prepare_local_tls(data, config["STATUS_PUBLIC_URL"])
        os.environ["STATUS_SSL_CERTFILE"] = files["certificate"]
        os.environ["STATUS_SSL_KEYFILE"] = files["key"]
        os.chdir(root)
        print("[CloudTIX Status] Lokaler Verlauf: status-data/status_history.db", flush=True)
        print("[CloudTIX Status] Fuer Vercel: STATUS_BOT_URL = " + config["STATUS_PUBLIC_URL"], flush=True)
        print("[CloudTIX Status] Oeffentliches Vertrauenszertifikat: status-data/tls/ca.pem -> Vercel STATUS_BOT_TLS_CA_CERT", flush=True)
        print("[CloudTIX Status] HTTPS aktiv. Private Schluessel bleiben auf diesem Statusserver.", flush=True)
        os.execv(sys.executable, [sys.executable, "-u", str(root / "statusbot/status_bot.py")])
    except Exception as err:
        print("[CloudTIX Status] Start gestoppt: " + (str(err) if isinstance(err, ValueError) else type(err).__name__), flush=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
