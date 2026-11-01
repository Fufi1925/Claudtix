"""Single-file CloudTIX status launcher. Fetch the kostenlos branch on every start."""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import sys
import tempfile
import urllib.request
from urllib.parse import urlsplit
import zipfile

REPOSITORY = "Fufi1925/Claudtix"
BRANCH = "kostenlos"
MAX_ARCHIVE = 256 * 1024 * 1024
MAX_EXPANDED = 1024 * 1024 * 1024
REQUIRED = (
    "statusbot/status_bot.py", "statusbot/history.py", "statusbot/tls.py",
    "hosting/infynix-status/run_checkout.py", "hosting/infynix-status/start.py",
    "statusbot/requirements.txt", "requirements-release.lock",
    "bot/utils/message_builder.py", "bot/utils/message_colors.py",
    "bot/utils/links.py", "bot/utils/gateway_presence.py",
    "bot/assets/emojis/cloudtix/emojis.json",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(256 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


class GitHubRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, new_url):
        target = urlsplit(new_url)
        if target.scheme != "https" or target.hostname not in {"api.github.com", "github.com", "codeload.github.com"} or target.username or target.password or target.port not in (None, 443):
            raise ValueError("Unerwartete GitHub-Weiterleitung")
        redirected = super().redirect_request(request, fp, code, message, headers, new_url)
        if redirected is not None and urlsplit(request.full_url).netloc != target.netloc:
            redirected.remove_header("Authorization")
        return redirected


def github_token(home: Path) -> str:
    token = os.getenv("GITHUB_TOKEN", "").strip()
    config = home / "status-config.json"
    if not token and config.is_file():
        value = json.loads(config.read_text())
        if not isinstance(value, dict):
            raise ValueError("status-config.json muss ein JSON-Objekt enthalten")
        token = str(value.get("GITHUB_TOKEN") or "").strip()
    if "\n" in token or "\r" in token:
        raise ValueError("Ungueltiges GITHUB_TOKEN-Format")
    return token


def request(url: str, token: str = ""):
    headers = {"User-Agent": "CloudTIX-Status-Launcher", "Accept": "application/vnd.github+json"}
    if token:
        if urlsplit(url).hostname != "api.github.com":
            raise ValueError("GitHub-Token nur fuer die GitHub-API erlaubt")
        headers["Authorization"] = "Bearer " + token
    return urllib.request.Request(url, headers=headers)


def open_request(value, timeout):
    return urllib.request.build_opener(GitHubRedirect()).open(value, timeout=timeout)


def get_json(url: str, token: str = "") -> dict:
    with open_request(request(url, token), timeout=20) as response:
        data = response.read(1024 * 1024 + 1)
    if len(data) > 1024 * 1024:
        raise ValueError("GitHub-Antwort zu gross")
    return json.loads(data)


def resolve_head(token: str = "") -> str:
    value = get_json(f"https://api.github.com/repos/{REPOSITORY}/commits/{BRANCH}", token)
    commit = value.get("sha", "")
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("GitHub hat keinen gueltigen Commit fuer kostenlos geliefert")
    return commit


def download(commit: str, target: Path, token: str = "") -> None:
    value = request(f"https://api.github.com/repos/{REPOSITORY}/zipball/{commit}", token)
    size = 0
    with open_request(value, timeout=90) as response, target.open("xb") as handle:
        while chunk := response.read(256 * 1024):
            size += len(chunk)
            if size > MAX_ARCHIVE:
                raise ValueError("GitHub-Archiv zu gross")
            handle.write(chunk)


def extract(archive: Path, destination: Path, commit: str) -> dict:
    expected = None
    manifest = {}
    total = 0
    with zipfile.ZipFile(archive) as source:
        entries = source.infolist()
        if len(entries) > 40000:
            raise ValueError("Zu viele Archiveintraege")
        for entry in entries:
            path = PurePosixPath(entry.filename)
            if expected is None and path.parts:
                candidate = path.parts[0]
                valid = candidate.lower() == "claudtix-" + commit or any(candidate.lower() == "fufi1925-claudtix-" + commit[:length] for length in range(7, 41))
                if not valid:
                    raise ValueError("GitHub-Archiv passt nicht zum angefragten Commit")
                expected = candidate
            mode = entry.external_attr >> 16
            if (path.is_absolute() or ".." in path.parts or not path.parts or path.parts[0] != expected
                    or "\\" in entry.filename or str(path) != entry.filename.rstrip("/")
                    or stat.S_ISLNK(mode) or (stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR))):
                raise ValueError("Unsicherer GitHub-Archiveintrag")
            relative = PurePosixPath(*path.parts[1:])
            if not path.parts[1:]:
                continue
            target = destination.joinpath(*relative.parts)
            if entry.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            name = str(relative)
            if name in manifest:
                raise ValueError("Doppelter GitHub-Archiveintrag")
            total += entry.file_size
            if total > MAX_EXPANDED or entry.file_size > MAX_ARCHIVE:
                raise ValueError("Entpacktes GitHub-Archiv zu gross")
            target.parent.mkdir(parents=True, exist_ok=True)
            with source.open(entry) as inp, target.open("xb") as out:
                shutil.copyfileobj(inp, out, 256 * 1024)
            target.chmod(0o755 if mode & 0o111 else 0o644)
            manifest[name] = sha256(target)
    if not all(name in manifest for name in REQUIRED):
        raise ValueError("Unvollstaendiger Status-Quellstand")
    # Parse the entry points before making the candidate active, without importing
    # the main bot, reading a configuration, or logging in to Discord.
    for name in manifest:
        if (name.startswith("statusbot/") or name.startswith("hosting/infynix-status/")) and name.endswith(".py"):
            compile((destination / name).read_bytes(), name, "exec")
    return manifest


def verified(cache: Path, commit: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Ungueltiger lokaler Commit")
    source = cache / "releases" / commit
    record = json.loads((cache / "manifests" / (commit + ".json")).read_text())
    if source.is_symlink() or record.get("commit") != commit or record.get("branch") != BRANCH:
        raise ValueError("Ungueltiger lokaler Quellstand")
    files = record.get("files", {})
    if not all(name in files for name in REQUIRED):
        raise ValueError("Unvollstaendiger lokaler Quellstand")
    for name, digest in files.items():
        path = PurePosixPath(name)
        if path.is_absolute() or ".." in path.parts or str(path) != name:
            raise ValueError("Ungueltiger lokaler Quellpfad")
        target = source.joinpath(*path.parts)
        if not target.resolve().is_relative_to(source.resolve()) or target.is_symlink() or not target.is_file() or sha256(target) != digest:
            raise ValueError("Lokaler GitHub-Quellstand wurde veraendert")
    return source


def current(cache: Path) -> tuple[str, Path]:
    value = json.loads((cache / "current.json").read_text())
    if value.get("branch") != BRANCH:
        raise ValueError("Lokaler Cache gehoert nicht zu kostenlos")
    commit = value["commit"]
    return commit, verified(cache, commit)


def write_json(path: Path, value: dict) -> None:
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as temporary:
        json.dump(value, temporary, sort_keys=True)
    os.replace(temporary.name, path)


def update(home: Path) -> tuple[str, Path]:
    cache = home / ".status-source"
    if cache.is_symlink():
        raise ValueError("Verknuepfter Quellcache wird nicht verwendet")
    cache.mkdir(mode=0o700, exist_ok=True)
    for directory in (cache / "releases", cache / "manifests"):
        if directory.is_symlink():
            raise ValueError("Verknuepfte Quellverzeichnisse werden nicht verwendet")
        directory.mkdir(exist_ok=True)
    with (cache / "update.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        try:
            token = github_token(home)
            commit = resolve_head(token)
            try:
                source = verified(cache, commit)
            except (OSError, ValueError, KeyError):
                with tempfile.TemporaryDirectory(prefix=".download-", dir=cache) as temporary:
                    staging = Path(temporary)
                    archive = staging / "source.zip"
                    print("[CloudTIX Status] GitHub kostenlos: Quellstand " + commit[:12] + " laden.", flush=True)
                    download(commit, archive, token)
                    source = staging / "source"
                    source.mkdir()
                    files = extract(archive, source, commit)
                    target = cache / "releases" / commit
                    if target.exists():
                        # Preserve an altered source cache rather than overwriting it.
                        quarantine = cache / "quarantine"
                        if quarantine.is_symlink():
                            raise ValueError("Verknuepftes Quarantaeneverzeichnis")
                        quarantine.mkdir(exist_ok=True)
                        target.rename(quarantine / (commit + "-" + staging.name))
                    os.replace(source, target)
                    write_json(cache / "manifests" / (commit + ".json"), {"commit": commit, "branch": BRANCH, "archive_sha256": sha256(archive), "files": files})
                    source = verified(cache, commit)
            write_json(cache / "current.json", {"commit": commit, "branch": BRANCH})
            print("[CloudTIX Status] Aktueller GitHub-Stand: kostenlos / " + commit[:12], flush=True)
            return commit, source
        except Exception as error:
            try:
                commit, source = current(cache)
            except (OSError, ValueError, KeyError):
                raise ValueError("GitHub-Update fehlgeschlagen; noch kein gepruefter lokaler Stand. Fuer das private Repository GITHUB_TOKEN mit Leserechten in status-config.json oder im Panel setzen (" + type(error).__name__ + ")") from None
            print("[CloudTIX Status] GitHub gerade nicht aktualisierbar (" + type(error).__name__ + "); gepruefter lokaler Stand " + commit[:12] + " wird verwendet.", flush=True)
            return commit, source


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check-update", action="store_true")
    args = parser.parse_args()
    home = Path(__file__).resolve().parent
    try:
        commit, source = update(home)
        if args.check_update:
            print("[CloudTIX Status] Vollstaendiger Quellstand geprueft; kein Bot gestartet.")
            return 0
        env = {**os.environ, "CLOUDTIX_STATUS_SOURCE_COMMIT": commit, "PYTHONDONTWRITEBYTECODE": "1", "PYTHONUNBUFFERED": "1"}
        env.pop("GITHUB_TOKEN", None)
        command = [sys.executable, "-B", str(source / "hosting/infynix-status/run_checkout.py"), "--home", str(home), "--source", str(source)]
        os.execve(sys.executable, command, env)
    except Exception as error:
        print("[CloudTIX Status] Start gestoppt: " + (str(error) if isinstance(error, ValueError) else type(error).__name__), flush=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
