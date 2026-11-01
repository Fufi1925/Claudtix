"""Rootless status package, local data preservation and scoped TLS trust."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import sqlite3
import ssl
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


start = module("status_start", ROOT / "hosting/infynix-status/start.py")
pack = module("status_package", ROOT / "hosting/infynix-status/package.py")
tls = module("status_tls", ROOT / "statusbot/tls.py")


class InfynixStatusTests(unittest.TestCase):
    def test_first_start_creates_only_private_config_and_preserves_existing_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "status-config.example.json").write_text('{"STATUS_PUBLIC_URL":""}')
            (root / "status-data").mkdir()
            original = root / "status-data/status_history.db"
            original.write_bytes(b"existing-history")
            with self.assertRaisesRegex(ValueError, "angelegt"):
                start.configuration(root)
            self.assertEqual(original.read_bytes(), b"existing-history")
            self.assertEqual((root / "status-config.json").stat().st_mode & 0o777, 0o600)
            config = {"STATUS_PUBLIC_URL": "https://status.example.test:12345", "GITHUB_TOKEN": "synthetic-repository-token"}
            (root / "status-config.json").write_text(json.dumps(config))
            value = start.configuration(root)
            self.assertEqual(value["PORT"], "12345")
            self.assertEqual(value["WEBSITE_URL"], "https://cloudtix.vercel.app")
            self.assertNotIn("DASHBOARD_API_KEY", value)
            self.assertNotIn("GITHUB_TOKEN", value)

    def test_configuration_rejects_sftp_credentials_and_bad_ports(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for url in ("sftp://node.example.test:43817", "https://user:password@status.example.test", "http://status.example.test", "https://status.example.test/path"):
                (root / "status-config.json").write_text(json.dumps({"STATUS_PUBLIC_URL": url}))
                with self.assertRaises(ValueError):
                    start.configuration(root)

    def test_tls_reuses_ca_and_server_keys_and_requires_hostname_validation(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            files = tls.prepare_local_tls(root, "https://status.example.test:12345")
            before = {name: Path(path).read_bytes() for name, path in files.items()}
            tls.prepare_local_tls(root, "https://status.example.test:12345")
            self.assertEqual(before, {name: Path(path).read_bytes() for name, path in files.items()})
            self.assertEqual(Path(files["key"]).stat().st_mode & 0o777, 0o600)
            self.assertEqual(Path(files["ca_key"]).stat().st_mode & 0o777, 0o600)
            context = ssl.create_default_context(cafile=files["ca"])
            self.assertTrue(context.check_hostname)
            self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
            tls.prepare_local_tls(root, "https://other-status.example.test:12345")
            self.assertEqual(Path(files["ca"]).read_bytes(), before["ca"])
            self.assertNotEqual(Path(files["certificate"]).read_bytes(), before["certificate"])

    def test_package_contains_no_database_secrets_or_main_bot_and_update_preserves_data(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            result = pack.package(root / "output")
            target = root / "server"; target.mkdir()
            (target / "status-data").mkdir()
            data = target / "status-data/status_history.db"
            db = sqlite3.connect(data); db.execute("CREATE TABLE test(value)"); db.execute("INSERT INTO test VALUES ('preserved')"); db.commit(); db.close()
            config = target / "status-config.json"; config.write_text('{"private":"not-in-archive"}')
            with zipfile.ZipFile(result["archive"]) as archive:
                names = archive.namelist()
                self.assertIn("start.py", names)
                self.assertIn("statusbot/message_colors.py", names)
                self.assertFalse(any(name.startswith("status-data/") or name == "status-config.json" or name.startswith("bot/") for name in names))
                archive.extractall(target)
            self.assertEqual(config.read_text(), '{"private":"not-in-archive"}')
            db = sqlite3.connect(data); self.assertEqual(db.execute("SELECT value FROM test").fetchone()[0], "preserved"); db.close()


if __name__ == "__main__":
    unittest.main()
