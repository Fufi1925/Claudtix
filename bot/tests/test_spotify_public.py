"""Public Spotify catalogue import and background audio queue without secrets."""
import asyncio
from copy import deepcopy
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import wavelink
import unittest
from unittest.mock import AsyncMock, MagicMock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import spotify_public as public

IDENTIFIER = 'A' * 22
TRACK = 'B' * 22
URL = 'https://open.spotify.com/playlist/' + IDENTIFIER


def page(kind='playlist', tracks=2):
    items = [{'uri': 'spotify:track:' + chr(66+i) * 22, 'title': f'Synthetic song {i}',
              'subtitle': 'Synthetic Artist', 'duration': 180000} for i in range(tracks)]
    entity = {'uri': f'spotify:{kind}:{IDENTIFIER}', 'title': 'Synthetic public list',
              'trackList': items, 'coverArt': {'sources': [{'url': 'https://image-cdn.spotifycdn.com/fixture'}]}}
    if kind == 'track':
        entity.update(uri=f'spotify:track:{IDENTIFIER}', artists=[{'name':'Synthetic Artist'}],duration=180000)
    return '<script id="__NEXT_DATA__" type="application/json">'+json.dumps({'props':{'pageProps':{'state':{'data':{'entity':entity}}}}})+'</script>'


class SpotifyPublicTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        public._cache.clear()
        self.enterContext(patch.dict(os.environ, {'PYTHON_DOTENV_DISABLED':'1'}, clear=True))

    def test_only_canonical_public_spotify_hosts_and_kinds_are_accepted(self):
        self.assertEqual(public.reference(URL+'?si=discarded'), ('playlist', IDENTIFIER))
        self.assertEqual(public.reference('spotify:album:'+IDENTIFIER), ('album',IDENTIFIER))
        self.assertEqual(public.reference('https://open.spotify.com/intl-de/track/'+IDENTIFIER), ('track',IDENTIFIER))
        self.assertEqual(public.reference('https://spotify.link/abcXYZ123'),('share','abcXYZ123'))
        for url in ('https://evil.test/playlist/'+IDENTIFIER, 'http://open.spotify.com/playlist/'+IDENTIFIER,
                    'https://user:secret@open.spotify.com/playlist/'+IDENTIFIER,
                    'https://open.spotify.com:123/playlist/'+IDENTIFIER, 'file:///secret'):
            self.assertIsNone(public.reference(url))

    def test_public_playlist_album_track_parse_without_api_credentials_or_preview_audio(self):
        for kind in ('playlist','album','track'):
            result = public.parse(page(kind), kind, IDENTIFIER)
            self.assertEqual(result.kind, kind)
            self.assertTrue(result.tracks)
            self.assertTrue(all(t['author']=='Synthetic Artist' for t in result.tracks))
            self.assertTrue(all(t['uri'].startswith('https://open.spotify.com/track/') for t in result.tracks))
            self.assertTrue(all('audioPreview' not in t for t in result.tracks))

    def test_private_unavailable_or_mismatched_pages_are_not_bypassed(self):
        for html in ('<script id="__NEXT_DATA__">{"props":{"pageProps":{"status":404}}}</script>',
                     '<html>login required</html>',page().replace('spotify:playlist:','spotify:album:')):
            with self.assertRaises(public.PublicSpotifyError):public.parse(html,'playlist',IDENTIFIER)

    async def test_concurrent_calls_share_one_metadata_read_and_results_are_isolated(self):
        calls=0
        async def read(*args):
            nonlocal calls
            calls+=1
            await asyncio.sleep(.01)
            return public.parse(page(),'playlist',IDENTIFIER)
        with patch.object(public,'_read',read):
            a,b = await asyncio.gather(public.metadata(URL),public.metadata(URL+'?si=another'))
            a.tracks[0]['title']='edited'
            c=await public.metadata(URL)
        self.assertEqual(calls,1)
        self.assertNotEqual(a.tracks[0]['title'],b.tracks[0]['title'])
        self.assertNotEqual(a.tracks[0]['title'],c.tracks[0]['title'])

    async def test_rate_limit_is_cached_instead_of_hammering_public_spotify(self):
        with patch.object(public,'_read',AsyncMock(side_effect=public.PublicSpotifyError('rate_limited'))) as read:
            for _ in range(3):
                with self.assertRaises(public.PublicSpotifyError):await public.metadata(URL)
            read.assert_awaited_once()

    async def test_http_reads_only_official_embed_without_credentials_and_rejects_offsite_share_redirect(self):
        requested=[]
        class Response:
            status_code=200
            is_redirect=False
            headers={}
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            async def aiter_bytes(self):yield page().encode()
        response=Response()
        class Client:
            def __init__(self,**kwargs):
                self.kwargs=kwargs
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            def stream(self,method,url,**kwargs):
                requested.append((method,url,kwargs));return response
        with patch.object(public.httpx,'AsyncClient',Client):
            result=await public._read('playlist',IDENTIFIER)
            self.assertEqual(len(result.tracks),2)
            self.assertEqual(requested,[('GET','https://open.spotify.com/embed/playlist/'+IDENTIFIER,{})])
            response.status_code=302;response.is_redirect=True;response.headers={'location':'https://evil.test/secret'}
            with self.assertRaises(public.PublicSpotifyError):await public._read('share','abc123')
        self.assertEqual(len(requested),2,'an external redirect must not be followed')

    async def test_cancelled_subscriber_does_not_cancel_shared_metadata_read(self):
        gate=asyncio.Event()
        async def read(*args):
            await gate.wait();return public.parse(page(),'playlist',IDENTIFIER)
        with patch.object(public,'_read',read):
            first=asyncio.create_task(public.metadata(URL));second=asyncio.create_task(public.metadata(URL))
            await asyncio.sleep(0);first.cancel();await asyncio.gather(first,return_exceptions=True)
            gate.set();result=await second
        self.assertEqual(len(result.tracks),2)

    async def test_matching_rejects_wrong_artist_live_versions_and_short_preview_clips(self):
        entry={'title':'Synthetic Song','author':'Correct Artist','length':180000}
        wrong=NS(title='Synthetic Song',author='Other Person',length=180000,is_stream=False)
        cover=NS(title='Synthetic Song cover Correct Artist',author='Correct Artist',length=180000,is_stream=False)
        preview=NS(title='Synthetic Song',author='Correct Artist',length=30000,is_stream=False)
        right=NS(title='Synthetic Song Official Audio',author='Correct Artist - Topic',length=181000,is_stream=False)
        search=AsyncMock(return_value=[wrong,cover,preview,right])
        self.assertIs(await public.audio(entry,search),right)
        search.assert_awaited_once()

    async def test_audio_provider_fallback_and_rate_limit_are_distinct(self):
        entry={'title':'Song','author':'Artist','length':180000}
        good=NS(title='Song',author='Artist',length=180000,is_stream=False)
        search=AsyncMock(side_effect=[[],[],[good]])
        self.assertIs(await public.audio(entry,search),good)
        self.assertEqual([call.kwargs['source'] for call in search.await_args_list],['ytmsearch','ytsearch','scsearch'])
        search=AsyncMock(side_effect=[RuntimeError('HTTP 429'), [good]])
        self.assertIs(await public.audio(entry,search),good)
        self.assertEqual([call.kwargs['source'] for call in search.await_args_list],['ytmsearch','scsearch'])
        search=AsyncMock(side_effect=RuntimeError('HTTP 429'))
        with self.assertRaises(public.PublicSpotifyError) as error:
            await public.audio(entry,search)
        self.assertEqual(error.exception.code, 'rate_limited')
        self.assertEqual([call.kwargs['source'] for call in search.await_args_list],['ytmsearch','scsearch'])

    async def test_api_imports_metadata_without_a_connected_lavalink_or_spotify_variables(self):
        from api.routes.music import _resolve
        result=public.parse(page(),'playlist',IDENTIFIER)
        with patch.object(public,'metadata',AsyncMock(return_value=result)):
            tracks=await _resolve(URL)
        self.assertEqual(len(tracks),2)

    async def test_saved_spotify_tracks_resolve_by_title_and_artist_without_spotify_api(self):
        from cogs.commands.music import Music
        entry=public.parse(page(),'playlist',IDENTIFIER).tracks[0]
        expected=object()
        with patch.object(public,'audio',AsyncMock(return_value=expected)) as resolve:
            result,why=await Music.__new__(Music)._resolve_one(entry)
        self.assertIs(result,expected);self.assertIsNone(why);resolve.assert_awaited_once()

    async def test_background_import_preserves_current_song_and_order_without_clearing_queue(self):
        from cogs.commands.music import Music
        cog=Music.__new__(Music);cog._spotify_queue_locks={}
        tracks=[object(),object()]
        cog._resolve_one=AsyncMock(side_effect=[(tracks[0],None),(tracks[1],None)])
        cog.display_player_embed=AsyncMock()
        player=NS(guild=NS(id=1),connected=True,playing=True,play=AsyncMock(),queue=MagicMock(put_wait=AsyncMock(),clear=AsyncMock()))
        ctx=NS(guild=NS(id=1),send=AsyncMock())
        with patch('utils.guild_locale.language',return_value='de'):
            await cog._load_spotify(ctx,player,public.parse(page(),'playlist',IDENTIFIER))
        self.assertEqual([c.args[0][0] for c in player.queue.put_wait.await_args_list],tracks)
        player.play.assert_not_awaited();player.queue.clear.assert_not_awaited();ctx.send.assert_awaited_once()

    async def test_idle_player_starts_first_match_before_resolving_remaining_tracks(self):
        from cogs.commands.music import Music
        cog=Music.__new__(Music);cog._spotify_queue_locks={};events=[]
        tracks=[object(),object()];pending=[]
        async def resolve(entry, **_kw):
            events.append('resolve');return tracks[len(events)-1 if len(events)<2 else 1],None
        async def put(tracks):pending.extend(tracks)
        async def get():return pending.pop(0)
        player=NS(guild=NS(id=1),connected=True,playing=False,queue=MagicMock(put_wait=put,get_wait=get))
        async def play(track):events.append('play');player.playing=True
        player.play=play;cog._resolve_one=resolve;cog.display_player_embed=AsyncMock()
        async def start(p,t,c):await play(t);return True
        cog._play_track=start
        ctx=NS(guild=NS(id=1),send=AsyncMock())
        await cog._load_spotify(ctx,player,public.parse(page(),'playlist',IDENTIFIER))
        self.assertEqual(events,['resolve','play','resolve'])

    async def test_track_end_does_not_disconnect_while_playlist_is_still_loading(self):
        import wavelink
        from cogs.commands.music import Music
        cog=Music.__new__(Music)
        player=NS(guild=NS(id=1),ctx=None,_cloudtix_spotify_loading=1,
                  queue=NS(is_empty=True,mode=wavelink.QueueMode.normal),disconnect=AsyncMock())
        await cog.on_track_end(NS(player=player,track=None))
        player.disconnect.assert_not_awaited()

    async def test_disconnected_player_cancels_import_without_filling_a_dead_queue(self):
        from cogs.commands.music import Music
        cog=Music.__new__(Music);cog._spotify_queue_locks={};cog._resolve_one=AsyncMock()
        player=NS(connected=False,_cloudtix_spotify_loading=1)
        ctx=NS(guild=NS(id=1),send=AsyncMock())
        await cog._load_spotify(ctx,player,public.parse(page(),'playlist',IDENTIFIER))
        cog._resolve_one.assert_not_awaited();ctx.send.assert_not_awaited()
        self.assertEqual(player._cloudtix_spotify_loading,0)


if __name__=='__main__':unittest.main()
