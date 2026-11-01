"""Actual GitHub download and two starts, with no production or Discord credentials."""
from __future__ import annotations

import argparse
import http.server
import importlib.util
import json
import os
from pathlib import Path
import signal
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import threading
import time

from infynix_status_probe import free_port, request

ROOT = Path(__file__).resolve().parents[2]


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value)
    return value


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(); args.output.mkdir(parents=True, exist_ok=True)
    tls = module("probe_tls", ROOT / "statusbot/tls.py")
    launcher = module("probe_launcher", ROOT / "hosting/infynix-status/github_start.py")
    with tempfile.TemporaryDirectory(prefix="cloudtix-status-github-") as temporary:
        home = Path(temporary); port, fixture_port = free_port(), free_port()
        (home / "start.py").write_bytes((ROOT / "hosting/infynix-status/github_start.py").read_bytes())
        files = tls.prepare_local_tls(home / "status-data", f"https://status.example.test:{port}")
        fixture_tls = tls.prepare_local_tls(home / "fixture", f"https://127.0.0.1:{fixture_port}")
        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass
            def do_GET(self):
                payload = json.dumps({"status": "ok", "backend_reachable": True, "backend_ready": True, "backend_authenticated": True}).encode()
                self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(payload))); self.end_headers(); self.wfile.write(payload)
        fixture = http.server.ThreadingHTTPServer(("127.0.0.1", fixture_port), Handler)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); context.load_cert_chain(fixture_tls["certificate"], fixture_tls["key"])
        fixture.socket = context.wrap_socket(fixture.socket, server_side=True)
        threading.Thread(target=fixture.serve_forever, daemon=True).start()
        config = {"STATUS_PUBLIC_URL": f"https://status.example.test:{port}", "PORT": port, "WEBSITE_URL": f"https://127.0.0.1:{fixture_port}", "STATUS_POLL_SECONDS": 15}
        (home / "status-config.json").write_text(json.dumps(config))
        original_config = (home / "status-config.json").read_bytes()
        db = sqlite3.connect(home / "status-data/status_history.db"); db.execute("CREATE TABLE user_marker(value)"); db.execute("INSERT INTO user_marker VALUES ('preserved')"); db.commit(); db.close()
        original_keys = {name: Path(files[name]).read_bytes() for name in ("ca", "key")}
        original_ca = ssl.get_default_verify_paths().cafile
        bundle = home / "fixture-trust.pem"
        bundle.write_bytes((Path(original_ca).read_bytes() if original_ca else b"") + Path(fixture_tls["ca"]).read_bytes())
        env = {**os.environ, "STATUS_BOT_TOKEN": "", "TOKEN": "", "MAIN_BOT_URL": "", "DASHBOARD_API_KEY": "", "SERVER_PORT": str(port), "SSL_CERT_FILE": str(bundle)}
        log = args.output / "github-runtime.log"
        process = None
        def launch():
            with log.open("ab") as stream:
                return subprocess.Popen([sys.executable, str(home / "start.py")], cwd=home, env=env, stdout=stream, stderr=subprocess.STDOUT)
        def wait():
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise AssertionError("GitHub starter exited; inspect github-runtime.log")
                try:
                    code, data = request(port, files["ca"], "/status.json")
                    if code == 200 and data.get("components", {}).get("bot", {}).get("state") == "operational":
                        return
                except (OSError, ValueError):
                    pass
                time.sleep(.25)
            raise AssertionError("GitHub status runtime did not become ready")
        def stop():
            if process and process.poll() is None:
                process.send_signal(signal.SIGINT)
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill(); process.wait()
        try:
            process = launch(); wait()
            commit, source = launcher.current(home / ".status-source")
            assert commit == launcher.resolve_head()
            assert (source / "bot/assets/emojis/cloudtix/neutral/emojis.json").is_file()
            assert (source / "statusbot/status_bot.py").is_file()
            time.sleep(.5)
            _, first = request(port, files["ca"], "/history.json?hours=720")
            assert all(days[-1]["known_seconds"] > 0 for days in first["components"].values())
            stop(); process = launch(); wait()
            assert launcher.current(home / ".status-source")[0] == commit
            assert (home / "status-config.json").read_bytes() == original_config
            assert original_keys == {name: Path(files[name]).read_bytes() for name in original_keys}
            db = sqlite3.connect(home / "status-data/status_history.db"); assert db.execute("SELECT value FROM user_marker").fetchone()[0] == "preserved"; db.close()
            assert log.read_text().count("Quellstand " + commit[:12] + " laden.") == 1
            record = json.loads((home / ".status-source/manifests" / (commit + ".json")).read_text())
            result = {"commit": commit, "branch": "kostenlos", "downloaded_actual_github_source": True, "verified_files": len(record["files"]), "source_bytes": sum((source / name).stat().st_size for name in record["files"]), "archive_sha256": record["archive_sha256"], "full_emoji_assets_present": True, "original_source_hashes_verified": True, "two_https_starts": True, "unchanged_commit_downloaded_once": True, "existing_config_preserved": True, "existing_database_marker_preserved": True, "existing_tls_keys_preserved": True, "local_daily_history_recorded": True, "discord_login_performed": False}
            (args.output / "github-runtime.json").write_text(json.dumps(result, indent=2)); print(json.dumps(result))
        finally:
            stop(); fixture.shutdown(); fixture.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
