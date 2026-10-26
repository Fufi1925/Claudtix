"""Restore verified public CloudTIX release files, then install/start the bot.

Stdlib only: usable from an empty Python hosting directory. No credentials are
embedded. Existing runtime state is never part of the release archive.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import tempfile
import urllib.parse
import urllib.request
import zipfile

MAX_DOWNLOAD = 200_000_000
MAX_UNPACKED = 250_000_000
CORE = {"bot/university_bot.py", "bot/requirements.txt", "louckup/requirements.txt",
        "requirements-release.lock", "hosting/wispbyte/start.sh", "hosting/wispbyte/bootstrap.py",
        "tools/aiven_deploy_backup.py", "hosting/wispbyte/source-manifest.json"}
EXTRAS = {"requirements-release.lock", "self-test-sources.zip", "self-test-tooling/typescript.js",
          "tools/aiven_deploy_backup.py", "tools/freeze_history.py", "WISPBYTE_SETUP.md",
          "FREE_HOSTING_VARIABLES.md", "FREE_HOSTING_LIMITATIONS.md"}


class RestoreError(RuntimeError):
    pass


def safe_member(name):
    path = PurePosixPath(name)
    if not name or path.is_absolute() or path.as_posix() != name or ".." in path.parts or "\\" in name:
        return False
    if name == "hosting/wispbyte/.env.example":
        return True
    if any(part.lower().startswith('.env') or part in {'.git', '.ssh', '.venv', 'node_modules', '__pycache__'} for part in path.parts):
        return False
    if path.suffix.lower() in {'.db', '.sqlite', '.sqlite3', '.pem', '.key', '.p12', '.pfx', '.log'}:
        return False
    if name == 'bot/db/_db.py' or name.startswith('bot/data/cards/'):
        return True
    if name.startswith('bot/tests/') and path.suffix in {'.py', '.json', '.js'}:
        return True
    if any(part in {'db', 'data', 'jsondb', 'instructions', 'backups'} for part in path.parts):
        return False
    if name in {'bot/ignore.json', 'bot/channels.json'}:
        return False
    return name in EXTRAS or name.startswith(('bot/', 'louckup/', 'hosting/wispbyte/', 'dashboard/public/'))


def reject_symlinks(root, target):
    for path in (target, *target.parents):
        if path == root:
            return
        if path.is_symlink():
            raise RestoreError('Ein Zielpfad ist verknüpft; vor Wiederherstellung prüfen: ' + str(target.relative_to(root)))
    raise RestoreError('Ziel liegt außerhalb des Projektverzeichnisses.')


class HTTPSRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, newurl):
        url = urllib.parse.urlsplit(newurl)
        if url.scheme != 'https' or url.username or url.password or not (
            url.hostname == 'github.com' or (url.hostname or '').endswith('.githubusercontent.com')
        ):
            raise RestoreError('Unerwartetes Downloadziel.')
        return super().redirect_request(request, fp, code, message, headers, newurl)


def restore(root, url, expected_sha, *, opener=None):
    root = Path(root).resolve()
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != 'https' or parsed.netloc != 'github.com' or not parsed.path.startswith('/Fufi1925/Claudtix/releases/download/') or parsed.query or parsed.fragment:
        raise RestoreError('Nur die öffentliche CloudTIX-GitHub-Release-URL ist erlaubt.')
    if len(expected_sha) != 64 or any(c not in '0123456789abcdef' for c in expected_sha):
        raise RestoreError('Ungültige SHA256-Prüfsumme.')
    marker = root / '.cloudtix-botkeep-source.json'
    if marker.is_file() and not marker.is_symlink() and marker.stat().st_size <= 2_000_000:
        try:
            cached = json.loads(marker.read_text())
            files = cached.get('files', []) if isinstance(cached, dict) else []
            if isinstance(files, list) and files and all(isinstance(name, str) for name in files) and cached.get('sha256') == expected_sha and CORE <= set(files) and all(safe_member(name) and (root / name).is_file() for name in files):
                return False
        except (OSError, ValueError, TypeError):
            pass
    if marker.is_symlink():
        raise RestoreError('Der Wiederherstellungsmarker ist verknüpft.')
    opener = opener or urllib.request.build_opener(HTTPSRedirects())
    # Staging and archive are removed before pip/Node installation to leave disk headroom.
    with tempfile.TemporaryDirectory(prefix='.cloudtix-restore-', dir=root) as folder:
        folder = Path(folder); archive = folder / 'source.zip'; staging = folder / 'source'
        digest = hashlib.sha256(); size = 0
        with opener.open(url, timeout=60) as response, archive.open('wb') as output:
            while chunk := response.read(64 * 1024):
                size += len(chunk)
                if size > MAX_DOWNLOAD:
                    raise RestoreError('Download überschreitet das Quellenlimit.')
                digest.update(chunk); output.write(chunk)
        if digest.hexdigest() != expected_sha:
            raise RestoreError('ZIP-Prüfsumme falsch; keine Quelldateien ersetzt.')
        with zipfile.ZipFile(archive) as bundle:
            members = bundle.infolist(); names = [item.filename for item in members]
            if len(names) != len(set(names)) or len(names) > 10_000 or not CORE <= set(names):
                raise RestoreError('Unvollständiges oder mehrdeutiges Quellpaket.')
            if sum(item.file_size for item in members) > MAX_UNPACKED:
                raise RestoreError('Entpackte Quellen überschreiten das Größenlimit.')
            for item in members:
                if not safe_member(item.filename) or stat.S_ISLNK(item.external_attr >> 16):
                    raise RestoreError('Unerlaubter Archivpfad: ' + item.filename)
                reject_symlinks(root, root / item.filename)
            bundle.extractall(staging)
            manifest = json.loads((staging / 'hosting/wispbyte/source-manifest.json').read_text())
            if not isinstance(manifest, dict) or not set(manifest) <= set(names):
                raise RestoreError('Ungültiges Quellenmanifest.')
            for name, checksum in manifest.items():
                if hashlib.sha256((staging / name).read_bytes()).hexdigest() != checksum:
                    raise RestoreError('Quelldatei stimmt nicht mit Manifest überein: ' + name)
            # The bot is not started until all files have passed validation.
            for name in names:
                target = root / name; target.parent.mkdir(parents=True, exist_ok=True)
                reject_symlinks(root, target)
                os.replace(staging / name, target)
        temporary_marker = folder / 'marker.json'
        temporary_marker.write_text(json.dumps({'sha256': expected_sha, 'files': names}))
        os.replace(temporary_marker, marker)
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', required=True)
    parser.add_argument('--sha256', required=True)
    args = parser.parse_args()
    root = Path.cwd().resolve()
    changed = restore(root, args.url, args.sha256)
    print('[Botkeep] Vollständige Quellen verifiziert und wiederhergestellt.' if changed else '[Botkeep] Verifizierte Quellen bereits vorhanden; kein erneuter Download.', flush=True)
    launcher = root / 'hosting/wispbyte/start.sh'
    subprocess.run(['bash', str(launcher), '--install'], check=True, cwd=root)
    os.execvp('bash', ['bash', str(launcher), '--start'])


if __name__ == '__main__':
    try:
        main()
    except RestoreError as error:
        raise SystemExit('[Botkeep] ' + str(error))
    except Exception as error:
        # No environment values or signed redirect URLs in logs.
        raise SystemExit('[Botkeep] Wiederherstellung/Installation gestoppt (' + type(error).__name__ + ').')
