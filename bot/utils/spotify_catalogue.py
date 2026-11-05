"""Optional official Spotify catalogue API; metadata only, never preview audio.

Client Credentials grant has no user scopes: private playlists are intentionally
not accessible. Missing credentials retain the existing public-embed path.
Tokens/caches stay in bounded process memory; nothing is written to storage.
"""
import asyncio
from collections import OrderedDict
from copy import deepcopy
import json
import os
import time
from urllib.parse import urlsplit
from weakref import WeakKeyDictionary

import httpx

from utils import spotify_public as public
from utils.lavalink_config import limit

API = 'https://api.spotify.com/v1'
TOKEN = 'https://accounts.spotify.com/api/token'
_states = WeakKeyDictionary()


def credentials():
    key, secret = os.getenv('SPOTIFY_CLIENT_ID', '').strip(), os.getenv('SPOTIFY_CLIENT_SECRET', '').strip()
    return (key, secret) if key and secret else None


def playlist_limit():
    return limit('MUSIC_MAX_PLAYLIST_TRACKS', 200, 1, 1000)


class SpotifyClient:
    def __init__(self, auth):
        self.auth = auth
        self.token = None
        self.expires = 0
        self.cooldown = 0
        self.auth_failed_until = 0
        self.token_lock = asyncio.Lock()
        self.semaphore = asyncio.Semaphore(limit('MUSIC_SEARCH_CONCURRENCY', 2, 1, 8))
        self.cache = OrderedDict()

    @staticmethod
    async def read(response):
        size, chunks = 0, []
        async for chunk in response.aiter_bytes():
            size += len(chunk)
            if size > 1024 * 1024: raise public.PublicSpotifyError('too_large')
            chunks.append(chunk)
        try:
            result = json.loads(b''.join(chunks))
            if not isinstance(result, dict): raise ValueError()
            return result
        except (ValueError, TypeError):
            raise public.PublicSpotifyError('provider_unavailable') from None

    async def access_token(self, client):
        async with self.token_lock:
            now = time.monotonic()
            if self.token and now < self.expires: return self.token
            if now < self.auth_failed_until: raise public.PublicSpotifyError('spotify_auth')
            async with client.stream('POST', TOKEN, data={'grant_type': 'client_credentials'},
                                     auth=httpx.BasicAuth(*self.auth)) as response:
                if response.status_code == 429:
                    self.throttle(response)
                    raise public.PublicSpotifyError('rate_limited')
                if response.status_code in (400, 401, 403):
                    self.auth_failed_until = now + 60
                    raise public.PublicSpotifyError('spotify_auth')
                if response.status_code != 200: raise public.PublicSpotifyError('provider_unavailable')
                data = await self.read(response)
            token = data.get('access_token')
            if not isinstance(token, str) or not token or len(token) > 8192:
                raise public.PublicSpotifyError('spotify_auth')
            self.token = token
            try: ttl = float(data.get('expires_in', 3600))
            except (TypeError, ValueError): ttl = 3600
            self.expires = now + max(1, min(3600, ttl) - 30)
            return token

    def throttle(self, response):
        try: seconds = float(response.headers.get('retry-after', '30'))
        except ValueError: seconds = 30
        self.cooldown = time.monotonic() + max(1, min(3600, seconds))

    async def request(self, client, url, params=None):
        parsed = urlsplit(url)
        if (parsed.scheme != 'https' or parsed.hostname != 'api.spotify.com' or parsed.port not in (None, 443)
                or parsed.username or parsed.password or not parsed.path.startswith('/v1/') or parsed.fragment):
            raise public.PublicSpotifyError('invalid_pagination')
        for attempt in range(2):
            if time.monotonic() < self.cooldown: raise public.PublicSpotifyError('rate_limited')
            token = await self.access_token(client)
            async with client.stream('GET', url, params=params, headers={'Authorization': 'Bearer ' + token}) as response:
                status = response.status_code
                if status == 429:
                    self.throttle(response)
                    # Respect Retry-After; only one short retry inside the request budget.
                    delay = self.cooldown - time.monotonic()
                    if attempt == 0 and delay <= 2:
                        await asyncio.sleep(max(0, delay))
                        continue
                    raise public.PublicSpotifyError('rate_limited')
                if status == 401 and attempt == 0:
                    if self.token == token: self.token = None
                    continue
                if status == 401:
                    self.token = None
                    self.expires = 0
                    self.auth_failed_until = time.monotonic() + 60
                    raise public.PublicSpotifyError('spotify_auth')
                if status in (403, 404): raise public.PublicSpotifyError('private_or_unavailable')
                if status != 200: raise public.PublicSpotifyError('provider_unavailable')
                return await self.read(response)
        raise public.PublicSpotifyError('spotify_auth')

    async def collection(self, value, *, search=False):
        key = ('search' if search else 'link', value, playlist_limit())
        cached = self.cache.get(key)
        if cached and cached[0] > time.monotonic():
            self.cache.move_to_end(key)
            return deepcopy(cached[1])
        try:
            async with asyncio.timeout(45), self.semaphore, httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
                if search:
                    data = await self.request(client, API + '/search', {'q': value[:300], 'type': 'track', 'limit': 5})
                    items = (data.get('tracks') or {}).get('items') or []
                    result = public.Collection('search', value[:200], '', [entry for row in items if (entry := normalise(row))])
                else:
                    ref = public.reference(value)
                    if not ref: raise public.PublicSpotifyError('invalid_link')
                    kind, identifier = ref
                    if kind == 'share':
                        url = f'https://spotify.link/{identifier}'
                        async with client.stream('GET', url) as response:
                            ref = public.reference(response.headers.get('location', ''))
                            if response.status_code not in (301, 302, 303, 307, 308) or not ref or ref[0] == 'share':
                                raise public.PublicSpotifyError('invalid_link')
                        kind, identifier = ref
                    data = await self.request(client, f'{API}/{kind}s/{identifier}')
                    tracks, capped = [], False
                    if kind == 'track':
                        entry = normalise(data)
                        if entry: tracks.append(entry)
                    else:
                        page = data.get('tracks') or data.get('items')
                        if not isinstance(page, dict):
                            page = await self.request(client, f'{API}/{kind}s/{identifier}/tracks', {'limit': 50})
                        seen = set()
                        for _ in range(25):
                            rows = page.get('items') or []
                            if not isinstance(rows, list): raise public.PublicSpotifyError('provider_unavailable')
                            for row in rows:
                                # Playlist wrappers vs simplified album track objects.
                                item = row.get('track', row.get('item')) if isinstance(row, dict) and ('track' in row or 'item' in row) else row
                                entry = normalise(item, data.get('images') or [])
                                if entry:
                                    if len(tracks) >= playlist_limit():
                                        capped = True
                                        break
                                    tracks.append(entry)
                            next_url = page.get('next')
                            if capped or not next_url: break
                            if len(tracks) >= playlist_limit():
                                capped = True
                                break
                            if not isinstance(next_url, str) or next_url in seen:
                                raise public.PublicSpotifyError('invalid_pagination')
                            # Only paginate the same collection; never forward Bearer elsewhere.
                            parsed = urlsplit(next_url)
                            if parsed.path not in (f'/v1/{kind}s/{identifier}/tracks', f'/v1/{kind}s/{identifier}/items'):
                                raise public.PublicSpotifyError('invalid_pagination')
                            seen.add(next_url)
                            page = await self.request(client, next_url)
                        else:
                            capped = True
                    result = public.Collection(kind, str(data.get('name') or 'Spotify')[:200],
                                               f'https://open.spotify.com/{kind}/{identifier}', tracks, capped)
                if not result.tracks: raise public.PublicSpotifyError('empty_or_unavailable')
        except asyncio.CancelledError:
            raise
        except (httpx.HTTPError, TimeoutError):
            raise public.PublicSpotifyError('provider_unavailable') from None
        self.cache[key] = (time.monotonic() + 300, deepcopy(result))
        self.cache.move_to_end(key)
        while len(self.cache) > 128: self.cache.popitem(last=False)
        return result


def normalise(item, images=()):
    if not isinstance(item, dict) or item.get('is_local') or item.get('is_playable') is False:
        return None
    identifier = str(item.get('id') or '')
    ref = public.reference('spotify:track:' + identifier)
    artists = ', '.join(str(artist.get('name') or '') for artist in item.get('artists', []) if isinstance(artist, dict))[:120]
    title = str(item.get('name') or '').strip()[:200]
    if not ref or not artists or not title or item.get('type', 'track') != 'track': return None
    images = (item.get('album') or {}).get('images') or images
    image = str(images[0].get('url') or '') if images and isinstance(images[0], dict) else ''
    try: length = max(0, min(86400000, int(item.get('duration_ms') or 0)))
    except (TypeError, ValueError): length = 0
    return {'title': title, 'author': artists, 'uri': f'https://open.spotify.com/track/{identifier}',
            'artwork': image if image.startswith('https://') else '', 'length': length}


def client():
    auth = credentials()
    if auth is None: return None
    loop = asyncio.get_running_loop()
    state = _states.get(loop)
    if state is None or state.auth != auth:
        state = _states[loop] = SpotifyClient(auth)
    return state


async def metadata(value):
    state = client()
    if state is not None: return await state.collection(value)
    result = await public.metadata(value)
    maximum = playlist_limit()
    result.capped = result.capped or len(result.tracks) > maximum
    result.tracks = result.tracks[:maximum]
    return result


async def search(query):
    state = client()
    if state is None: return None
    return await state.collection(query, search=True)
