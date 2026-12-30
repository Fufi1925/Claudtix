"""Rootless Infynix entry: verified native tools for musl, then normal CloudTIX."""
from __future__ import annotations
import argparse
import ctypes
import ctypes.util
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request

NATIVE_URL = "__NATIVE_URL__"
NATIVE_SHA256 = "__NATIVE_SHA256__"
MAX_DOWNLOAD = 400 * 1024 * 1024
MAX_EXPANDED = 1200 * 1024 * 1024
TOOLS = ('node', 'ffmpeg', 'ffprobe', 'ld', 'objdump')
REQUIRED = ('lib/ld-musl-x86_64.so.1', *(f'usr/bin/{tool}' for tool in TOOLS),
            'usr/lib/libopus.so.0', 'usr/share/icu/76.1/icudt76l.dat')
LOCATIONS = ('.', 'CloudTIX', 'CloudTIX/home/container', 'Claudtix-kostenlos', 'Cloudtix-kostenlos',
             'Claudtix-kostenlos/home/container', 'Cloudtix-kostenlos/home/container',
             'Claudtix-kostenlos/Claudtix-kostenlos')


def find_root(base):
    roots = {(base / name).resolve() for name in LOCATIONS
             if (base/name/'hosting/wispbyte/bootstrap.py').is_file()
             and (base/name/'bot/university_bot.py').is_file()}
    if len(roots) != 1:
        raise ValueError(f'{len(roots)} Projektordner gefunden; genau einer wird benoetigt.')
    return roots.pop()


def unpack_native(archive, destination, expected):
    digest = hashlib.sha256()
    with archive.open('rb') as handle:
        while chunk := handle.read(128 * 1024): digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError('Pruefsumme der nativen Laufzeit stimmt nicht.')
    if destination.exists() or destination.is_symlink():
        raise ValueError('Ziel der nativen Laufzeit existiert bereits; keine Dateien ueberschrieben.')
    destination.mkdir()
    total = 0; count = 0; seen = set()
    with tarfile.open(archive, 'r:gz') as source:
        for member in source:
            path = PurePosixPath(member.name)
            if (path.is_absolute() or '..' in path.parts or str(path) != member.name.rstrip('/')
                    or not path.parts or path.parts[0] not in {'lib', 'usr', 'cloudtix-meta'}
                    or not (member.isdir() or member.isfile()) or member.name in seen):
                raise ValueError('Unsicherer oder doppelter Laufzeit-Archiveintrag.')
            seen.add(member.name); count += 1; total += member.size
            if count > 12000 or total > MAX_EXPANDED:
                raise ValueError('Laufzeitarchiv ueberschreitet sein Groessenlimit.')
            target = destination / path
            if member.isdir(): target.mkdir(parents=True, exist_ok=True); continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with source.extractfile(member) as inp, target.open('xb') as out:
                shutil.copyfileobj(inp, out, 128 * 1024)
            target.chmod(0o755 if member.mode & 0o111 else 0o644)
    for relative in REQUIRED:
        if not (destination/relative).is_file(): raise ValueError('Unvollstaendige native Laufzeit: '+relative)
    (destination/'cloudtix-native.json').write_text(json.dumps({'sha256': expected, 'files': count}))


def wrapper_source():
    return (f'#!{sys.executable}\n'
            'import os,sys\nfrom pathlib import Path\n'
            'root=Path(__file__).resolve().parents[1]\n'
            'loader=root/"lib/ld-musl-x86_64.so.1"\n'
            'program=root/"usr/bin"/Path(__file__).name\n'
            'paths=":".join(str(root/line) for line in (root/"library-paths.txt").read_text().splitlines())\n'
            'os.execv(str(loader),[str(loader),"--library-path",paths,str(program),*sys.argv[1:]])\n')


def configure_native(project):
    native = project/'.infynix-native'
    if native.is_symlink(): raise ValueError('Verknuepfter nativer Laufzeitordner ist nicht erlaubt.')
    directories = sorted({'lib', 'usr/lib', *(str(path.parent.relative_to(native)) for path in (native/'usr/lib').rglob('*.so*'))})
    (native/'library-paths.txt').write_text('\n'.join(directories)+'\n')
    paths = ':'.join(str(native/name) for name in directories)
    wrappers = native/'bin'
    if wrappers.is_symlink(): raise ValueError('Verknuepfter Werkzeugordner ist nicht erlaubt.')
    wrappers.mkdir(exist_ok=True)
    for tool in TOOLS:
        path = wrappers/tool
        if path.is_symlink(): raise ValueError('Verknuepfter Startpfad ist nicht erlaubt.')
        path.write_text(wrapper_source()); path.chmod(0o755)
    os.environ['PATH'] = str(wrappers)+os.pathsep+os.environ.get('PATH', os.defpath)
    os.environ['LD_LIBRARY_PATH'] = ':'.join([paths, os.environ.get('LD_LIBRARY_PATH', '')]).rstrip(':')
    os.environ['ICU_DATA'] = str(native/'usr/share/icu/76.1')
    # Fontconfig uses this private config; no /etc or host font installation.
    config = native/'fonts.conf'
    from xml.sax.saxutils import escape
    config.write_text('<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>'+escape(str(native/'usr/share/fonts'))+'</dir><cachedir>'+escape(str(native/'font-cache'))+'</cachedir></fontconfig>')
    os.environ['FONTCONFIG_FILE'] = str(config)
    os.environ['FONTCONFIG_PATH'] = str(native)
    # Existing launcher verifies and prefers this managed Node entry. Retain
    # an earlier runtime cache instead of deleting or silently using GNU Node.
    node_dir = project/'.node-wispbyte'
    marker = node_dir/'infynix-native-entry'
    if (node_dir/'bin').is_symlink() or marker.is_symlink() or (node_dir/'sha256').is_symlink():
        raise ValueError('Verknuepfte Node-Cachepfade sind nicht erlaubt.')
    if node_dir.is_symlink(): raise ValueError('Verknuepfter Node-Cache ist nicht erlaubt.')
    if node_dir.exists() and not marker.exists():
        backup = project/'.node-wispbyte-before-infynix'
        if backup.exists(): raise ValueError('Vorheriger Node-Cache bereits gesichert; Pfade pruefen.')
        node_dir.rename(backup)
    (node_dir/'bin').mkdir(parents=True, exist_ok=True)
    node = node_dir/'bin/node'
    if node.is_symlink(): raise ValueError('Verknuepfter Node-Einstieg ist nicht erlaubt.')
    content = (f'#!{sys.executable}\nimport os,sys\nfrom pathlib import Path\n'
               'root=Path(__file__).resolve().parents[2]/".infynix-native"\n'
               'loader=root/"lib/ld-musl-x86_64.so.1"\n'
               'paths=":".join(str(root/line) for line in (root/"library-paths.txt").read_text().splitlines())\n'
               'os.execv(str(loader),[str(loader),"--library-path",paths,str(root/"usr/bin/node"),*sys.argv[1:]])\n')
    node.write_text(content); node.chmod(0o755)
    (node_dir/'sha256').write_text(hashlib.sha256(node.read_bytes()).hexdigest()+'\n')
    marker.write_text('Native Alpine Node entry; no database data.\n')


def ensure_native(project, url=NATIVE_URL, expected=NATIVE_SHA256):
    native = project/'.infynix-native'
    marker = native/'cloudtix-native.json'
    if native.is_symlink() or marker.is_symlink(): raise ValueError('Verknuepfter Laufzeitpfad ist nicht erlaubt.')
    ready = False
    if marker.is_file():
        metadata = json.loads(marker.read_text())
        ready = metadata.get('sha256') == expected and all((native/name).is_file() for name in REQUIRED)
    if not ready:
        if native.exists(): raise ValueError('Unvollstaendige oder andere native Laufzeit vorhanden; vor Reparatur pruefen.')
        import re
        if not re.fullmatch(r'[a-f0-9]{64}', expected) or not re.fullmatch(r'https://github.com/Fufi1925/Claudtix/releases/download/[A-Za-z0-9._-]+/native-musl-x86_64[.]tar[.]gz', url):
            raise ValueError('Dieser Starter wurde noch nicht mit einer geprueften Laufzeit veroeffentlicht.')
        print('[CloudTIX] Lade Node.js, FFmpeg und Opus herunter und prüfe die SHA-256-Prüfsumme.', flush=True)
        with tempfile.TemporaryDirectory(prefix='.infynix-install-', dir=project) as directory:
            archive = Path(directory)/'native.tar.gz'; total = 0
            with urllib.request.urlopen(url, timeout=60) as response, archive.open('wb') as out:
                if not response.geturl().startswith('https://'): raise ValueError('Unsichere Downloadweiterleitung.')
                while chunk := response.read(128*1024):
                    total += len(chunk)
                    if total > MAX_DOWNLOAD: raise ValueError('Native Laufzeit zu gross.')
                    out.write(chunk)
            staged = Path(directory)/'native'
            unpack_native(archive, staged, expected)
            staged.rename(native)
    configure_native(project)
    version = subprocess.check_output(['node', '--version'], text=True, timeout=15).strip()
    if version != 'v24.22.1': raise ValueError('Unerwartete native Node-Version.')
    subprocess.run(['ffmpeg','-version'], stdout=subprocess.DEVNULL, check=True, timeout=15)
    subprocess.run([sys.executable, '-c', "import ctypes,ctypes.util; p=ctypes.util.find_library('opus'); assert p, 'Opus nicht gefunden'; ctypes.CDLL(p)"], check=True, timeout=15)
    print(f'[CloudTIX] Node.js {version}, FFmpeg und Opus sind bereit.', flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--native-check', action='store_true')
    parser.add_argument('--install-only', action='store_true')
    args = parser.parse_args()
    project = find_root(Path(__file__).resolve().parent)
    print(f'[CloudTIX] Projektordner: {project}', flush=True)
    if Path('/lib/ld-musl-x86_64.so.1').exists():
        if platform.machine() != 'x86_64': raise ValueError('Dieser native Starter ist fuer Linux x86_64 vorgesehen.')
        ensure_native(project)
    elif args.native_check:
        raise ValueError('Der Native-Test benoetigt die musl-Ziellaufzeit.')
    if args.native_check: return
    os.chdir(project)
    os.environ.setdefault('MALLOC_ARENA_MAX','2')
    os.environ.setdefault('MALLOC_TRIM_THRESHOLD_','131072')
    os.environ['PYTHONUNBUFFERED']='1'
    starter = project/'hosting/wispbyte/bootstrap.py'
    subprocess.run([sys.executable,str(starter),'--install'], check=True)
    if not args.install_only:
        os.execv(sys.executable,[sys.executable,str(starter),'--start'])


if __name__ == '__main__':
    try: main()
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        # No environment values or signed download URLs in errors.
        print('[CloudTIX] Start gestoppt: '+str(error) if isinstance(error,ValueError) else '[CloudTIX] Start gestoppt ('+type(error).__name__+'). Prüfe die vorherige Fehlermeldung.', file=sys.stderr)
        raise SystemExit(1)
