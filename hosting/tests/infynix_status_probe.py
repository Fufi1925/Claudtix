"""Run the actual packaged status host with a local HTTPS readiness fixture."""
from __future__ import annotations

import argparse
import http.client
import http.server
import importlib.util
import json
import os
from pathlib import Path
import signal
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def free_port():
    with socket.socket() as handle:
        handle.bind(("127.0.0.1", 0))
        return handle.getsockname()[1]


def request(port, ca, path, hostname="status.example.test"):
    context = ssl.create_default_context(cafile=ca) if ca else ssl.create_default_context()
    with socket.create_connection(("127.0.0.1", port), timeout=3) as transport:
        with context.wrap_socket(transport, server_hostname=hostname) as secure:
            secure.sendall(("GET " + path + " HTTP/1.1\r\nHost: " + hostname + "\r\nConnection: close\r\n\r\n").encode())
            response = http.client.HTTPResponse(secure)
            response.begin()
            return response.status, json.loads(response.read())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--install", action="store_true")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cloudtix-status-host-") as temporary:
        folder = Path(temporary)
        server = folder / "server"; server.mkdir()
        spec = importlib.util.spec_from_file_location("fixture_tls", ROOT / "statusbot/tls.py")
        tls = importlib.util.module_from_spec(spec); spec.loader.exec_module(tls)
        fixture_port, port = free_port(), free_port()
        initial = tls.prepare_local_tls(folder / "initial", f"https://status.example.test:{port}")
        subprocess.run([sys.executable, str(ROOT / "hosting/infynix-status/package.py"), "--output", str(folder / "package"), "--public-url", f"https://status.example.test:{port}", "--initial-tls", str(Path(initial["ca"]).parent)], check=True)
        with zipfile.ZipFile(folder / "package/CloudTIX-Status-Infynix.zip") as archive:
            archive.extractall(server)
        fixture_tls = tls.prepare_local_tls(folder / "fixture", f"https://127.0.0.1:{fixture_port}")
        state = {"ready": True}

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_GET(self):
                body = json.dumps({"status": "ok" if state["ready"] else "unavailable", "backend_reachable": state["ready"], "backend_ready": state["ready"], "backend_authenticated": state["ready"]}).encode()
                self.send_response(200 if state["ready"] else 503)
                self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)

        fixture = http.server.ThreadingHTTPServer(("127.0.0.1", fixture_port), Handler)
        fixture_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        fixture_context.load_cert_chain(fixture_tls["certificate"], fixture_tls["key"])
        fixture.socket = fixture_context.wrap_socket(fixture.socket, server_side=True)
        threading.Thread(target=fixture.serve_forever, daemon=True).start()
        original_ca = ssl.get_default_verify_paths().cafile
        combined = folder / "fixture-trust.pem"
        combined.write_bytes((Path(original_ca).read_bytes() if original_ca else b"") + Path(fixture_tls["ca"]).read_bytes())
        config = {"STATUS_PUBLIC_URL": f"https://status.example.test:{port}", "PORT": port, "WEBSITE_URL": f"https://127.0.0.1:{fixture_port}", "STATUS_POLL_SECONDS": 15}
        (server / "status-config.example.json").write_text(json.dumps(config))
        env = {**os.environ, "STATUS_BOT_TOKEN": "", "TOKEN": "", "MAIN_BOT_URL": "", "DASHBOARD_API_KEY": "", "SERVER_PORT": str(port), "SSL_CERT_FILE": str(combined)}
        log = args.output / "host-probe.log"
        process = None

        def launch():
            with log.open("ab") as stream:
                return subprocess.Popen([sys.executable, str(server / "start.py"), *([] if args.install else ["--runtime-ready"])], cwd=server, env=env, stdout=stream, stderr=subprocess.STDOUT)

        def wait_ready():
            deadline = time.monotonic() + 120
            last = None
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise AssertionError("Status process exited; inspect host-probe.log")
                try:
                    ca = server / "status-data/tls/ca.pem"
                    if ca.is_file():
                        code, value = request(port, str(ca), "/status.json")
                        if code == 200 and value.get("components", {}).get("bot", {}).get("state") == "operational":
                            return value
                except (OSError, ValueError, http.client.HTTPException) as err:
                    last = type(err).__name__
                time.sleep(.2)
            raise AssertionError("Status was not ready: " + str(last))

        def stop():
            if process and process.poll() is None:
                process.send_signal(signal.SIGINT)
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill(); process.wait()

        try:
            process = launch(); value = wait_ready()
            assert set(value["components"]) == {"server", "website", "api", "bot"}
            assert all(component["state"] == "operational" for component in value["components"].values())
            ca = str(server / "status-data/tls/ca.pem")
            assert Path(ca).read_bytes() == Path(initial["ca"]).read_bytes()
            assert (server / "status-config.json").is_file()
            for trust, host in ((None, "status.example.test"), (ca, "wrong.example.test")):
                try:
                    request(port, trust, "/status.json", host)
                except ssl.SSLCertVerificationError:
                    pass
                else:
                    raise AssertionError("Untrusted or mismatched certificate accepted")
            time.sleep(.5)
            code, history = request(port, ca, "/history.json?hours=720")
            assert code == 200 and history["persistent"] and history["storage_mode"] == "local"
            assert all(rows[-1]["known_seconds"] > 0 for rows in history["components"].values())
            keys = {name: (server / "status-data/tls" / name).read_bytes() for name in ("ca.pem", "private-key.pem")}
            stop(); process = launch(); wait_ready()
            assert keys == {name: (server / "status-data/tls" / name).read_bytes() for name in keys}
            code, restored = request(port, ca, "/history.json?hours=720")
            assert code == 200 and all(rows[-1]["known_seconds"] > 0 for rows in restored["components"].values())
            # Real Node/Undici trust path used by the Vercel status route.
            probe = ROOT / "dashboard/tests/status-monitor-tls.test.cjs"
            subprocess.run(["node", str(probe)], cwd=ROOT / "dashboard", env={**os.environ, "STATUS_TLS_TEST_URL": f"https://127.0.0.1:{fixture_port}", "STATUS_TLS_TEST_CA": fixture_tls["ca"]}, check=True)
            result = {"packaged_host_started": True, "preconfigured_first_start": True, "private_tls_seed_installed_once": True, "first_dependency_install_tested": args.install, "without_discord_token": True, "four_components_observed": True, "local_history_recorded": True, "history_survives_restart": True, "ca_and_keys_survive_restart": True, "untrusted_ca_rejected": True, "wrong_hostname_rejected": True, "vercel_undici_trust_verified": True, "external_database": False, "production_secrets_used": False}
            (args.output / "host-probe.json").write_text(json.dumps(result, indent=2)); print(json.dumps(result))
        finally:
            stop()
            fixture.shutdown(); fixture.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
