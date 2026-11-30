"""Read Spotify's public embed metadata, then resolve audio on the local node.

No account, Premium, API credentials, cookies or third-party token service.
Private/unavailable collections are not accessed. Spotify is a catalogue here;
the audio comes from matching tracks on the configured music sources.
"""
import asyncio
from collections import OrderedDict
from copy import deepcopy
from dataclasses import dataclass
from html.parser import HTMLParser
import json
import re
import threading
import time
import unicodedata
from urllib.parse import urlsplit, urljoin
from weakref import WeakKeyDictionary

import httpx

MAX_TRACKS = 200
MAX_HTML = 4 * 1024 * 1024
_cache = OrderedDict()
_guard = threading.Lock()
_pending = WeakKeyDictionary()
_limits = WeakKeyDictionary()


class PublicSpotifyError(ValueError):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


@dataclass
class Collection:
    kind: str
    name: str
    url: str
    tracks: list[dict]
    capped: bool = False


def reference(value):
    """Canonicalise only supported public Spotify URLs and spotify: URIs."""
    value = str(value).strip()
    match = re.fullmatch(r'spotify:(track|album|playlist):([A-Za-z0-9]{22})', value)
    if match:
        return match[1], match[2]
    try:
        url = urlsplit(value)
        if (url.scheme != 'https' or url.hostname not in ('open.spotify.com', 'spotify.link') or url.username
                or url.password or url.port not in (None, 443)):
            return None
    except ValueError:
        return None
    if url.hostname == 'spotify.link':
        match = re.fullmatch(r'/([A-Za-z0-9]{3,128})/?', url.path)
        return ('share', match[1]) if match else None
    match = re.fullmatch(r'/(?:intl-[a-z]{2}/)?(?:embed/)?(track|album|playlist)/([A-Za-z0-9]{22})/?', url.path)
    return (match[1], match[2]) if match else None


class _NextData(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.active = False
        self.chunks = []
    def handle_starttag(self, tag, attrs):
        if tag == 'script' and dict(attrs).get('id') == '__NEXT_DATA__':
            self.active = True
    def handle_endtag(self, tag):
        if tag == 'script':
            self.active = False
    def handle_data(self, data):
        if self.active:
            self.chunks.append(data)


def parse(html, kind, identifier):
    parser = _NextData()
    parser.feed(html)
    try:
        page = json.loads(''.join(parser.chunks))['props']['pageProps']
        entity = page['state']['data']['entity']
    except (ValueError, KeyError, TypeError):
        raise PublicSpotifyError('unavailable') from None
    if not isinstance(entity, dict) or entity.get('uri') != f'spotify:{kind}:{identifier}':
        raise PublicSpotifyError('unavailable')
    image = ''
    visual = entity.get('visualIdentity') or {}
    art = entity.get('coverArt') or (visual.get('image') if isinstance(visual, dict) else None) or {}
    sources = art.get('sources', []) if isinstance(art, dict) else art if isinstance(art, list) else []
    if isinstance(sources, list) and sources and isinstance(sources[0], dict):
        image = str(sources[0].get('url') or '')
        if not image.startswith('https://'):
            image = ''
    items = [entity] if kind == 'track' else entity.get('trackList', [])
    if not isinstance(items, list):
        raise PublicSpotifyError('unavailable')
    tracks = []
    for item in items[:MAX_TRACKS]:
        if not isinstance(item, dict) or not re.fullmatch(r'spotify:track:[A-Za-z0-9]{22}', str(item.get('uri', ''))):
            continue
        title = str(item.get('title') or item.get('name') or '').strip()[:200]
        artists = item.get('artists') or []
        if not isinstance(artists, list):
            artists = []
        author = str(item.get('subtitle') or ', '.join(str(a.get('name') or '') for a in artists if isinstance(a, dict))).strip()[:120]
        if not title or not author:
            continue
        length = item.get('duration', 0)
        tracks.append({'title': title, 'author': author, 'uri': 'https://open.spotify.com/track/' + item['uri'].split(':')[-1],
                       'artwork': image, 'length': max(0, min(86400000, length)) if isinstance(length, int) else 0})
    if not tracks:
        raise PublicSpotifyError('unavailable')
    return Collection(kind, str(entity.get('title') or entity.get('name') or 'Spotify')[:200],
                      f'https://open.spotify.com/{kind}/{identifier}', tracks, len(items) > MAX_TRACKS)


async def _read(kind, identifier):
    # Explicitly public metadata: no Authorization, Cookie, account token or
    # caller-provided host. The existing proxy and CA environment stays active.
    try:
        async with asyncio.timeout(15), httpx.AsyncClient(timeout=10, follow_redirects=False, cookies={}) as client:
            if kind == 'share':
                shared = f'https://spotify.link/{identifier}'
                async with client.stream('GET', shared) as response:
                    if response.status_code == 429:
                        raise PublicSpotifyError('rate_limited')
                    target = reference(urljoin(shared, response.headers.get('location', '')))
                    if not response.is_redirect or target is None or target[0] == 'share':
                        raise PublicSpotifyError('unavailable')
                    kind, identifier = target
            url = f'https://open.spotify.com/embed/{kind}/{identifier}'
            async with client.stream('GET', url) as response:
                if response.status_code == 429:
                    raise PublicSpotifyError('rate_limited')
                if response.status_code != 200:
                    raise PublicSpotifyError('unavailable')
                chunks, size = [], 0
                async for data in response.aiter_bytes():
                    size += len(data)
                    if size > MAX_HTML:
                        raise PublicSpotifyError('too_large')
                    chunks.append(data)
        return parse(b''.join(chunks).decode('utf-8', errors='replace'), kind, identifier)
    except (httpx.HTTPError, TimeoutError):
        raise PublicSpotifyError('provider_unavailable') from None


async def metadata(value):
    ref = reference(value)
    if ref is None:
        raise PublicSpotifyError('invalid_link')
    with _guard:
        cached = _cache.get(ref)
        if cached and cached[0] > time.monotonic():
            _cache.move_to_end(ref)
            if isinstance(cached[1], str):
                raise PublicSpotifyError(cached[1])
            return deepcopy(cached[1])
    loop = asyncio.get_running_loop()
    pending = _pending.setdefault(loop, {})
    if ref not in pending:
        if len(pending) >= 32:
            raise PublicSpotifyError('rate_limited')
        limit = _limits.setdefault(loop, asyncio.Semaphore(4))
        async def load():
            try:
                async with asyncio.timeout(25), limit:
                    result = await _read(*ref)
            except TimeoutError:
                raise PublicSpotifyError('provider_unavailable') from None
            except PublicSpotifyError as error:
                with _guard:
                    _cache[ref] = (time.monotonic() + (60 if error.code == 'rate_limited' else 20), error.code)
                    while len(_cache) > 128:
                        _cache.popitem(last=False)
                raise
            else:
                with _guard:
                    _cache[ref] = (time.monotonic() + 300, result)
                    while len(_cache) > 128:
                        _cache.popitem(last=False)
                return result
        task = pending[ref] = asyncio.create_task(load(), name='spotify-public-metadata')
        def done(future):
            if pending.get(ref) is future:
                pending.pop(ref, None)
            if not pending:
                _limits.pop(loop, None)
            if not future.cancelled():
                future.exception()
        task.add_done_callback(done)
    return deepcopy(await asyncio.shield(pending[ref]))


def message(error, guild_id=None):
    from utils import guild_locale
    german = guild_locale.language(guild_id) == 'de'
    if error.code in ('spotify_auth', 'private_or_unavailable', 'empty_or_unavailable', 'invalid_pagination'):
        messages = {
            'spotify_auth': ('Die Spotify-App-Zugangsdaten sind ungültig oder die App hat keinen API-Zugriff. Der Betreiber muss die App-Konfiguration prüfen; Spotify-Premium ist kein Ersatz.', 'The Spotify app credentials are invalid or this app has no API access. The operator needs to check the app configuration; Spotify Premium is not a substitute.'),
            'private_or_unavailable': ('Diese Spotify-Liste ist privat, nicht verfügbar oder für die App nicht freigegeben. Der Bot fordert keinen persönlichen Spotify-Login an.', 'This Spotify collection is private, unavailable or inaccessible to this app. The bot does not request a personal Spotify login.'),
            'empty_or_unavailable': ('Die Spotify-Liste ist leer oder enthält keine verfügbaren Musiktitel.', 'The Spotify collection is empty or contains no available music tracks.'),
            'invalid_pagination': ('Spotify hat eine ungültige Folgeseite geliefert. Der Import wurde sicher angehalten.', 'Spotify returned an invalid next page. The import was safely stopped.'),
        }
        return messages[error.code][0 if german else 1]
    if error.code == 'audio_unavailable':
        return ('Die Musikquellen sind gerade nicht erreichbar. Deine Spotify-Liste bleibt erhalten; es fehlen keine Spotify-Zugangsdaten.' if german else
                'The audio sources are unavailable right now. Your Spotify list is retained; Spotify credentials are not missing.')
    if error.code == 'rate_limited':
        return ('Spotify begrenzt gerade die Abfragen. Bitte später erneut versuchen.' if german else
                'Spotify is limiting requests right now. Please try again later.')
    return ('Spotify stellt für diesen Link gerade keine öffentliche Titelliste bereit. Prüfe, ob der Link stimmt und die Playlist öffentlich ist. Ein Spotify-Premiumkonto wird nicht benötigt.' if german else
            'Spotify is not providing a public track list for this link right now. Check the link and whether the playlist is public. A Spotify Premium account is not required.')


def _words(value):
    return set(re.findall(r'\w+', unicodedata.normalize('NFKD', str(value)).casefold()))


async def audio(entry, search, *, exclude_sources=(), alternate_track=None):
    """Match metadata to full audio results, never Spotify preview clips."""
    title, artist = _words(entry['title']), _words(entry['author'])
    query = f"{entry['title']} {entry['author']}"[:350]
    expected = entry.get('length') or 0
    failures = 0
    rate_limited = set()
    sources = (('youtube', 'ytmsearch'), ('youtube', 'ytsearch'), ('soundcloud', 'scsearch'))
    if alternate_track:
        provider, _ = alternate_track
        sources = (('youtube', 'ytsearch'),) if provider == 'youtube' else (('soundcloud', 'scsearch'),)
    for provider, source in sources:
        if source in exclude_sources or provider in exclude_sources or provider in rate_limited:
            continue
        try:
            async with asyncio.timeout(8):
                results = await search(query, source=source)
        except asyncio.CancelledError:
            raise
        except Exception as error:
            if getattr(error, 'status', None) == 429 or re.search(r'\b429\b|too many requests', str(error), re.I):
                rate_limited.add(provider)
            else:
                failures += 1
            continue
        candidates = []
        for track in list(getattr(results, 'tracks', results) or [])[:10]:
            if getattr(track, 'is_stream', False) or getattr(track, 'is_preview', False):
                continue
            if alternate_track:
                identifier = getattr(track, 'identifier', None)
                if getattr(track, 'source', '') != provider or not identifier or identifier == alternate_track[1]:
                    continue
            text = _words(getattr(track, 'title', ''))
            author = _words(getattr(track, 'author', ''))
            if (text & {'cover', 'karaoke', 'remix', 'live', 'nightcore', 'slowed', 'sped'}) - title:
                continue
            title_match = len(title & text) / max(1, len(title))
            artist_match = bool(artist & (text | author))
            length = getattr(track, 'length', 0) or 0
            if alternate_track:
                if title_match != 1 or not expected or not length:
                    continue
                if provider == 'soundcloud' and not (artist.issubset(author) or artist.issubset(text - title)):
                    continue
            if title_match < .6 or not artist_match or (expected and length and abs(expected-length) > max(20000, expected*.15)):
                continue
            score = title_match + int(artist_match) - abs(expected-length)/max(expected, 1) if expected else title_match + int(artist_match)
            candidates.append((score, track))
        if candidates:
            track = max(candidates, key=lambda row: row[0])[1]
            track.extras = {**dict(getattr(track, 'extras', {}) or {}), 'cloudtix_catalogue': dict(entry), 'cloudtix_search_source': source}
            return track
    if rate_limited:
        raise PublicSpotifyError('rate_limited')
    if failures:
        raise PublicSpotifyError('audio_unavailable')
    return None
