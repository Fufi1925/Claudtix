"""Offline transport fixture and fault injection; no Discord/Lavalink host login."""
import asyncio
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from aiohttp import web
import aiohttp
import wavelink

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import lavalink_config as cfg
from utils.lavalink_runtime import LavalinkRuntime, ManagedNode, ManagedVoicePlayer, NodeFailure


def song(name='Synthetic', token='one'):
    return wavelink.Playable({'encoded': name, 'info': {'identifier': name,
        'isSeekable': True, 'author': 'Synthetic Artist', 'length': 180000,
        'isStream': False, 'position': 0, 'title': name, 'sourceName': 'soundcloud',
        'uri': 'https://example.test/' + name}, 'pluginInfo': {},
        'userData': {'cloudtix_play_token': token}})


class RuntimeProtocol(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.dict(os.environ, {'PYTHON_DOTENV_DISABLED':'1'}, clear=True))
        self.enterContext(patch.object(wavelink.Pool, '_Pool__nodes', {}))
        self.requests = 0
        self.sockets = []
        self.major = 4
        self.allow_auth = True
        self.events = []
        self.bot = NS(user=NS(id=123456789012345678), dispatch=lambda *args: self.events.append(args),
                      wait_until_ready=AsyncMock(), is_closed=lambda: False)
        app = web.Application()
        app.router.add_get('/v4/info', self.info)
        app.router.add_get('/v4/websocket', self.websocket)
        async def session_update(request):
            return web.json_response({'resuming':True, 'timeout':60})
        app.router.add_patch('/v4/sessions/{session}', session_update)
        self.runner = web.AppRunner(app)
        await self.runner.setup()
        site = web.TCPSite(self.runner, '127.0.0.1', 0)
        await site.start()
        self.port = site._server.sockets[0].getsockname()[1]
        os.environ.update(LAVALINK_HOST='127.0.0.1', LAVALINK_PORT=str(self.port),
                          LAVALINK_SECURE='false', LAVALINK_PASSWORD='synthetic-password')
        self.runtime = LavalinkRuntime(self.bot)

    async def asyncTearDown(self):
        await self.runtime.close()
        for socket in self.sockets: await socket.close()
        await self.runner.cleanup()

    async def info(self, request):
        self.requests += 1
        if not self.allow_auth or request.headers.get('Authorization') != 'synthetic-password':
            return web.Response(status=401)
        return web.json_response({'version':{'major': self.major, 'minor':2, 'patch':2},
                                  'sourceManagers':['soundcloud'], 'plugins':[]})

    async def websocket(self, request):
        socket = web.WebSocketResponse()
        await socket.prepare(request)
        self.sockets.append(socket)
        await socket.send_json({'op':'ready','sessionId':'synthetic-session',
                                'resumed':bool(request.headers.get('Session-Id'))})
        async for _ in socket: pass
        return socket

    async def test_real_local_v4_handshake_waits_for_ready_and_keeps_one_node(self):
        await asyncio.gather(self.runtime.tick(), self.runtime.tick())
        self.assertEqual(len(self.runtime.nodes), 1)
        self.assertEqual(len(self.sockets), 1)
        node = self.runtime.nodes[0]
        self.assertTrue(cfg.connected(node.status))
        self.assertTrue(any(event[0] == 'wavelink_node_ready' for event in self.events))
        for _ in range(3): await self.runtime.tick()
        self.assertEqual(len(self.sockets), 1)
        self.assertIs(wavelink.Pool.get_node(), node)

    async def test_wrong_password_is_terminal_without_retry_or_secret_log(self):
        self.allow_auth = False
        with self.assertLogs('cloudtix.music', level='WARNING') as logs:
            await self.runtime.tick()
        self.assertTrue(self.runtime.nodes[0].permanent)
        for _ in range(4): await self.runtime.tick()
        self.assertEqual(self.requests, 1)
        self.assertEqual(self.sockets, [])
        self.assertIn('wrong_password', '\n'.join(logs.output))
        self.assertNotIn('synthetic-password', '\n'.join(logs.output))
        self.assertNotIn('127.0.0.1', '\n'.join(logs.output))

    async def test_v3_is_refused_before_websocket(self):
        self.major = 3
        await self.runtime.tick()
        self.assertEqual(self.runtime.nodes[0].last_code, 'unsupported_protocol')
        self.assertTrue(self.runtime.nodes[0].permanent)
        self.assertEqual(self.sockets, [])

    async def test_failed_transport_has_backoff_and_no_parallel_retry(self):
        await self.runtime.configure()
        node = self.runtime.nodes[0]
        node.open_once = AsyncMock(side_effect=OSError('synthetic'))
        with patch('utils.lavalink_runtime.random.uniform', return_value=0):
            await self.runtime.tick()
            self.assertEqual(node.attempts, 1)
            self.assertGreater(node.next_attempt, 0)
            await asyncio.gather(*(self.runtime.tick() for _ in range(10)))
        node.open_once.assert_awaited_once()

    async def test_timeout_cancels_transport_and_aborts_the_websocket(self):
        await self.runtime.configure()
        node = self.runtime.nodes[0]
        node.abort_handshake = AsyncMock()
        async def hangs(*args, **kwargs): await asyncio.Event().wait()
        node._connect = hangs
        with patch('utils.lavalink_runtime.HANDSHAKE_TIMEOUT', .02):
            await self.runtime.tick()
        self.assertEqual(node.last_code, 'TimeoutError')
        node.abort_handshake.assert_awaited_once()
        self.assertFalse(node.connect_lock.locked())

    async def test_single_native_reconnect_resumes_existing_session(self):
        await self.runtime.tick()
        await self.sockets[0].close()
        await asyncio.sleep(.02)
        await self.runtime.tick()
        for _ in range(40):
            if len(self.sockets) >= 2 and cfg.connected(self.runtime.nodes[0].status): break
            await asyncio.sleep(.01)
        self.assertEqual(len(self.sockets), 2)
        self.assertTrue(any(event[0] == 'wavelink_node_ready' and event[1].resumed for event in self.events))
        await self.runtime.tick()
        self.assertEqual(len(self.sockets), 2)

    async def test_failed_native_reconnect_is_finite_then_supervisor_recovers(self):
        await self.runtime.tick()
        node = self.runtime.nodes[0]
        session = self.runtime.sessions[0]
        real_connect = session.ws_connect
        with patch.object(session, 'ws_connect', AsyncMock(side_effect=aiohttp.ClientConnectionError('synthetic'))) as connect:
            await self.sockets[0].close()
            await asyncio.sleep(.02)
            await self.runtime.tick()
            await asyncio.sleep(.02)
            self.assertEqual(connect.await_count, 1)
            self.assertEqual(node.status, wavelink.NodeStatus.DISCONNECTED)
        node.next_attempt = 0
        await self.runtime.tick()
        self.assertTrue(cfg.connected(node.status))
        self.assertEqual(len(self.sockets), 2)

    async def test_reservations_enforce_capacity_across_concurrent_guilds(self):
        await self.runtime.tick()
        os.environ['MUSIC_MAX_STREAMS_PER_NODE'] = '1'
        entered = asyncio.Event()
        release = asyncio.Event()
        async def hold():
            async with self.runtime.reservation():
                entered.set()
                await release.wait()
        task = asyncio.create_task(hold())
        await entered.wait()
        with self.assertRaises(NodeFailure):
            async with self.runtime.reservation(): pass
        release.set()
        await task
        async with self.runtime.reservation(): pass


class VoiceHandshake(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.guild = NS(id=10, me=NS(voice=None))
        self.channel = NS(id=100, guild=self.guild)
        self.target = NS(id=200, guild=self.guild)
        self.bot = NS(get_channel={100: self.channel, 200: self.target}.get)
        self.node = wavelink.Node(identifier='voice-fixture', uri='https://example.test', password='synthetic')
        self.addAsyncCleanup(self.node._session.close)
        self.node._update_player = AsyncMock()
        self.player = ManagedVoicePlayer(self.bot, self.channel, nodes=[self.node])
        self.player._guild = self.guild
        self.voice_state = {'channel_id': '100', 'session_id': 'discord-session'}
        self.voice_server = {'token': 'synthetic-token', 'endpoint': 'voice.example.test'}

    async def test_server_update_before_state_completes_the_actual_join(self):
        async def change_voice_state(**_kwargs):
            await self.player.on_voice_server_update(self.voice_server)
            self.node._update_player.assert_not_awaited()
            self.assertFalse(self.player.connected)
            await self.player.on_voice_state_update(self.voice_state)

        self.guild.change_voice_state = AsyncMock(side_effect=change_voice_state)
        await self.player.connect(reconnect=False, timeout=.1)
        self.node._update_player.assert_awaited_once_with(10, data={'voice': {
            'sessionId': 'discord-session', 'token': 'synthetic-token',
            'endpoint': 'voice.example.test', 'channelId': '100'}})
        self.assertTrue(self.player.connected)

    async def test_state_first_and_duplicate_notifications_send_once(self):
        await self.player.on_voice_state_update(self.voice_state)
        self.assertFalse(self.player.connected)
        self.node._update_player.assert_not_awaited()
        await self.player.on_voice_server_update(self.voice_server)
        await self.player.on_voice_server_update(self.voice_server)
        await self.player.on_voice_state_update(self.voice_state)
        self.node._update_player.assert_awaited_once()
        self.assertTrue(self.player.connected)

    async def test_channel_move_does_not_send_new_credentials_with_old_channel_id(self):
        await self.player.on_voice_state_update(self.voice_state)
        await self.player.on_voice_server_update(self.voice_server)
        self.node._update_player.reset_mock()

        async def change_voice_state(**_kwargs):
            await self.player.on_voice_server_update({**self.voice_server, 'token': 'new-token'})
            await self.player.on_voice_state_update(self.voice_state)
            self.node._update_player.assert_not_awaited()
            await self.player.on_voice_state_update({'channel_id': '200', 'session_id': 'new-session'})

        self.guild.change_voice_state = AsyncMock(side_effect=change_voice_state)
        await self.player.move_to(self.target, timeout=.1)
        self.node._update_player.assert_awaited_once_with(10, data={'voice': {
            'sessionId': 'new-session', 'token': 'new-token',
            'endpoint': 'voice.example.test', 'channelId': '200'}})
        self.assertTrue(self.player.connected)


class MusicRecovery(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.dict(os.environ, {'PYTHON_DOTENV_DISABLED':'1'}, clear=True))
        from cogs.commands.music import Music
        self.bot = NS(voice_clients=[], user=NS(id=1), wait_until_ready=AsyncMock())
        self.cog = Music(self.bot)
        self.cog._recovery_notice = AsyncMock()
        self.node = wavelink.Node(identifier='primary',uri='https://example.test',password='synthetic', client=self.bot)
        self.target = wavelink.Node(identifier='backup',uri='https://backup.example.test',password='synthetic', client=self.bot)
        self.target._status = wavelink.NodeStatus.CONNECTED
        self.cog._runtime.nodes.extend([self.node,self.target])
        self.guild = NS(id=10,voice_client=None,me=NS())
        self.channel = NS(id=100,guild=self.guild)
        self.player = wavelink.Player(self.bot,self.channel,nodes=[self.node])
        self.player.disconnect = AsyncMock()
        self.player._guild = self.guild
        self.player._connected = True
        self.player._current = song()
        self.guild.voice_client = self.player
        self.player.queue.put([song('next'),song('later')])
        self.bot.voice_clients.append(self.player)

    async def asyncTearDown(self):
        for task in self.cog._recovery_tasks.values(): task.cancel()
        await asyncio.gather(*self.cog._recovery_tasks.values(), return_exceptions=True)
        for node in self.cog._runtime.nodes:
            if node._session is not None: await node._session.close()

    async def test_duplicate_disconnect_events_schedule_one_recovery(self):
        async def pending(node): await asyncio.Event().wait()
        self.cog._delayed_failover = pending
        await self.cog.on_wavelink_node_disconnected(NS(node=self.node))
        await self.cog.on_wavelink_node_disconnected(NS(node=self.node))
        self.assertEqual(len(self.cog._recovery_tasks),1)

    async def test_failover_preserves_same_player_and_order_and_is_guild_scoped(self):
        other = wavelink.Player(self.bot,self.channel,nodes=[self.target])
        other._guild = NS(id=20)
        other.queue.put(song('other'))
        self.bot.voice_clients.append(other)
        async def switch(node): self.player._node = node
        self.player.switch_node = AsyncMock(side_effect=switch)
        await self.cog._recover_players(self.node,same_node=False)
        self.player.switch_node.assert_awaited_once_with(self.target)
        self.assertEqual([track.title for track in self.player.queue],['next','later'])
        self.assertEqual([track.title for track in other.queue],['other'])
        self.assertEqual(self.cog._recovery_snapshots,{})

    async def test_resume_does_not_switch_or_destroy_queues(self):
        self.player.switch_node = AsyncMock()
        self.player.disconnect = AsyncMock()
        await self.cog._recover_players(self.node,same_node=False,resumed=True)
        self.player.switch_node.assert_not_awaited()
        self.player.disconnect.assert_not_awaited()
        self.assertEqual(len(self.player.queue),2)

    async def test_failed_switch_retains_snapshot_instead_of_draining_queue(self):
        self.player.switch_node = AsyncMock(side_effect=RuntimeError('synthetic'))
        await self.cog._recover_players(self.node,same_node=False)
        self.assertEqual([track.title for track in self.cog._recovery_snapshots[10]['queue']],['next','later'])
        self.assertEqual(len(self.player.queue),2)

    async def test_no_configured_backup_never_invents_public_failover(self):
        self.cog._runtime.nodes[:] = [self.node]
        self.player.switch_node = AsyncMock()
        await self.cog._recover_players(self.node,same_node=False)
        self.player.switch_node.assert_not_awaited()
        self.assertEqual(len(self.player.queue),2)

    async def test_queue_limit_batches_only_available_space(self):
        os.environ['MUSIC_MAX_QUEUE_TRACKS'] = '3'
        self.assertEqual(await self.cog._queue_add(self.player,[song('third'),song('fourth')]),1)
        self.assertEqual([track.title for track in self.player.queue],['next','later','third'])

    async def test_two_voice_requests_produce_only_one_player(self):
        self.node._status = wavelink.NodeStatus.CONNECTED
        self.guild.voice_client = None
        self.bot.voice_clients.clear()
        self.channel.permissions_for = lambda member:NS(view_channel=True,connect=True,speak=True)
        async def connect(**kwargs):
            await asyncio.sleep(.01)
            self.guild.voice_client = self.player
            self.bot.voice_clients.append(self.player)
            return self.player
        self.channel.connect = AsyncMock(side_effect=connect)
        with patch.object(self.cog,'music_ready',return_value=True):
            results = await asyncio.gather(self.cog._connect_to(self.channel),self.cog._connect_to(self.channel))
        self.channel.connect.assert_awaited_once()
        self.assertIs(results[0][0], results[1][0])

    async def test_duplicate_end_does_not_advance_twice(self):
        self.cog._play_track = AsyncMock(return_value=True)
        payload = NS(player=self.player,track=self.player.current,reason='finished')
        await asyncio.gather(self.cog.on_track_end(payload),self.cog.on_track_end(payload))
        self.cog._play_track.assert_awaited_once()
        self.assertEqual(len(self.player.queue),1)

    async def test_missing_voice_permission_does_not_attempt_connect(self):
        self.guild.voice_client = None
        self.bot.voice_clients.clear()
        self.channel.permissions_for = lambda member:NS(view_channel=True,connect=False,speak=True)
        self.channel.connect = AsyncMock()
        with patch.object(self.cog,'music_ready',return_value=True):
            player, reason = await self.cog._connect_to(self.channel)
        self.assertIsNone(player)
        self.assertIn('Verbinden',reason)
        self.channel.connect.assert_not_awaited()


    async def test_stale_ready_wait_is_timed_out_instead_of_waiting_forever(self):
        from utils.lavalink_runtime import ManagedNode
        session = aiohttp.ClientSession()
        node = ManagedNode(identifier='stale', uri='https://example.test', password='synthetic', session=session, client=self.bot)
        node._status = wavelink.NodeStatus.CONNECTING
        node.connecting_since = 1
        node.abort_handshake = AsyncMock(side_effect=lambda: setattr(node, '_status', wavelink.NodeStatus.DISCONNECTED))
        self.cog._runtime.nodes[:] = [node]
        self.cog._runtime.configured = True
        with patch('utils.lavalink_runtime.time.monotonic', return_value=100):
            await self.cog._runtime.tick()
        self.assertEqual(node.last_code, 'ready_timeout')
        node.abort_handshake.assert_awaited_once()
        await session.close()

    async def test_new_session_rebuild_keeps_pause_volume_queue_and_context(self):
        self.node._status = wavelink.NodeStatus.CONNECTED
        self.cog._runtime.nodes[:] = [self.node]
        self.player._paused = True
        self.player._volume = 42
        self.player.ctx = NS(send=AsyncMock())
        self.player.autoplay = wavelink.AutoPlayMode.enabled
        rebuilt = wavelink.Player(self.bot,self.channel,nodes=[self.node])
        rebuilt._guild = self.guild
        rebuilt.play = AsyncMock()
        rebuilt.set_volume = AsyncMock()
        rebuilt.set_filters = AsyncMock()
        self.cog._connect_to = AsyncMock(return_value=(rebuilt,None))
        self.cog.display_player_embed = AsyncMock()
        await self.cog._recover_players(self.node,same_node=True)
        self.assertEqual([track.title for track in rebuilt.queue],['next','later'])
        self.assertIs(rebuilt.ctx,self.player.ctx)
        self.assertEqual(rebuilt.autoplay,wavelink.AutoPlayMode.enabled)
        rebuilt.set_volume.assert_awaited_once_with(42)
        self.assertTrue(rebuilt.play.await_args.kwargs['paused'])
        self.cog.display_player_embed.assert_awaited_once()

    async def test_clear_generation_cancels_pending_loader_before_it_can_refill(self):
        self.player._cloudtix_queue_generation = 2
        self.cog._resolve_one = AsyncMock()
        await self.cog._fill_queue(self.player,[{'title':'synthetic'}],generation=1)
        self.cog._resolve_one.assert_not_awaited()
        self.assertEqual(len(self.player.queue),2)

    async def test_manual_skip_exits_a_single_track_loop(self):
        self.player.queue.clear()
        self.player.queue.mode = wavelink.QueueMode.loop
        self.player._cloudtix_manual_skip = True
        self.player.disconnect = AsyncMock()
        self.cog._settings_for = AsyncMock(return_value={})
        self.cog._play_track = AsyncMock()
        await self.cog.on_track_end(NS(player=self.player,track=self.player.current,reason='stopped'))
        self.cog._play_track.assert_not_awaited()
        self.player.disconnect.assert_awaited_once()

    async def test_spotify_text_metadata_is_tried_before_audio_search(self):
        from utils import spotify_catalogue,spotify_public,music_search
        metadata=spotify_public.Collection('search','Synthetic','',[{'title':'Synthetic','author':'Artist'}])
        result=song()
        with patch.object(spotify_catalogue,'search',AsyncMock(return_value=metadata)) as lookup, patch.object(spotify_public,'audio',AsyncMock(return_value=result)) as resolve, patch.object(music_search,'search',AsyncMock(side_effect=AssertionError('already matched'))):
            found=await self.cog.search_tracks('Synthetic',self.player)
        self.assertEqual(found,[result])
        lookup.assert_awaited_once_with('Synthetic')
        resolve.assert_awaited_once()

    async def test_node_rate_limit_is_not_treated_as_a_missing_track(self):
        from utils import music_search
        with patch.object(music_search,'search',AsyncMock(side_effect=ValueError('HTTP 429 synthetic'))):
            track,reason=await self.cog._resolve_one({'uri':'https://example.test/song'})
        self.assertIsNone(track)
        self.assertIn('429',reason)

    async def test_failed_playlist_search_retains_existing_queue(self):
        self.cog._connect_to = AsyncMock(return_value=(self.player,None))
        self.cog._resolve_one = AsyncMock(return_value=(None,'not found'))
        ok,reason = await self.cog.start_playlist(self.guild,self.channel,[{'title':'Missing','uri':'https://example.test/missing'}])
        self.assertFalse(ok)
        self.assertEqual([track.title for track in self.player.queue],['next','later'])

    async def test_failed_new_playlist_playback_retains_existing_queue(self):
        self.cog._connect_to = AsyncMock(return_value=(self.player,None))
        self.cog._resolve_one = AsyncMock(return_value=(song('new'),None))
        self.cog._play_track = AsyncMock(return_value=False)
        ok,reason = await self.cog.start_playlist(self.guild,self.channel,[{'title':'New'}])
        self.assertFalse(ok)
        self.assertEqual([track.title for track in self.player.queue],['next','later'])
        self.assertNotIn(self.guild.id,self.cog._started_empty)

    async def test_saved_playlist_loader_starts_next_song_if_current_finishes_while_resolving(self):
        self.player._current = None
        self.player.queue.clear()
        self.player._cloudtix_queue_loading = 1
        self.cog._resolve_one = AsyncMock(return_value=(song('late'),None))
        self.cog._play_track = AsyncMock(return_value=True)
        await self.cog._fill_queue(self.player,[{'title':'late'}])
        self.cog._play_track.assert_awaited_once()
        self.assertEqual(self.player._cloudtix_queue_loading,0)

    async def test_saved_playlist_end_waits_for_active_loader(self):
        self.player.queue.clear()
        self.player._cloudtix_queue_loading = 1
        self.cog._settings_for = AsyncMock(return_value={})
        await self.cog.on_track_end(NS(player=self.player,track=self.player.current,reason='finished'))
        self.player.disconnect.assert_not_awaited()


class ConfigurationMatrix(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ,{},clear=True))

    def test_explicit_http_tls_and_egg_password_are_supported(self):
        os.environ.update(LAVALINK_HOST='owned.example.test',LAVALINK_PORT='2333',LAVALINK_SECURE='false',LAVALINK_PASSWORD='synthetic-egg-password')
        self.assertEqual(cfg.nodes(),[('http://owned.example.test:2333','synthetic-egg-password')])
        os.environ.update(LAVALINK_HOST='https://owned.example.test',LAVALINK_PORT='443',LAVALINK_SECURE='true')
        self.assertEqual(cfg.nodes()[0][0],'https://owned.example.test:443')

    def test_tls_flag_cannot_silently_downgrade_or_upgrade_a_port(self):
        for host,flag in [('http://owned.example.test','true'),('https://owned.example.test','false')]:
            os.environ.update(LAVALINK_HOST=host,LAVALINK_SECURE=flag,LAVALINK_PASSWORD='synthetic')
            with self.assertRaises(cfg.ConfigurationError) as error: cfg.configurations()
            self.assertEqual(error.exception.code,'tls_mismatch')

    def test_fallbacks_preserve_each_password_and_reject_duplicate_ids(self):
        os.environ.update(LAVALINK_HOST='primary.example.test',LAVALINK_PASSWORD='synthetic-primary')
        data=[{'id':'backup','host':'backup.example.test','port':2443,'secure':True,'password':'synthetic-backup'}]
        os.environ['LAVALINK_FALLBACK_NODES']=json.dumps(data)
        specs=cfg.configurations()
        self.assertEqual([node.password for node in specs],['synthetic-primary','synthetic-backup'])
        self.assertNotIn('synthetic-primary',repr(specs))
        data[0]['id']='infynix-primary'
        os.environ['LAVALINK_FALLBACK_NODES']=json.dumps(data)
        with self.assertRaises(cfg.ConfigurationError) as error:cfg.configurations()
        self.assertEqual(error.exception.code,'duplicate_nodes')

    def test_invalid_fallbacks_and_urls_never_disclose_input(self):
        for raw in ('{','["synthetic-secret"]',json.dumps([{'host':'https://user:synthetic-secret@example.test','password':'synthetic'}])):
            os.environ['LAVALINK_FALLBACK_NODES']=raw
            with self.assertRaises(cfg.ConfigurationError) as error:cfg.configurations()
            self.assertNotIn('synthetic-secret',str(error.exception))

    def test_no_implicit_public_nodes_even_with_old_legacy_profile(self):
        os.environ['CLOUDTIX_LAVALINK_PROFILE']='legacy'
        self.assertEqual(cfg.configurations(),[])

    def test_signed_source_urls_are_redacted_and_rate_limited(self):
        import logging
        from utils.lavalink_runtime import TrackErrorFilter
        record=logging.LogRecord('TrackException',logging.ERROR,'synthetic',1,'raw %s %s %s',
            (NS(identifier='primary'),NS(guild=NS(id=1)),'https://source.test?token=synthetic-secret'),None)
        filter=TrackErrorFilter()
        self.assertTrue(filter.filter(record))
        self.assertNotIn('synthetic-secret',record.getMessage())
        self.assertIn('guild=1',record.getMessage())
        second=logging.LogRecord('TrackException',logging.ERROR,'synthetic',1,'raw %s %s %s',
            (NS(identifier='primary'),NS(guild=NS(id=1)),'synthetic-secret'),None)
        self.assertFalse(filter.filter(second))


class MusicSearchBudget(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.dict(os.environ,{'MUSIC_SEARCH_CONCURRENCY':'2'},clear=True))
        self.node=NS(identifier='synthetic-search')

    async def test_parallel_searches_are_bounded_and_results_have_a_ttl(self):
        from utils import music_search
        active=0
        peak=0
        async def lookup(query,**kwargs):
            nonlocal active,peak
            active+=1
            peak=max(peak,active)
            await asyncio.sleep(.005)
            active-=1
            return [song(query)]
        with patch.object(wavelink.Playable,'search',AsyncMock(side_effect=lookup)) as search:
            await asyncio.gather(*(music_search.search(str(index),node=self.node) for index in range(8)))
            self.assertEqual(peak,2)
            await music_search.search('0',node=self.node)
            self.assertEqual(search.await_count,8)
            _semaphore,cache=music_search._states[asyncio.get_running_loop()]
            key=next(key for key in cache if key[1]=='0')
            cache[key]=(0,cache[key][1])
            await music_search.search('0',node=self.node)
            self.assertEqual(search.await_count,9)
            music_search.invalidate(self.node.identifier)
            await music_search.search('0',node=self.node)
            self.assertEqual(search.await_count,10)

    async def test_time_budget_cancels_inflight_and_waiting_requests(self):
        from utils import music_search
        active=0
        async def blocked(*args,**kwargs):
            nonlocal active
            active+=1
            try: await asyncio.Event().wait()
            finally: active-=1
        with patch.object(wavelink.Playable,'search',AsyncMock(side_effect=blocked)) as search, patch.object(music_search,'SEARCH_TIMEOUT',.025):
            results=await asyncio.gather(*(music_search.search(str(index),node=self.node) for index in range(6)),return_exceptions=True)
        self.assertTrue(all(isinstance(result,TimeoutError) for result in results))
        self.assertEqual(active,0)
        self.assertGreaterEqual(search.await_count,2)
