"""Official API behavior through httpx mock transport; never uses real Spotify."""
import asyncio
import json
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, patch

import httpx
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from utils import spotify_catalogue as catalogue, spotify_public as public

ID = 'A' * 22
URL = f'https://open.spotify.com/playlist/{ID}'


def item(number=1):
    return {'id':str(number).zfill(22),'name':f'Song {number}','type':'track',
            'artists':[{'name':'Synthetic Artist'}],'duration_ms':180000}


class OfficialSpotify(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.dict(os.environ,{'SPOTIFY_CLIENT_ID':'synthetic-id',
            'SPOTIFY_CLIENT_SECRET':'synthetic-secret','PYTHON_DOTENV_DISABLED':'1'},clear=True))
        self.calls = []
        self.token_calls = 0
        self.handler = lambda request: httpx.Response(200,json={})
        def respond(request):
            self.calls.append(request)
            if request.url.host == 'accounts.spotify.com':
                self.token_calls += 1
                return httpx.Response(200,json={'access_token':'synthetic-access-token','expires_in':3600})
            return self.handler(request)
        transport = httpx.MockTransport(respond)
        real = httpx.AsyncClient
        self.enterContext(patch.object(catalogue.httpx,'AsyncClient',side_effect=lambda **kw:real(transport=transport,**kw)))
        self.client = catalogue.SpotifyClient(catalogue.credentials())

    def test_track_album_playlist_variants_are_recognised_without_arbitrary_hosts(self):
        for kind in ('track','album','playlist'):
            for value in (f'spotify:{kind}:{ID}',f'https://open.spotify.com/{kind}/{ID}?si=test',
                          f'https://open.spotify.com/intl-de/{kind}/{ID}',f'https://open.spotify.com/embed/{kind}/{ID}'):
                self.assertEqual(public.reference(value),(kind,ID))
        for bad in ('https://open.spotify.com.evil.test/playlist/'+ID,
                    'https://secret@open.spotify.com/playlist/'+ID): self.assertIsNone(public.reference(bad))

    async def test_track_metadata_never_uses_preview_audio(self):
        data = item(); data['preview_url'] = 'https://example.test/preview.mp3'
        self.handler = lambda request:httpx.Response(200,json=data)
        result = await self.client.collection('spotify:track:'+ID)
        self.assertEqual(result.tracks[0]['title'],'Song 1')
        self.assertEqual(result.tracks[0]['length'],180000)
        self.assertNotIn('preview',json.dumps(result.tracks))

    async def test_album_pages_preserve_order_and_artist(self):
        def respond(request):
            if request.url.path.endswith('/tracks'):
                return httpx.Response(200,json={'items':[item(3)],'next':None})
            return httpx.Response(200,json={'name':'Synthetic Album','tracks':{'items':[item(1),item(2)],
                'next':f'https://api.spotify.com/v1/albums/{ID}/tracks?offset=2'}})
        self.handler = respond
        result = await self.client.collection('spotify:album:'+ID)
        self.assertEqual([entry['title'] for entry in result.tracks],['Song 1','Song 2','Song 3'])
        self.assertTrue(all(entry['author']=='Synthetic Artist' for entry in result.tracks))

    async def test_playlist_pages_skip_unavailable_and_local_entries_and_keep_duplicates(self):
        def respond(request):
            if request.url.path.endswith('/tracks'):
                return httpx.Response(200,json={'items':[{'track':item(1)},{'track':item(3)}],'next':None})
            return httpx.Response(200,json={'name':'Synthetic Playlist','tracks':{
                'items':[{'track':item(1)},{'track':None},{'track':{**item(2),'is_local':True}}],
                'next':f'https://api.spotify.com/v1/playlists/{ID}/tracks?offset=3'}})
        self.handler = respond
        result = await self.client.collection(URL)
        self.assertEqual([entry['title'] for entry in result.tracks],['Song 1','Song 1','Song 3'])

    async def test_cap_avoids_fetching_thousands_of_tracks(self):
        os.environ['MUSIC_MAX_PLAYLIST_TRACKS']='2'
        self.handler = lambda request:httpx.Response(200,json={'name':'Capped', 'tracks':{
            'items':[{'track':item(1)},{'track':item(2)}],
            'next':f'https://api.spotify.com/v1/playlists/{ID}/tracks?offset=2'}})
        result = await self.client.collection(URL)
        self.assertTrue(result.capped)
        self.assertEqual(len(result.tracks),2)
        self.assertEqual(len([request for request in self.calls if request.url.host=='api.spotify.com']),1)

    async def test_private_playlist_fails_without_requesting_user_scopes(self):
        self.handler = lambda request:httpx.Response(403,json={'error':{'message':'synthetic'}})
        with self.assertRaises(public.PublicSpotifyError) as error: await self.client.collection(URL)
        self.assertEqual(error.exception.code,'private_or_unavailable')
        token_request = self.calls[0]
        self.assertIn(b'grant_type=client_credentials',token_request.content)
        self.assertNotIn(b'scope=',token_request.content)

    async def test_empty_playlist_has_distinct_message(self):
        self.handler = lambda request:httpx.Response(200,json={'name':'Empty','tracks':{'items':[],'next':None}})
        with self.assertRaises(public.PublicSpotifyError) as error: await self.client.collection(URL)
        self.assertEqual(error.exception.code,'empty_or_unavailable')

    async def test_rate_limit_cooldown_stops_followup_requests(self):
        self.handler = lambda request:httpx.Response(429,headers={'Retry-After':'120'})
        for _ in range(2):
            with self.assertRaises(public.PublicSpotifyError) as error: await self.client.collection(URL)
            self.assertEqual(error.exception.code,'rate_limited')
        self.assertEqual(len([r for r in self.calls if r.url.host=='api.spotify.com']),1)

    async def test_short_rate_limit_retries_once_and_then_succeeds(self):
        count=0
        def respond(request):
            nonlocal count
            count += 1
            if count == 1: return httpx.Response(429,headers={'Retry-After':'0.001'})
            return httpx.Response(200,json=item())
        self.handler=respond
        result=await self.client.collection('spotify:track:'+ID)
        self.assertEqual(len(result.tracks),1)
        self.assertEqual(count,2)

    async def test_bearer_token_is_never_sent_to_foreign_pagination_host(self):
        self.handler = lambda request:httpx.Response(200,json={'tracks':{'items':[{'track':item()}],
            'next':f'https://evil.example/v1/playlists/{ID}/tracks?offset=1'}})
        with self.assertRaises(public.PublicSpotifyError) as error: await self.client.collection(URL)
        self.assertEqual(error.exception.code,'invalid_pagination')
        self.assertTrue(all(r.url.host in ('api.spotify.com','accounts.spotify.com') for r in self.calls))

    async def test_401_refreshes_once_without_infinite_auth_loop(self):
        self.handler = lambda request:httpx.Response(401,json={'error':'synthetic'})
        with self.assertRaises(public.PublicSpotifyError) as error: await self.client.collection(URL)
        self.assertEqual(error.exception.code,'spotify_auth')
        self.assertEqual(self.token_calls,2)
        self.assertEqual(len(self.calls),4)

    async def test_search_uses_official_metadata_and_reuses_cached_token_and_results(self):
        self.handler = lambda request:httpx.Response(200,json={'tracks':{'items':[item(1),item(2)]}})
        first = await self.client.collection('Synthetic song',search=True)
        first.tracks.clear()
        second = await self.client.collection('Synthetic song',search=True)
        self.assertEqual(len(second.tracks),2)
        self.assertEqual(self.token_calls,1)
        self.assertEqual(len(self.calls),2)
        self.assertEqual(self.calls[1].url.params['type'],'track')

    async def test_cache_is_bounded_and_expired_entries_reload(self):
        self.handler=lambda request:httpx.Response(200,json={'tracks':{'items':[item()]}})
        for number in range(130): await self.client.collection(str(number),search=True)
        self.assertEqual(len(self.client.cache),128)
        key=next(iter(self.client.cache))
        self.client.cache[key]=(0,self.client.cache[key][1])
        before=len(self.calls)
        await self.client.collection(key[1],search=True)
        self.assertEqual(len(self.calls),before+1)

    async def test_missing_credentials_preserves_public_link_path_and_skips_text_metadata(self):
        with patch.dict(os.environ,{},clear=True), patch.object(public,'metadata',AsyncMock(return_value=public.Collection('playlist','Public',URL,[{'title':'Synthetic'}]))) as metadata:
            self.assertIsNone(await catalogue.search('Synthetic'))
            result=await catalogue.metadata(URL)
        metadata.assert_awaited_once_with(URL)
        self.assertEqual(result.name,'Public')
        self.assertEqual(self.calls,[])

    async def test_official_metadata_is_preferred_when_credentials_are_present(self):
        self.handler=lambda request:httpx.Response(200,json=item())
        with patch.object(public,'metadata',AsyncMock(side_effect=AssertionError('no embed needed'))):
            result=await catalogue.metadata('spotify:track:'+ID)
        self.assertEqual(result.tracks[0]['title'],'Song 1')

    async def test_share_url_only_follows_a_valid_spotify_destination(self):
        def respond(request):
            if request.url.host=='spotify.link':
                return httpx.Response(302,headers={'Location':'https://open.spotify.com/track/'+ID})
            return httpx.Response(200,json=item())
        self.handler=respond
        result=await self.client.collection('https://spotify.link/abc123')
        self.assertEqual(result.kind,'track')
        share=next(r for r in self.calls if r.url.host=='spotify.link')
        self.assertNotIn('Authorization',share.headers)
