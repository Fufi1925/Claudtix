"""One private loopback audio node for the existing Infynix container.

No bot/database secrets are given to Java. Official release artifacts are
SHA256-pinned, cached and verified; an explicit external node always wins.
"""
from contextlib import contextmanager
import ctypes
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import secrets
import signal
import socket
import subprocess
import tarfile
import tempfile
import threading
import time
import urllib.request
from urllib.parse import urlsplit

PINS = json.loads(Path(__file__).with_name('lavalink-pins.json').read_text())


class LocalSetupError(ValueError):
    pass


def directory(path):
    if path.is_symlink():
        raise LocalSetupError('Unsicherer Musik-Laufzeitpfad')
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.chmod(0o700)
    return path


def digest(path):
    result = hashlib.sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            result.update(chunk)
    return result.hexdigest()


def download(pin, target):
    if target.is_symlink():
        raise LocalSetupError('Verknüpftes Musikpaket abgelehnt')
    if target.exists():
        if target.stat().st_size == pin['bytes'] and digest(target) == pin['sha256']:
            return target
        raise LocalSetupError('Lokales Musikpaket verändert; Original bleibt erhalten')
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as handle:
            temporary = Path(handle.name)
            with urllib.request.urlopen(pin['url'], timeout=45) as response:
                size = 0
                while chunk := response.read(1024 * 1024):
                    size += len(chunk)
                    if size > pin['bytes']:
                        raise LocalSetupError('Musikpaket ist größer als die freigegebene Version')
                    handle.write(chunk)
        if temporary.stat().st_size != pin['bytes'] or digest(temporary) != pin['sha256']:
            raise LocalSetupError('Musikpaket-Prüfsumme stimmt nicht')
        os.replace(temporary, target)
        return target
    finally:
        if temporary and temporary.exists():
            temporary.unlink()


def java_runtime(cache):
    archive = download(PINS['java'], cache / 'java.tar.gz')
    target = cache / 'java'
    marker = target / '.archive-sha256'
    if target.is_symlink() or marker.is_symlink():
        raise LocalSetupError('Unsicherer Java-Laufzeitpfad')
    if marker.exists():
        if marker.read_text() != PINS['java']['sha256']:
            raise LocalSetupError('Java-Laufzeitversion weicht ab; vorhandene Dateien bleiben erhalten')
        found = list(target.glob('*/bin/java'))
        if len(found) != 1 or found[0].is_symlink():
            raise LocalSetupError('Lokale Java-Laufzeit ist unvollständig')
        return found[0]
    if target.exists():
        raise LocalSetupError('Unvollständige Java-Installation; vorhandene Dateien bleiben erhalten')
    with tempfile.TemporaryDirectory(dir=cache, prefix='.java-stage-') as temporary:
        staged = Path(temporary) / 'java'
        staged.mkdir()
        with tarfile.open(archive) as tar:
            members = tar.getmembers()
            if len(members) > 10000 or sum(m.size for m in members) > 512 * 1024 * 1024:
                raise LocalSetupError('Java-Archiv überschreitet die Installationsgrenze')
            # Python's data filter rejects path traversal, escaping links and devices.
            tar.extractall(staged, members=members, filter='data')
        found = list(staged.glob('*/bin/java'))
        if len(found) != 1 or found[0].is_symlink():
            raise LocalSetupError('Java-Archiv enthält keine passende Laufzeit')
        (staged / '.archive-sha256').write_text(PINS['java']['sha256'])
        relative = found[0].relative_to(staged)
        os.replace(staged, target)
    return target / relative


def identity(cache):
    path = cache / 'private.json'
    if path.is_symlink():
        raise LocalSetupError('Unsichere lokale Musikidentität')
    if path.exists():
        data = json.loads(path.read_text())
        if not isinstance(data.get('password'), str) or len(data['password']) < 32:
            raise LocalSetupError('Lokale Musikidentität ist ungültig; Datei bleibt erhalten')
        path.chmod(0o600)
        return data
    data = {'password': secrets.token_urlsafe(36)}
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, 'w') as handle:
        json.dump(data, handle)
    return data


def youtube_token(cache):
    path = cache / 'youtube-auth.json'
    if path.is_symlink():
        raise LocalSetupError('Unsichere YouTube-Zugangsdatei')
    if not path.exists():
        return ''
    path.chmod(0o600)
    token = json.loads(path.read_text()).get('refresh_token')
    if not isinstance(token, str) or not 20 <= len(token) <= 8192 or any(c.isspace() for c in token):
        raise LocalSetupError('YouTube-Zugangsdatei ist ungültig; vorhandene Datei bleibt erhalten')
    return token


def oauth_line(cache, line):
    """Relay only Google's device instructions; never print the refresh token."""
    match = re.search(r'OAUTH INTEGRATION: To give youtube-source access to your account, go to (https://\S+) and enter code ([A-Za-z0-9-]{4,32})(?:\s|$)', line)
    if match:
        url = urlsplit(match[1])
        if url.hostname in ('google.com', 'www.google.com', 'youtube.com', 'www.youtube.com') and url.path in ('/device', '/activate') and not url.username and not url.password and url.port in (None, 443):
            print(f'[Musik] YouTube-Anmeldung: Öffne https://{url.hostname}{url.path} und gib den Code {match[2]} ein. Nur im privaten Panel verwenden.', flush=True)
        return False
    match = re.search(r'Token retrieved successfully\. Store your refresh token as this can be reused\. \(([^()\s]{20,8192})\)', line)
    if match:
        path = cache / 'youtube-auth.json'
        if path.is_symlink():
            raise LocalSetupError('Unsichere YouTube-Zugangsdatei')
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(mode='w', dir=cache, prefix='.youtube-auth-', delete=False) as handle:
                temporary = Path(handle.name)
                os.fchmod(handle.fileno(), 0o600)
                json.dump({'refresh_token': match[1]}, handle)
            os.replace(temporary, path)
        finally:
            if temporary and temporary.exists():
                temporary.unlink()
        print('[Musik] YouTube-Anmeldung privat gespeichert. Bot einmal neu starten; keine weiteren Secrets nötig.', flush=True)
        return True
    if 'Account linking was denied' in line or 'device token has expired' in line:
        print('[Musik] YouTube-Anmeldung wurde abgebrochen oder ist abgelaufen. Bei Bedarf mit CLOUDTIX_YOUTUBE_AUTHORIZE=1 erneut starten.', flush=True)
        return True
    return False


def watch_oauth(cache, stop):
    try:
        with (cache / 'console.log').open() as handle:
            deadline = time.monotonic() + 900
            while not stop.is_set() and time.monotonic() < deadline:
                line = handle.readline(20000)
                if line:
                    if oauth_line(cache, line):
                        return
                else:
                    stop.wait(.2)
    except Exception as error:
        print(f'[Musik] Private YouTube-Einrichtung unterbrochen ({type(error).__name__}); privates Laufzeitlog prüfen.', flush=True)


def configuration(port, spotify=False, youtube_auth=False, youtube_setup=False):
    result = {
        'server': {'address': '127.0.0.1', 'port': port},
        'lavalink': {'server': {'password': '${LAVALINK_SERVER_PASSWORD}',
            'soundcloudFilterOutPreviewTracks': True,
            'sources': {'youtube': False, 'soundcloud': True, 'bandcamp': True, 'twitch': False, 'vimeo': False,
                        'http': True, 'local': False},
            'bufferDurationMs': 400, 'frameBufferDurationMs': 5000,
            'opusEncodingQuality': 5, 'resamplingQuality': 'LOW', 'playerUpdateInterval': 5}},
        'plugins': {
            'youtube': {'enabled': True, 'clients': ['MUSIC', 'ANDROID_VR', 'WEB', 'WEBEMBEDDED']},
            'lavasrc': {'providers': ['ytsearch:"%ISRC%"', 'ytsearch:%QUERY%', 'scsearch:%QUERY%'],
                        'sources': {'spotify': spotify, 'applemusic': False, 'deezer': False},
                        'spotify': {'clientId': '${SPOTIFY_CLIENT_ID:}', 'clientSecret': '${SPOTIFY_CLIENT_SECRET:}',
                                    'countryCode': 'DE'}}},
        'metrics': {'prometheus': {'enabled': False}},
        'logging': {'level': {'root': 'WARN', 'lavalink': 'INFO'}, 'request': {'enabled': False},
                    'file': {'name': 'logs/lavalink.log'},
                    'logback': {'rollingpolicy': {'max-history': 2, 'max-file-size': '5MB'}}},
    }
    if youtube_auth or youtube_setup:
        youtube = result['plugins']['youtube']
        youtube['clients'].insert(1, 'TV')
        youtube['oauth'] = {'enabled': True, 'skipInitialization': not youtube_setup}
        if youtube_auth:
            youtube['oauth']['refreshToken'] = '${YOUTUBE_REFRESH_TOKEN}'
        if youtube_setup:
            result['logging']['level']['dev.lavalink.youtube.http.YoutubeOauth2Handler'] = 'INFO'
    return result


def health(port, password):
    request = urllib.request.Request(f'http://127.0.0.1:{port}/v4/info', headers={'Authorization': password})
    # Loopback is the managed process in this container, never an external bypass.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(request, timeout=2) as response:
        data = json.load(response)
    return data if isinstance(data, dict) and isinstance(data.get('version'), dict) else None


def child_environment(env, password):
    names = ('PATH', 'HOME', 'LANG', 'TMPDIR', 'LD_LIBRARY_PATH', 'HTTP_PROXY', 'HTTPS_PROXY',
             'NO_PROXY', 'SSL_CERT_FILE', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN')
    result = {key: env[key] for key in names if env.get(key)}
    result['LAVALINK_SERVER_PASSWORD'] = password
    return result


def selection(env):
    if env.get('CLOUDTIX_LAVALINK_PROFILE', '').strip().lower() in {'legacy', 'external'}:
        return False, False
    host = env.get('LAVALINK_HOST', '').strip()
    try:
        hostname = urlsplit(host if '://' in host else 'https://' + host).hostname
    except ValueError:
        hostname = None
    legacy_default = (hostname in {'lavalink.jirayu.net', 'lava-v4.ajieblogs.eu.org', 'lavalinkv4.serenetia.com'}
                      and env.get('LAVALINK_PASSWORD', '').strip().lower() in {'', 'youshallnotpass', 'https://dsc.gg/ajidevserver'})
    return (not host or legacy_default) and env.get('CLOUDTIX_LOCAL_LAVALINK', 'false').strip().lower() == 'true', legacy_default


@contextmanager
def managed(root, env):
    selected, legacy_default = selection(env)
    if not selected:
        yield
        return
    process, output, monitor = None, None, None
    stop_monitor = threading.Event()
    try:
        if platform.machine() != 'x86_64' or not Path('/lib/ld-musl-x86_64.so.1').exists():
            raise LocalSetupError('Lokale Musikeinrichtung benötigt die Infynix-Linux-musl-x64-Laufzeit')
        cache = directory(Path(root) / '.lavalink-runtime')
        if legacy_default:
            print('[Musik] Veralteten öffentlichen Standardzugang durch einen privaten lokalen Musikserver ersetzen.', flush=True)
        print('[Musik] Private lokale Lavalink-Laufzeit vorbereiten; erster Download etwa 160 MB.', flush=True)
        java = java_runtime(cache)
        jar = download(PINS['lavalink'], cache / 'Lavalink.jar')
        plugins = directory(cache / 'plugins')
        download(PINS['youtube'], plugins / 'youtube-plugin.jar')
        download(PINS['lavasrc'], plugins / 'lavasrc-plugin.jar')
        private = identity(cache)
        token = env.get('YOUTUBE_REFRESH_TOKEN', '').strip() or youtube_token(cache)
        setup = env.get('CLOUDTIX_YOUTUBE_AUTHORIZE', '').strip() == '1' and not token
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            port = probe.getsockname()[1]
        config = cache / 'application.yml'
        if config.is_symlink():
            raise LocalSetupError('Unsichere Lavalink-Konfiguration')
        spotify = bool(env.get('SPOTIFY_CLIENT_ID', '').strip() and env.get('SPOTIFY_CLIENT_SECRET', '').strip())
        config.write_text(json.dumps(configuration(port, spotify, bool(token), setup)))
        config.chmod(0o600)
        console = cache / 'console.log'
        if console.is_symlink():
            raise LocalSetupError('Unsicherer Lavalink-Logpfad')
        output = console.open('w')
        console.chmod(0o600)
        parent_pid = os.getpid()
        def parent_guard():
            # Stop Java even if the launcher is killed during its first start.
            if ctypes.CDLL(None).prctl(1, signal.SIGTERM) != 0 or os.getppid() != parent_pid:
                os._exit(2)
        java_env = child_environment(env, private['password'])
        if token:
            java_env['YOUTUBE_REFRESH_TOKEN'] = token
        process = subprocess.Popen([str(java), '-Xms64m', '-Xmx384m', '-XX:ActiveProcessorCount=2',
                                    '-XX:+ExitOnOutOfMemoryError', '-jar', str(jar)],
                                   cwd=cache, env=java_env,
                                   stdout=output, stderr=subprocess.STDOUT, start_new_session=True,
                                   preexec_fn=parent_guard)
        if setup:
            monitor = threading.Thread(target=watch_oauth, args=(cache, stop_monitor), name='private-youtube-setup', daemon=True)
            monitor.start()
        deadline = time.monotonic() + 60
        info = None
        while time.monotonic() < deadline and process.poll() is None:
            try:
                info = health(port, private['password'])
                if info:
                    break
            except (OSError, ValueError):
                pass
            time.sleep(.5)
        if not info:
            raise LocalSetupError('Lokaler Musikserver wurde nicht bereit; privates Laufzeitlog prüfen')
        env.update(LAVALINK_HOST=f'http://127.0.0.1:{port}', LAVALINK_PASSWORD=private['password'],
                   LAVALINK_SECURE='false', LAVALINK_PORT='', LAVALINK_ALLOW_INSECURE_PRIVATE='true',
                   CLOUDTIX_LOCAL_LAVALINK_STATUS='ready')
        print('[Musik] Privater Lavalink bereit: nur Loopback, Java-Heap maximal 384 MiB; kein manuelles Lavalink-Secret nötig.', flush=True)
    except Exception as error:
        # Do not stop the bot, API, support waiting room or database services.
        env['CLOUDTIX_LOCAL_LAVALINK_STATUS'] = 'setup_failed'
        reason = str(error) if isinstance(error, LocalSetupError) else type(error).__name__
        print(f'[Musik] Lokale Einrichtung fehlgeschlagen ({reason}); übriger Bot startet weiter. Start-Log und gegebenenfalls privates .lavalink-runtime/console.log prüfen.', flush=True)
        if process and process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill(); process.wait(timeout=5)
        process = None
    try:
        yield
    finally:
        stop_monitor.set()
        if monitor:
            monitor.join(timeout=1)
        if process and process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill(); process.wait(timeout=5)
        if output:
            output.close()
