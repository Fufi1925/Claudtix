"""Atomic GitHub updates must never replace local config, history or TLS material."""
from __future__ import annotations

import hashlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import urllib.error
import zipfile

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("status_github", ROOT / "hosting/infynix-status/github_start.py")
launcher = importlib.util.module_from_spec(spec); spec.loader.exec_module(launcher)


def archive(commit, text="old", extra=None):
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as target:
        for name in launcher.REQUIRED:
            target.writestr("Claudtix-" + commit + "/" + name, "# " + text + "\n" if name.endswith(".py") else text)
        target.writestr("Claudtix-" + commit + "/bot/assets/emojis/cloudtix/test-image.png", b"artwork")
        if extra:
            target.writestr(*extra)
    return data.getvalue()


class GitHubStatusTests(unittest.TestCase):
    def update(self, home, commit, content):
        def download(_commit, target, token=""):
            self.assertEqual(_commit, commit)
            target.write_bytes(content)
        with patch.object(launcher, "resolve_head", return_value=commit), patch.object(launcher, "download", side_effect=download):
            return launcher.update(home)

    def test_latest_branch_source_and_artwork_are_byte_exact_and_user_files_survive(self):
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary)
            for name in ("status-config.json", "status-data/status_history.db", "status-data/tls/private-key.pem", ".venv-status/keep"):
                target = home / name; target.parent.mkdir(parents=True, exist_ok=True); target.write_text('{"STATUS_BOT_TOKEN":"synthetic-local-token"}' if name == "status-config.json" else "private-user-state")
            original = {str(path.relative_to(home)): hashlib.sha256(path.read_bytes()).hexdigest() for path in home.rglob("*") if path.is_file()}
            a, b = "a" * 40, "b" * 40
            _, first = self.update(home, a, archive(a))
            self.assertEqual((first / "bot/assets/emojis/cloudtix/test-image.png").read_bytes(), b"artwork")
            _, second = self.update(home, b, archive(b, "new"))
            self.assertEqual((second / "statusbot/status_bot.py").read_text(), "# new\n")
            self.assertTrue(first.is_dir())
            self.assertEqual(launcher.current(home / ".status-source")[0], b)
            for name, digest in original.items():
                self.assertEqual(hashlib.sha256((home / name).read_bytes()).hexdigest(), digest)

    def test_unchanged_commit_avoids_download_and_corrupt_cache_is_not_run_offline(self):
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary); commit = "a" * 40
            _, source = self.update(home, commit, archive(commit))
            with patch.object(launcher, "resolve_head", return_value=commit), patch.object(launcher, "download") as fetch:
                self.assertEqual(launcher.update(home)[0], commit)
                fetch.assert_not_called()
            with patch.object(launcher, "resolve_head", side_effect=urllib.error.URLError("offline")):
                self.assertEqual(launcher.update(home)[0], commit)
                (source / "statusbot/status_bot.py").write_text("tampered")
                with self.assertRaisesRegex(ValueError, "kein gepruefter"):
                    launcher.update(home)

    def test_failed_update_keeps_verified_previous_version_and_rejects_traversal(self):
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary); a, b = "a" * 40, "b" * 40
            self.update(home, a, archive(a))
            bad = archive(b, extra=("Claudtix-" + b + "/../../outside", "malicious"))
            self.assertEqual(self.update(home, b, bad)[0], a)
            self.assertFalse((home / "outside").exists())
            self.assertFalse((home / ".status-source/releases" / b).exists())
            self.assertEqual(launcher.current(home / ".status-source")[0], a)

    def test_first_start_requires_valid_complete_source_and_wont_use_main(self):
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary)
            commit = "a" * 40
            for data in (b"bad archive", archive(commit, extra=("Claudtix-main/source", "wrong branch"))):
                with self.assertRaises(ValueError):
                    self.update(home, commit, data)
            self.assertEqual(launcher.BRANCH, "kostenlos")
            with patch.object(launcher, "get_json", return_value={"sha": "refs/heads/main"}):
                with self.assertRaises(ValueError):
                    launcher.resolve_head()

    def test_private_credentials_stay_scoped_and_api_archive_prefix_is_supported(self):
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary)
            (home / "status-config.json").write_text('{"GITHUB_TOKEN":"synthetic-read-only-token"}')
            with patch.dict(launcher.os.environ, {"GITHUB_TOKEN": ""}):
                token = launcher.github_token(home)
                self.assertEqual(token, "synthetic-read-only-token")
            request = launcher.request("https://api.github.com/repos/Fufi1925/Claudtix", token)
            self.assertEqual(request.get_header("Authorization"), "Bearer synthetic-read-only-token")
            redirect = launcher.GitHubRedirect().redirect_request(request, None, 302, "Found", {}, "https://codeload.github.com/Fufi1925/Claudtix/legacy.zip/sha")
            self.assertIsNone(redirect.get_header("Authorization"))
            with self.assertRaises(ValueError):
                launcher.GitHubRedirect().redirect_request(request, None, 302, "Found", {}, "https://untrusted.test/archive.zip")
            with self.assertRaises(ValueError):
                launcher.request("https://codeload.github.com/archive", token)
            commit = "a" * 40
            content = io.BytesIO()
            with zipfile.ZipFile(io.BytesIO(archive(commit))) as old, zipfile.ZipFile(content, "w") as target:
                for name in old.namelist():
                    target.writestr(name.replace("Claudtix-" + commit, "Fufi1925-Claudtix-" + commit[:7]), old.read(name))
            self.assertEqual(self.update(home, commit, content.getvalue())[0], commit)

    def test_symlinks_are_rejected_before_a_release_becomes_active(self):
        with tempfile.TemporaryDirectory() as temporary:
            home = Path(temporary); commit = "a" * 40
            data = io.BytesIO(archive(commit))
            with zipfile.ZipFile(data, "a") as target:
                entry = zipfile.ZipInfo("Claudtix-" + commit + "/link")
                entry.external_attr = 0o120777 << 16
                target.writestr(entry, "/home/container/status-config.json")
            with self.assertRaises(ValueError):
                self.update(home, commit, data.getvalue())


if __name__ == "__main__":
    unittest.main()
