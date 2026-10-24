"""Build a credential-free, self-contained Windows x64 launcher using Go."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / 'desktop'
BLOCKED = {'.git', '.venv', '__pycache__', 'node_modules', '.next', 'standalone', 'jsondb', 'instructions', 'backups', 'data', 'db'}
TOP_FILES = {'.env.example', 'LICENSE', 'Dockerfile', 'docker-compose.yml', 'railway.toml', 'requirements-release.lock', 'start.sh', 'README.md', 'SECURITY.md', 'ARCHITECTURE.md', 'RAILWAY_DEPLOYMENT.md'}


def allowed(name):
    path = Path(name)
    parts = path.parts
    if not parts or any(p in BLOCKED or p.startswith('.env') for p in parts):
        return name == '.env.example'
    if path.suffix.lower() in {'.db', '.sqlite', '.sqlite3', '.key', '.pem', '.p12', '.pfx', '.log', '.pyc', '.zip', '.exe'}:
        return False
    if name in {'bot/ignore.json', 'bot/channels.json'}:
        return False
    if name in TOP_FILES:
        return True
    if parts[0] in {'bot', 'dashboard', 'louckup', 'statusbot', 'lavalink', 'tools', 'docs', '.github'}:
        return True
    return name.startswith('desktop/host/') or name == 'desktop/runtimes.json'


def source_files():
    tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
    # New host scripts may be packaged before the first commit; everything else
    # must be tracked. No recursive workspace/glob packing of secrets or uploads.
    candidates = set(tracked) | {p.relative_to(ROOT).as_posix() for p in (DESKTOP / 'host').glob('*') if p.is_file()} | {'desktop/runtimes.json'}
    for name in sorted(candidates):
        source = ROOT / name
        if allowed(name) and source.is_file() and not source.is_symlink():
            yield name, source
    # Only the shipped card assets from bot/data; no downloaded user avatars.
    for name in sorted(tracked):
        if name.startswith('bot/data/cards/'):
            yield name, ROOT / name


def build_payload():
    # PC bundles have no .git at runtime; include this commit in the tester log.
    subprocess.run([sys.executable, '-X', 'utf8', str(ROOT / 'tools/freeze_history.py')], cwd=ROOT, check=True)
    payload = DESKTOP / 'payload'
    payload.mkdir(exist_ok=True)
    archive = payload / 'app.zip'
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as output:
        for name, source in source_files():
            # Stable metadata makes the payload hash reproducible across builds.
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            content = source.read_bytes()
            if source.suffix == '.sh':
                content = content.replace(b'\r\n', b'\n')
            output.writestr(info, content)
    fields = []
    for line in (ROOT / '.env.example').read_text(encoding='utf-8').splitlines():
        match = re.match(r'^([A-Za-z_][A-Za-z_0-9]*)=', line)
        if match:
            fields.append(match[1])
    fields.extend(['RAILWAY_ENVIRONMENT_ID', 'RAILWAY_SERVICE_ID', 'OAUTH_TOKEN_SECRET'])
    (payload / 'fields.json').write_text(json.dumps(sorted(set(fields))))
    (payload / 'version.txt').write_text(subprocess.check_output(['git', 'rev-parse', '--short=12', 'HEAD'], cwd=ROOT).decode().strip())
    return archive


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--go', default='go', help='Actual Go compiler executable')
    parser.add_argument('--output', type=Path, default=ROOT.parent / 'artifacts' / 'CloudTIX-PC-Host-v10.exe')
    parser.add_argument('--payload-only', action='store_true')
    args = parser.parse_args()
    archive = build_payload()
    print(f'Source payload: {archive.stat().st_size // 1024} KiB')
    if args.payload_only:
        return
    args.output = args.output.resolve()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, GOOS='windows', GOARCH='amd64', CGO_ENABLED='0')
    subprocess.run([args.go, 'build', '-trimpath', '-ldflags=-s -w -H=windowsgui', '-o', str(args.output), '.'], cwd=DESKTOP, env=env, check=True)
    digest = hashlib.sha256(args.output.read_bytes()).hexdigest()
    args.output.with_suffix('.exe.sha256').write_text(f'{digest}  {args.output.name}\n')
    (args.output.parent / 'START-HIER.txt').write_bytes((DESKTOP / 'START-HIER.txt').read_bytes())
    print(f'Built {args.output} ({args.output.stat().st_size // 1024} KiB), SHA256 {digest}')


if __name__ == '__main__':
    main()
