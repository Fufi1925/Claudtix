#!/usr/bin/env bash
# Invoked in the dedicated CloudTIX WSL distribution as root. No secrets here.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
umask 077
install -d -m 755 /var/lib/cloudtix
exec 9>/var/lib/cloudtix/install.lock
flock -n 9 || { echo '[Einrichtung] Eine andere CloudTIX-Einrichtung läuft noch. Bitte abwarten.'; exit 73; }
echo '[Einrichtung] Linux-Pakete installieren …'
apt-get -o Acquire::Retries=3 -o Acquire::http::Timeout=30 update -qq
apt-get -o DPkg::Lock::Timeout=120 -o Acquire::Retries=3 -o Acquire::http::Timeout=30 install -y --no-install-recommends python3 python3-venv python3-pip ca-certificates ffmpeg libopus0 fonts-dejavu-core curl xz-utils
id cloudtix >/dev/null 2>&1 || useradd --create-home --shell /bin/bash cloudtix
install -d -m 700 -o cloudtix -g cloudtix /opt/cloudtix /var/lib/cloudtix /var/lib/cloudtix/data
# This directory identifies our distro; unrelated WSL distributions are untouched.
printf 'CloudTIX Desktop v1\n' > /etc/cloudtix-desktop
python3 - "$1" <<'PY'
import pathlib, zipfile, stat
source = pathlib.Path(__import__('sys').argv[1])
root = pathlib.Path('/opt/cloudtix/app')
root.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(source) as archive:
    entries = archive.infolist()
    if len(entries) > 20000 or sum(e.file_size for e in entries) > 1024**3:
        raise ValueError('Paket zu groß')
    for entry in entries:
        name = pathlib.PurePosixPath(entry.filename)
        if name.is_absolute() or '..' in name.parts or '\\' in entry.filename or stat.S_ISLNK(entry.external_attr >> 16):
            raise ValueError('Unsicherer Paketpfad')
        target = root.joinpath(*name.parts)
        # Refuse traversal through any existing data link from an earlier run.
        if any(p.is_symlink() for p in (target, *target.parents)):
            raise ValueError('Paketpfad ist bereits eine Verknüpfung')
        if not entry.is_dir():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(entry))
PY
chown -R cloudtix:cloudtix /opt/cloudtix/app
echo '[Einrichtung] Python-Umgebung und Bot-Abhängigkeiten installieren …'
runuser -u cloudtix -- python3 -m venv /opt/cloudtix/venv
runuser -u cloudtix -- /opt/cloudtix/venv/bin/python -m pip install --no-input --timeout 30 --retries 3 --disable-pip-version-check --upgrade pip
runuser -u cloudtix -- /opt/cloudtix/venv/bin/python -m pip install --no-input --timeout 30 --retries 3 --disable-pip-version-check -c /opt/cloudtix/app/requirements-release.lock -r /opt/cloudtix/app/bot/requirements.txt -r /opt/cloudtix/app/louckup/requirements.txt -r /opt/cloudtix/app/bot/requirements-test.txt
runuser -u cloudtix -- /opt/cloudtix/venv/bin/python -m pip check
echo '[Einrichtung] Node.js für die isolierten Bot-Funktionstests installieren …'
python3 /opt/cloudtix/app/desktop/host/node_install.py
chown -R cloudtix:cloudtix /opt/cloudtix/node
CLOUDTIX_NODE_PATH="/opt/cloudtix/node/bin:/usr/local/bin:/usr/bin:/bin"
install -d -m 700 -o cloudtix -g cloudtix /opt/cloudtix/test-tooling /opt/cloudtix/app/self-test-tooling
runuser -u cloudtix -- env PATH="$CLOUDTIX_NODE_PATH" /opt/cloudtix/node/bin/npm --prefix /opt/cloudtix/test-tooling install --ignore-scripts --no-audit --no-fund --save-exact typescript@5.9.3
runuser -u cloudtix -- cp /opt/cloudtix/test-tooling/node_modules/typescript/lib/typescript.js /opt/cloudtix/app/self-test-tooling/typescript.js
if [ "${2:-false}" = true ]; then
    echo '[Einrichtung] Lokale Website installieren und erstellen (http://localhost:3000) …'
    runuser -u cloudtix -- env PATH="$CLOUDTIX_NODE_PATH" /opt/cloudtix/node/bin/npm --prefix /opt/cloudtix/app/dashboard ci --include=dev --no-audit --no-fund
    runuser -u cloudtix -- env PATH="$CLOUDTIX_NODE_PATH" NEXT_TELEMETRY_DISABLED=1 NEXTAUTH_URL=http://localhost:3000 WEBSITE_URL=http://localhost:3000 /opt/cloudtix/node/bin/npm --prefix /opt/cloudtix/app/dashboard run build
    runuser -u cloudtix -- mkdir -p /opt/cloudtix/app/dashboard/.next/standalone/.next/static /opt/cloudtix/app/dashboard/.next/standalone/public
    runuser -u cloudtix -- cp -a /opt/cloudtix/app/dashboard/.next/static/. /opt/cloudtix/app/dashboard/.next/standalone/.next/static/
    runuser -u cloudtix -- cp -a /opt/cloudtix/app/dashboard/public/. /opt/cloudtix/app/dashboard/.next/standalone/public/
fi
# A successful marker is written only after all requested steps succeeded.
runuser -u cloudtix -- /opt/cloudtix/venv/bin/python -c 'import discord,fastapi,aiosqlite,psycopg,PIL; print("[Einrichtung] Python-Importprüfung erfolgreich.")'
# These non-secret markers are written by root with umask 077, but must be
# readable by the cloudtix account that verifies and runs the application.
# BEGIN INSTALL METADATA
printf '%s\n' "${2:-false}" > /opt/cloudtix/dashboard-installed
chmod 0644 /opt/cloudtix/dashboard-installed
python3 - "${3:?Paketkennung fehlt}" <<'PY'
import json, pathlib, sys
path = pathlib.Path('/opt/cloudtix/installed.json')
path.write_text(json.dumps({'stamp': sys.argv[1]}), encoding='utf-8')
path.chmod(0o644)
PY
# END INSTALL METADATA
runuser -u cloudtix -- /opt/cloudtix/venv/bin/python /opt/cloudtix/app/desktop/host/check_install.py "${3:?Paketkennung fehlt}"
echo '[Einrichtung] Installation abgeschlossen. Der Bot wird jetzt automatisch gestartet.'
