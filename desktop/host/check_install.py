"""Check actual WSL files, permissions and dependencies before offering a start."""
import json
from pathlib import Path
import sys


def verify(expected, *, base=Path('/opt/cloudtix')):
    record = json.loads((base / 'installed.json').read_text(encoding='utf-8'))
    if record.get('stamp') != expected:
        raise RuntimeError('Andere oder unvollständige Paketversion')
    if (base / 'dashboard-installed').read_text().strip() != 'true':
        raise RuntimeError('Lokale Website ist noch nicht installiert')
    for name in ('app/bot/university_bot.py', 'app/desktop/host/runtime.py',
                 'app/self-test-tooling/typescript.js', 'node/bin/node',
                 'app/dashboard/.next/standalone/server.js',
                 'app/dashboard/.next/standalone/.next/BUILD_ID'):
        if not (base / name).is_file():
            raise RuntimeError('Notwendige Datei fehlt')
    for name in ('app/dashboard/.next/standalone/.next/static', 'app/dashboard/.next/standalone/public'):
        if not (base / name).is_dir():
            raise RuntimeError('Website-Dateien fehlen')
    from node_install import verify_runtime
    verify_runtime(base / 'node')
    import discord, fastapi, aiosqlite, psycopg, PIL, uvicorn, pydantic_settings, jinja2
    return True


if __name__ == '__main__':
    try:
        verify(sys.argv[1])
        print('CloudTIX-Installation vollständig geprüft.')
    except Exception as error:
        print('CloudTIX-Installation unvollständig: ' + type(error).__name__)
        sys.exit(1)
