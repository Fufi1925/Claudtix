"""Exercise Lavalink's asynchronous load errors, not just successful play PATCHes."""
import asyncio
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, MagicMock, patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED']='1'
from cogs.commands.music import Music
from utils import spotify_public
import wavelink


def song(source='youtube'):
    return NS(title='Synthetic Song',author='Synthetic Artist',length=180000,source=source,uri='https://example.test/song',extras={})


class PlaybackFailures(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.cog=Music.__new__(Music)
        self.cog.client=NS(user=NS(id=44))  # Main-bot identity; additional bots have their own history namespace.
        self.cog.PLAY_START_TIMEOUT=.03
        self.cog.PLAY_SETTLE_SECONDS=.005
        self.cog._set_voice_status=AsyncMock()
        self.cog.display_player_embed=AsyncMock()
        self.ctx=NS(guild=NS(id=1),channel=object(),send=AsyncMock())
        self.player=NS(guild=self.ctx.guild,ctx=self.ctx,connected=True,playing=False,current=None,
                       autoplay=wavelink.AutoPlayMode.disabled,stop=AsyncMock(),
                       queue=MagicMock(is_empty=False,mode=wavelink.QueueMode.normal,get_wait=AsyncMock(),put_wait=AsyncMock()))
        self.enterContext(patch('utils.guild_locale.language',return_value='de'))

    async def start(self,track):
        self.player.current=track;self.player.playing=True
        await self.cog.on_wavelink_track_start(NS(player=self.player,track=track))
        await self.cog.on_wavelink_player_update(NS(player=self.player,connected=True,position=500))

    async def test_failed_start_retries_same_song_on_another_provider_and_only_shows_success_panel(self):
        first= song();fallback=song('soundcloud')
        async def play(track):
            await self.start(track)
            if track is first:
                await self.cog.on_wavelink_track_exception(NS(player=self.player,track=track))
                await self.cog.on_wavelink_track_end(NS(player=self.player,track=track,reason='loadFailed'))
        self.player.play=AsyncMock(side_effect=play)
        with patch.object(spotify_public,'audio',AsyncMock(return_value=fallback)) as resolver:
            result=await self.cog._play_track(self.player,first,self.ctx)
        self.assertTrue(result)
        self.assertEqual(self.player.play.await_count,2)
        self.cog.display_player_embed.assert_awaited_once_with(self.player,fallback,self.ctx)
        self.assertIn('youtube',resolver.await_args.kwargs['exclude_sources'])
        self.player.queue.get_wait.assert_not_awaited()
        self.assertFalse(self.player._cloudtix_playback_blocked)

    async def test_load_failed_without_start_stops_playlist_after_first_song_instead_of_draining_fifty(self):
        track=song()
        async def play(t):
            self.player.current=None;self.player.playing=False
            await self.cog.on_wavelink_track_end(NS(player=self.player,track=t,reason='loadFailed'))
        self.player.play=AsyncMock(side_effect=play)
        self.player.queue.get_wait=AsyncMock(return_value=track)
        self.cog._spotify_queue_locks={}
        self.cog._resolve_one=AsyncMock(return_value=(track,None))
        collection=spotify_public.Collection('playlist','Synthetic','https://open.spotify.com/playlist/'+'A'*22,[{'title':'Song'}]*50)
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)):
            await self.cog._load_spotify(self.ctx,self.player,collection)
        self.cog._resolve_one.assert_awaited_once()
        self.player.play.assert_awaited_once()
        self.player.queue.get_wait.assert_awaited_once()
        self.cog.display_player_embed.assert_not_awaited()
        self.assertTrue(self.player._cloudtix_playback_blocked)

    async def test_patch_success_without_start_event_is_not_reported_as_playback(self):
        self.player.play=AsyncMock()
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)):
            self.assertFalse(await self.cog._play_track(self.player,song(),self.ctx))
        self.cog.display_player_embed.assert_not_awaited()
        self.player.stop.assert_awaited_once()
        self.ctx.send.assert_awaited_once()

    async def test_unresponsive_play_request_is_bounded_and_keeps_remaining_queue(self):
        async def never_returns(track):
            await asyncio.Event().wait()
        self.player.play=AsyncMock(side_effect=never_returns)
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)):
            async with asyncio.timeout(.2):
                self.assertFalse(await self.cog._play_track(self.player,song(),self.ctx))
        self.player.queue.get_wait.assert_not_awaited()
        self.cog.display_player_embed.assert_not_awaited()

    async def test_named_search_retries_a_different_matching_youtube_video(self):
        original, alternate = song(), song()
        original.identifier = 'original-id'
        original.extras['cloudtix_title_search'] = True
        alternate.identifier = 'other-id'
        cover = song()
        cover.identifier = 'cover-id'
        cover.title = 'Synthetic Song Cover'

        async def play(track):
            if track is original:
                await self.cog.on_wavelink_track_exception(NS(
                    player=self.player, track=track, exception={'message': 'Video unavailable'}))
            else:
                await self.start(track)

        self.player.play = AsyncMock(side_effect=play)
        with patch('cogs.commands.music.music_search.search', AsyncMock(
                return_value=[original, cover, alternate])) as search:
            self.assertTrue(await self.cog._play_track(self.player, original, self.ctx))
        search.assert_awaited_once_with('Synthetic Song Synthetic Artist', source='ytsearch', node=None)
        self.assertEqual([c.args[0].identifier for c in self.player.play.await_args_list],
                         ['original-id', 'other-id'])

    async def test_unsupported_soundcloud_format_tries_one_matching_upload(self):
        original, wrong, preview, fallback = (song('soundcloud') for _ in range(4))
        original.identifier, wrong.identifier, preview.identifier, fallback.identifier = ('original', 'wrong', 'preview', 'fallback')
        wrong.author = 'Other Artist'
        preview.is_preview = True

        async def play(track):
            if track is original:
                await self.cog.on_wavelink_track_exception(NS(player=self.player, track=track,
                    exception={'cause': 'RuntimeException: Did not detect any supported formats'}))
            else:
                await self.start(track)

        self.player.play = AsyncMock(side_effect=play)
        with patch('cogs.commands.music.music_search.search', AsyncMock(
                return_value=[original, wrong, preview, fallback])) as search:
            self.assertTrue(await self.cog._play_track(self.player, original, self.ctx))
        search.assert_awaited_once_with('Synthetic Song Synthetic Artist', source='scsearch', node=None)
        self.assertEqual([call.args[0] for call in self.player.play.await_args_list], [original, fallback])
        self.cog.display_player_embed.assert_awaited_once_with(self.player, fallback, self.ctx)
        self.player.queue.get_wait.assert_not_awaited()

    async def test_late_soundcloud_format_failure_does_not_repeat_the_same_source(self):
        original, alternate = song('soundcloud'), song('soundcloud')
        original.identifier, alternate.identifier = 'original', 'alternate'
        self.player.play = AsyncMock(side_effect=self.start)
        self.assertTrue(await self.cog._play_track(self.player, original, self.ctx))
        exception = {'cause': 'Did not detect any supported formats'}

        async def search(query, *, source, node):
            return [original, alternate] if source == 'scsearch' else []

        with patch('cogs.commands.music.music_search.search', AsyncMock(side_effect=search)) as resolve:
            await self.cog.on_wavelink_track_exception(NS(player=self.player, track=original, exception=exception))
            self.assertIs(self.player.current, alternate)
            await self.cog.on_wavelink_track_exception(NS(player=self.player, track=alternate, exception=exception))
        self.assertEqual([call.kwargs['source'] for call in resolve.await_args_list], ['scsearch', 'ytmsearch', 'ytsearch'])
        self.assertTrue(self.player._cloudtix_playback_blocked)
        self.player.queue.get_wait.assert_not_awaited()

    async def test_replaced_event_never_consumes_next_track_or_disconnects(self):
        self.player.disconnect=AsyncMock()
        await self.cog.on_track_end(NS(player=self.player,track=song(),reason='replaced'))
        self.player.queue.get_wait.assert_not_awaited()
        self.player.disconnect.assert_not_awaited()

    async def test_normal_finish_advances_exactly_one_song(self):
        self.cog._play_track=AsyncMock(return_value=True)
        track=song();self.player.queue.get_wait.return_value=track
        await self.cog.on_track_end(NS(player=self.player,track=song(),reason='finished'))
        self.player.queue.get_wait.assert_awaited_once()
        self.cog._play_track.assert_awaited_once_with(self.player,track,self.ctx)

    async def test_autoplay_has_only_one_queue_owner(self):
        self.player.autoplay=wavelink.AutoPlayMode.enabled
        self.cog._play_track=AsyncMock()
        await self.cog.on_track_end(NS(player=self.player,track=song(),reason='finished'))
        self.player.queue.get_wait.assert_not_awaited()
        self.cog._play_track.assert_not_awaited()

    async def test_late_failure_after_confirmed_start_retries_provider_and_ignores_old_end(self):
        first=song();fallback=song('soundcloud')
        self.player.play=AsyncMock(side_effect=self.start)
        self.assertTrue(await self.cog._play_track(self.player,first,self.ctx))
        with patch.object(spotify_public,'audio',AsyncMock(return_value=fallback)):
            await self.cog.on_wavelink_track_exception(NS(player=self.player,track=first))
        await self.cog.on_wavelink_track_end(NS(player=self.player,track=first,reason='loadFailed'))
        self.assertIs(self.player.current,fallback)
        self.assertFalse(self.player._cloudtix_playback_blocked)
        self.player.queue.get_wait.assert_not_awaited()
        self.assertEqual(self.cog.display_player_embed.await_count,2)

    async def test_stuck_track_recovers_once_despite_duplicate_failure_events(self):
        first=song();fallback=song('soundcloud')
        self.player.play=AsyncMock(side_effect=self.start)
        self.assertTrue(await self.cog._play_track(self.player,first,self.ctx))
        with patch.object(spotify_public,'audio',AsyncMock(return_value=fallback)) as resolve:
            await asyncio.gather(self.cog.on_wavelink_track_stuck(NS(player=self.player,track=first)),
                                 self.cog.on_wavelink_track_exception(NS(player=self.player,track=first)))
        resolve.assert_awaited_once()
        self.assertEqual(self.player.play.await_count,2)

    async def test_audio_source_failure_is_not_misreported_as_zero_search_matches(self):
        with self.assertRaises(spotify_public.PublicSpotifyError) as error:
            await spotify_public.audio({'title':'Song','author':'Artist'},AsyncMock(side_effect=RuntimeError('source offline')))
        self.assertEqual(error.exception.code,'audio_unavailable')

    async def test_headless_dashboard_start_waits_for_real_start_without_sending_a_chat_panel(self):
        self.player.play=AsyncMock(side_effect=self.start)
        self.assertTrue(await self.cog._play_track(self.player,song()))
        self.cog.display_player_embed.assert_not_awaited()

    async def test_track_start_without_audio_progress_never_shows_playing(self):
        async def only_start(track):
            self.player.current=track
            await self.cog.on_wavelink_track_start(NS(player=self.player,track=track))
            await self.cog.on_wavelink_player_update(NS(player=self.player,connected=True,position=0))
            await self.cog.on_wavelink_player_update(NS(player=self.player,connected=False,position=500))
        self.player.play=AsyncMock(side_effect=only_start)
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)):
            self.assertFalse(await self.cog._play_track(self.player,song(),self.ctx))
        self.cog.display_player_embed.assert_not_awaited()

    async def test_rate_limit_temporarily_excludes_youtube_for_only_the_affected_node(self):
        self.player.node=NS(identifier='private-node')
        self.cog._note_source_failure(self.player,song(),{'message':'All clients failed','cause':'HTTP 429 Too Many Requests'})
        self.assertEqual(self.cog._unavailable_sources(self.player),{'youtube'})
        self.assertEqual(self.cog._unavailable_sources(NS(node=NS(identifier='another-node'))),set())
        with patch('cogs.commands.music.time.monotonic',return_value=10**15):
            self.assertEqual(self.cog._unavailable_sources(self.player),set())

    async def test_login_requirement_does_not_block_the_next_title_search(self):
        self.cog._note_source_failure(self.player,song(),{'cause':'This video requires login'})
        self.assertEqual(self.cog._unavailable_sources(self.player), set())
        available=song()
        with patch.object(wavelink.Playable,'search',AsyncMock(return_value=[available])) as search:
            result=await self.cog.search_tracks('Synthetic Song',player=self.player)
        self.assertEqual(result,[available])
        search.assert_awaited_once()
        self.assertNotEqual(search.await_args.kwargs['source'], 'scsearch')

    async def test_final_failure_replaces_existing_playing_panel_and_clears_voice_status(self):
        message=NS(channel=self.ctx.channel,edit=AsyncMock())
        self.player._cloudtix_music_panel=message
        self.player.play=AsyncMock()
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)):
            self.assertFalse(await self.cog._play_track(self.player,song(),self.ctx))
        message.edit.assert_awaited_once()
        self.ctx.send.assert_not_awaited()
        self.cog._set_voice_status.assert_awaited_with(self.player,None)

    async def test_late_exception_after_exhausted_retries_does_not_restart_music(self):
        track=song();self.player.play=AsyncMock()
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)) as resolve:
            self.assertFalse(await self.cog._play_track(self.player,track,self.ctx))
            await self.cog.on_wavelink_track_exception(NS(player=self.player,track=track,exception={'cause':'This video requires login'}))
        self.player.play.assert_awaited_once();resolve.assert_awaited_once()

    async def test_login_error_is_explained_without_requesting_spotify_credentials(self):
        track=song()
        async def play(t):
            self.player.current=t
            await self.cog.on_wavelink_track_exception(NS(player=self.player,track=t,exception={'cause':'This video requires login.'}))
        self.player.play=AsyncMock(side_effect=play)
        self.cog._music_notice=AsyncMock()
        with patch.object(spotify_public,'audio',AsyncMock(return_value=None)):
            self.assertFalse(await self.cog._play_track(self.player,track,self.ctx))
        notice=self.cog._music_notice.await_args.args[-1]
        self.assertIn('YouTube',notice);self.assertIn('Anmeldung',notice)
        self.assertIn('Spotify-Premium löst diese Sperre nicht',notice)

    async def test_preview_audio_is_rejected_even_when_advertised_with_full_duration(self):
        preview=song('soundcloud');preview.is_preview=True
        full=song('soundcloud')
        result=await spotify_public.audio({'title':'Synthetic Song','author':'Synthetic Artist','length':180000},AsyncMock(return_value=[preview,full]))
        self.assertIs(result,full)

    async def test_native_autoplay_panel_waits_for_server_audio_progress(self):
        track=song();self.player.current=track;self.player.autoplay=wavelink.AutoPlayMode.enabled
        await self.cog.on_wavelink_track_start(NS(player=self.player,track=track))
        self.cog.display_player_embed.assert_not_awaited()
        loading_status = self.cog._set_voice_status.await_args.args[1]
        self.assertIn('Startet:', loading_status)
        self.assertNotIn('Spielt:', loading_status)
        await self.cog.on_wavelink_player_update(NS(player=self.player,connected=True,position=500))
        self.cog.display_player_embed.assert_awaited_once()
        await self.cog.on_wavelink_player_update(NS(player=self.player,connected=True,position=1000))
        self.cog.display_player_embed.assert_awaited_once()

    async def test_dashboard_does_not_extrapolate_playback_without_audio_progress(self):
        from api.routes.music import _live_state
        self.player.current=song();self.player.playing=True;self.player.position=99999
        state={'progress':asyncio.Event(),'failed':asyncio.Event()}
        self.player._cloudtix_play_attempt=state
        with patch('api.routes.music._player_for',return_value=self.player):
            pending=_live_state(None,1)
            self.assertFalse(pending['playing']);self.assertEqual(pending['position'],0)
            state['progress'].set()
            self.assertTrue(_live_state(None,1)['playing'])
            state['failed'].set()
            self.assertFalse(_live_state(None,1)['playing'])

    async def test_music_panel_is_edited_instead_of_sending_every_track_as_a_new_message(self):
        del self.cog.display_player_embed
        message=NS(channel=self.ctx.channel,edit=AsyncMock())
        self.ctx.send.return_value=message
        with patch('cogs.commands.music.MusicControlView',return_value=MagicMock()):
            await self.cog.display_player_embed(self.player,song(),self.ctx)
            await self.cog.display_player_embed(self.player,song('soundcloud'),self.ctx)
        self.ctx.send.assert_awaited_once();message.edit.assert_awaited_once()


if __name__=='__main__':unittest.main()
