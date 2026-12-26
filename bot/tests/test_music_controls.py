"""Control/status/panel races with synthetic Discord and Lavalink fixtures only."""
import asyncio
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

os.environ['PYTHON_DOTENV_DISABLED'] = '1'
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discord
import wavelink
from cogs.commands.music import Music, MusicControlView, VOICE_MUSIC_EMOJI


def song(title='Synthetic Song'):
    return NS(title=title, author='Synthetic Artist', length=180000,
              uri='https://example.test/audio', extras={}, artwork=None, source='youtube')


class Controls(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.cog = Music.__new__(Music)
        self.guild = NS(id=11, voice_client=None)
        self.channel = NS(id=22, edit=AsyncMock(), last_message_id=100)
        self.text = NS(id=33, last_message_id=100)
        self.ctx = NS(guild=self.guild, channel=self.text, send=AsyncMock(), cog=self.cog,
                      author=NS(display_name='Fixture User', mention='<@123>', voice=NS(channel=self.channel)))
        self.player = NS(guild=self.guild, channel=self.channel, ctx=self.ctx, current=song(),
                         connected=True, playing=True, paused=False,
                         autoplay=wavelink.AutoPlayMode.disabled, pause=AsyncMock(),
                         stop=AsyncMock(), seek=AsyncMock(), disconnect=AsyncMock(),
                         queue=MagicMock(is_empty=True, mode=wavelink.QueueMode.normal))
        self.guild.voice_client = self.player
        self.ctx.voice_client = self.player
        self.cog.client = NS(user=NS(id=44))
        self.cog._recovery_snapshots = {}
        self.cog._settings_for = AsyncMock(return_value={'stay_forever': True})
        self.enterContext(patch('utils.guild_locale.language', return_value='de'))
        self.views = self.enterContext(patch('cogs.commands.music.MusicControlView', side_effect=lambda *a, **kw: MagicMock()))
        async def send(**kwargs):
            previous = max(self.text.last_message_id or 0, 100)
            message = NS(id=previous + 1, channel=self.text, edit=AsyncMock(), delete=AsyncMock())
            self.text.last_message_id = message.id
            return message
        self.ctx.send.side_effect = send
        async def pause(value):
            self.player.paused = value
        self.player.pause.side_effect = pause

    async def asyncTearDown(self):
        tasks = list(getattr(self.cog, '_panel_tasks', ()))
        for task in tasks: task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    def interaction(self):
        return NS(guild_id=self.guild.id, guild=self.guild, user=self.ctx.author,
                  response=NS(defer=AsyncMock()), followup=NS(send=AsyncMock()))

    def controls(self):
        # Invoke the real callbacks independently of the separately tested UI factory.
        view = object.__new__(MusicControlView)
        view.ctx, view.player = self.ctx, self.player
        return view

    async def test_playing_and_pause_use_original_animation_and_correct_title(self):
        await self.cog._sync_voice_status(self.player)
        self.assertEqual(self.channel.edit.await_args.kwargs['status'], VOICE_MUSIC_EMOJI + ' Spielt: Synthetic Song')
        self.assertTrue(VOICE_MUSIC_EMOJI.startswith('<a:'))
        self.player.paused = True
        await self.cog._sync_voice_status(self.player)
        self.assertIn('Pausiert: Synthetic Song', self.channel.edit.await_args.kwargs['status'])
        self.player.current = song('Next Song')
        self.player.paused = False
        await self.cog._sync_voice_status(self.player)
        self.assertIn('Spielt: Next Song', self.channel.edit.await_args.kwargs['status'])

    async def test_same_status_is_not_repeated_and_stop_is_none(self):
        await self.cog._sync_voice_status(self.player)
        await self.cog._sync_voice_status(self.player)
        self.channel.edit.assert_awaited_once()
        await self.cog._set_voice_status(self.player, None)
        self.channel.edit.assert_awaited_with(status=None)
        self.assertTrue(self.player._cloudtix_music_inactive)

    async def test_long_title_fits_discord_status_limit(self):
        self.player.current = song('X' * 700)
        await self.cog._sync_voice_status(self.player)
        self.assertEqual(len(self.channel.edit.await_args.kwargs['status']), 500)

    async def test_delayed_status_response_cannot_restore_old_song_after_stop(self):
        entered, release = asyncio.Event(), asyncio.Event()
        writes = []
        async def edit(*, status):
            if not writes:
                entered.set()
                await release.wait()
            writes.append(status)
        self.channel.edit.side_effect = edit
        first = asyncio.create_task(self.cog._set_voice_status(self.player, 'old song'))
        await entered.wait()
        paused = asyncio.create_task(self.cog._set_voice_status(self.player, 'paused old song'))
        await asyncio.sleep(0)
        stopped = asyncio.create_task(self.cog._set_voice_status(self.player, None))
        await asyncio.sleep(0)
        release.set()
        await asyncio.gather(first, paused, stopped)
        self.assertEqual(writes, ['old song', None])

    async def test_permission_error_does_not_break_controls_or_cache_a_failed_edit(self):
        self.channel.edit.side_effect = discord.Forbidden(MagicMock(status=403), 'synthetic denied')
        await self.cog._sync_voice_status(self.player)
        self.channel.edit.side_effect = None
        await self.cog._sync_voice_status(self.player)
        self.assertEqual(self.channel.edit.await_count, 2)

    async def test_pause_button_acknowledges_before_slow_work_and_rebuilds_panel(self):
        interaction = self.interaction()
        order = []
        interaction.response.defer.side_effect = lambda: order.append('ack')
        async def pause(value):
            order.append('pause'); self.player.paused = value
        self.player.pause.side_effect = pause
        await self.controls()._cb_pause(interaction)
        self.assertEqual(order, ['ack', 'pause'])
        self.assertTrue(self.player.paused)
        self.assertIn('Pausiert:', self.channel.edit.await_args.kwargs['status'])
        self.ctx.send.assert_awaited_once()
        await self.controls()._cb_pause(interaction)
        self.assertFalse(self.player.paused)
        self.assertIn('Spielt:', self.channel.edit.await_args.kwargs['status'])
        self.player._cloudtix_music_panel.edit.assert_awaited_once()

    async def test_pause_is_available_during_song_request_cooldown(self):
        self.assertEqual(self.cog.song_request_wait(self.guild.id), 0)
        await self.controls()._cb_pause(self.interaction())
        self.player.pause.assert_awaited_once_with(True)

    async def test_guild_request_gate_expires_after_ten_seconds_and_is_independent(self):
        with patch('cogs.commands.music.time.monotonic', return_value=100):
            self.assertEqual(self.cog.song_request_wait(11), 0)
            self.assertEqual(self.cog.song_request_wait(11), 10)
            self.assertEqual(self.cog.song_request_wait(12), 0)
        with patch('cogs.commands.music.time.monotonic', return_value=109.9):
            self.assertEqual(self.cog.song_request_wait(11), 1)
        with patch('cogs.commands.music.time.monotonic', return_value=110):
            self.assertEqual(self.cog.song_request_wait(11), 0)

    async def test_skip_button_cannot_bypass_command_slot_and_clears_before_stop(self):
        self.assertTrue(await self.cog._song_request(ctx=self.ctx))
        click = self.interaction()
        await self.controls()._cb_skip(click)
        self.player.stop.assert_not_awaited()
        click.response.defer.assert_awaited_once()
        self.assertFalse(click.followup.send.await_args.args)
        self.assertIn('10 Sekunden', str(click.followup.send.await_args.kwargs['view'].to_components()))
        self.cog._song_requests.clear()
        async def stop():
            self.channel.edit.assert_awaited_with(status=None)
        self.player.stop.side_effect = stop
        await self.controls()._cb_skip(self.interaction())
        self.player.stop.assert_awaited_once()

    async def test_panel_is_edited_while_bottom_and_moves_after_new_message(self):
        await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        old = self.player._cloudtix_music_panel
        await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        self.ctx.send.assert_awaited_once(); old.edit.assert_awaited_once()
        self.text.last_message_id = old.id + 10
        await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        self.assertEqual(self.ctx.send.await_count, 2)
        old.delete.assert_awaited_once()
        self.assertGreater(self.player._cloudtix_music_panel.id, self.text.last_message_id - 1)

    async def test_failed_repost_keeps_existing_panel(self):
        await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        old = self.player._cloudtix_music_panel
        self.text.last_message_id += 10
        self.ctx.send.side_effect = discord.Forbidden(MagicMock(status=403), 'synthetic denied')
        with self.assertRaises(discord.Forbidden):
            await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        self.assertIs(self.player._cloudtix_music_panel, old)
        old.delete.assert_not_awaited()

    async def test_message_burst_coalesces_into_one_panel_and_no_self_repost_loop(self):
        self.cog.PANEL_BUMP_SECONDS = .001
        await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        old = self.player._cloudtix_music_panel
        for number in range(1, 10):
            self.text.last_message_id = old.id + number
            await self.cog.on_message(NS(guild=self.guild, channel=self.text, id=old.id + number))
        self.assertEqual(len(self.cog._panel_tasks), 1)
        await self.player._cloudtix_panel_task
        self.assertEqual(self.ctx.send.await_count, 2)
        panel = self.player._cloudtix_music_panel
        await self.cog.on_message(NS(guild=self.guild, channel=self.text, id=panel.id))
        self.assertEqual(self.ctx.send.await_count, 2)
        old.delete.assert_awaited_once()

    async def test_stop_during_pending_repost_does_not_revive_panel(self):
        self.cog.PANEL_BUMP_SECONDS = .001
        await self.cog.display_player_embed(self.player, self.player.current, self.ctx)
        panel = self.player._cloudtix_music_panel
        await self.cog.on_message(NS(guild=self.guild, channel=self.text, id=panel.id + 1))
        await self.cog._set_voice_status(self.player, None)
        await self.player._cloudtix_panel_task
        self.ctx.send.assert_awaited_once()

    async def test_queue_end_clears_status_even_in_twenty_four_hour_mode(self):
        self.player.current = None
        await self.cog.on_track_end(NS(player=self.player, track=song(), reason='finished'))
        self.channel.edit.assert_awaited_with(status=None)
        self.player.disconnect.assert_not_awaited()

    async def test_late_player_progress_does_not_unpause_status(self):
        track = self.player.current
        state = {'track':track, 'token':None, 'started':asyncio.Event(), 'progress':asyncio.Event(),
                 'failed':asyncio.Event(), 'waiting':False, 'native':False}
        state['started'].set()
        self.player._cloudtix_play_attempt = state
        self.player.paused = True
        await self.cog.on_wavelink_player_update(NS(player=self.player, connected=True, position=500))
        self.assertIn('Pausiert:', self.channel.edit.await_args.kwargs['status'])

    async def test_external_voice_disconnect_clears_previous_channel(self):
        await self.cog._sync_voice_status(self.player)
        await self.cog.music_clear_voice_status(NS(id=44, guild=self.guild), NS(channel=self.channel), NS(channel=None))
        self.channel.edit.assert_awaited_with(status=None)
        self.assertTrue(self.player._cloudtix_music_inactive)

    async def test_skip_event_starts_next_song_and_updates_status_to_new_title(self):
        old, next_song = self.player.current, song('Next Song')
        self.cog.PLAY_SETTLE_SECONDS = .001
        self.cog.PLAY_START_TIMEOUT = .1
        self.player.queue.is_empty = False
        self.player.queue.get_wait = AsyncMock(return_value=next_song)
        async def play(track):
            self.player.current = track
            await self.cog.on_wavelink_track_start(NS(player=self.player, track=track))
            await self.cog.on_wavelink_player_update(NS(player=self.player, connected=True, position=500))
        self.player.play = AsyncMock(side_effect=play)
        async def stop():
            self.player.current = None
            await self.cog.on_wavelink_track_end(NS(player=self.player, track=old, reason='stopped'))
        self.player.stop.side_effect = stop
        await self.controls()._cb_skip(self.interaction())
        self.player.play.assert_awaited_once_with(next_song)
        self.assertEqual(self.channel.edit.await_args.kwargs['status'], VOICE_MUSIC_EMOJI + ' Spielt: Next Song')
        self.assertFalse(self.player._cloudtix_music_inactive)
        self.assertEqual(self.ctx.send.await_count, 1)

    async def test_source_cleanup_clears_status_without_advancing_queue(self):
        self.player.current = None
        await self.cog.on_track_end(NS(player=self.player, track=song(), reason='cleanup'))
        self.channel.edit.assert_awaited_with(status=None)
        self.player.queue.get_wait.assert_not_called()

    async def test_simultaneous_requests_admit_only_one_for_a_server(self):
        results = await asyncio.gather(*(self.cog._song_request(ctx=self.ctx) for _ in range(8)))
        self.assertEqual(results.count(True), 1)
        self.assertEqual(results.count(False), 7)

    async def test_seeking_to_end_cannot_bypass_track_change_cooldown(self):
        from api.routes import music as api
        from fastapi import HTTPException
        self.cog.song_request_wait(self.guild.id)
        self.player.position = self.player.current.length - 5000
        await self.controls()._cb_forward(self.interaction())
        self.player.seek.assert_not_awaited()
        await Music.seek.callback(self.cog, self.ctx, 100)
        self.player.seek.assert_not_awaited()
        bot = NS(get_cog=lambda name:self.cog)
        with patch.object(api, '_guild_or_404'), patch.object(api, '_player_for', return_value=self.player):
            with self.assertRaises(HTTPException) as caught:
                await api.control(self.guild.id, {'action':'seek', 'value':self.player.current.length}, bot)
        self.assertEqual(caught.exception.status_code, 429)
        self.player.seek.assert_not_awaited()

    async def test_dashboard_uses_same_skip_gate_and_refreshes_pause(self):
        from api.routes import music as api
        bot = NS(get_cog=lambda name:self.cog)
        with patch.object(api, '_guild_or_404'), patch.object(api, '_player_for', return_value=self.player), \
             patch.object(api, '_live_state', return_value={}), patch.object(api.feature_audit, 'log_action', AsyncMock()):
            await api.control(11, {'action':'pause'}, bot)
            self.assertTrue(self.player.paused)
            self.assertIn('Pausiert:', self.channel.edit.await_args.kwargs['status'])
            self.cog.song_request_wait(11)
            from fastapi import HTTPException
            with self.assertRaises(HTTPException) as caught:
                await api.control(11, {'action':'skip'}, bot)
            self.assertEqual(caught.exception.status_code, 429)
            self.assertEqual(caught.exception.headers['Retry-After'], '10')


if __name__ == '__main__':
    unittest.main()
