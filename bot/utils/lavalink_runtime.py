"""One bounded supervisor per bot; Wavelink retains Discord voice negotiation.

Wavelink 3.5.2's websocket may schedule one reconnect itself. retries=0 and
HTTP timeouts bound that attempt. The adapters below isolate its private
reconnect and voice handshake APIs. Keep their contracts covered when
upgrading Wavelink.
"""
import asyncio
from contextlib import asynccontextmanager
import logging
import json
import random
import time
import weakref

import aiohttp
import wavelink

from utils import lavalink_config as config

log = logging.getLogger('cloudtix.music')
HANDSHAKE_TIMEOUT = 15
_RUNTIMES = weakref.WeakSet()


class TrackErrorFilter(logging.Filter):
    """Lavalink causes can contain signed source URLs; keep identifiers only."""
    def __init__(self):
        super().__init__()
        self.last = {}

    def filter(self, record):
        args = record.args if isinstance(record.args, tuple) else ()
        node = args[0] if args else None
        player = args[1] if len(args) > 1 else None
        key = (getattr(node, 'identifier', 'unknown'), getattr(getattr(player, 'guild', None), 'id', 'unknown'))
        now = time.monotonic()
        if now - self.last.get(key, -30) < 30: return False
        self.last[key] = now
        while len(self.last) > 512: self.last.pop(next(iter(self.last)))
        record.msg = 'event=track_exception node=%s guild=%s error=LavalinkTrackException'
        record.args = (getattr(node, 'identifier', 'unknown'), getattr(getattr(player, 'guild', None), 'id', 'unknown'))
        record.exc_info = None
        record.exc_text = None
        record.stack_info = None
        return True


_TRACK_FILTER = TrackErrorFilter()


class NodeFailure(Exception):
    def __init__(self, code, permanent=False):
        self.code, self.permanent = code, permanent
        super().__init__(code)


class ManagedVoicePlayer(wavelink.Player):
    """Send the complete Discord voice handshake regardless of event order."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._voice_update_lock = asyncio.Lock()
        self._sent_voice = None
        self._expected_voice_channel = None

    @property
    def connected(self):
        return super().connected and self._connection_event.is_set()

    async def move_to(self, channel, **kwargs):
        if channel is not None and channel != self.channel:
            self._expected_voice_channel = str(channel.id)
            self._voice_state['voice'].clear()
        try:
            await super().move_to(channel, **kwargs)
        finally:
            self._expected_voice_channel = None

    async def on_voice_state_update(self, data, /):
        # Voice events arrive outside any command. They are music work all the
        # same, also on a server whose regular bot is a custom bot.
        from utils import bot_duties
        with bot_duties.scope(bot_duties.MUSIC):
            await self._voice_state_changed(data)

    async def _voice_state_changed(self, data):
        if not data['channel_id']:
            self._voice_state['voice'].clear()
            self._voice_state.pop('channel_id', None)
        await super().on_voice_state_update(data)
        if data['channel_id'] and not self._connection_event.is_set():
            await self._dispatch_voice_update()

    async def on_voice_server_update(self, data, /):
        self._voice_state['voice'].update(token=data['token'], endpoint=data['endpoint'])
        await self._dispatch_voice_update()

    async def _dispatch_voice_update(self):
        async with self._voice_update_lock:
            voice = self._voice_state['voice']
            channel = self._voice_state.get('channel_id')
            if self._expected_voice_channel and channel != self._expected_voice_channel:
                return
            update = (self.node, channel, voice.get('session_id'), voice.get('token'), voice.get('endpoint'))
            if not all(update[1:]) or self.guild is None:
                return
            if self._connection_event.is_set() and self._sent_voice == update:
                return
            await super()._dispatch_voice_update()
            self._sent_voice = update if self._connection_event.is_set() else None


class ManagedNode(wavelink.Node):
    def __init__(self, **kwargs):
        super().__init__(retries=0, resume_timeout=60, inactive_player_timeout=None,
                         inactive_channel_tokens=None, **kwargs)
        self.connect_lock = asyncio.Lock()
        self.last_code = None
        self.permanent = False
        self.attempts = 0
        self.next_attempt = 0.0
        self.connecting_since = 0.0
        self.capabilities = {}

    @property
    def transport_alive(self):
        websocket = self._websocket
        task = getattr(websocket, 'keep_alive_task', None)
        socket = getattr(websocket, 'socket', None)
        return bool(task and not task.done() and socket and not socket.closed)

    async def retire_transport(self):
        # 3.5.2 handles CLOSED/CLOSING, but its receive loop can terminate on
        # CLOSE/ERROR without changing NodeStatus. Preserve the resumable session
        # and player map while replacing that dead socket, never trust status alone.
        websocket = self._websocket
        if websocket is not None:
            task = websocket.keep_alive_task
            if task:
                if not task.done(): task.cancel()
                await asyncio.gather(task, return_exceptions=True)
            if websocket.socket is not None: await websocket.socket.close()
        self._status = wavelink.NodeStatus.DISCONNECTED
        if self.client is not None:
            self.client.dispatch('wavelink_node_disconnected', wavelink.NodeDisconnectedEventPayload(node=self))

    async def abort_handshake(self):
        # Do not Node.close(): it disconnects every player and discards queues.
        websocket = self._websocket
        if websocket is not None:
            try:
                async with asyncio.timeout(3): await websocket.cleanup()
            except TimeoutError:
                self._status = wavelink.NodeStatus.DISCONNECTED
                self._session_id = None
                self._players.clear()
                self._websocket = None
                if self.client is not None:
                    self.client.dispatch('wavelink_node_disconnected', wavelink.NodeDisconnectedEventPayload(node=self))

    async def open_once(self, client):
        """At most one supervised handshake for this node; no pool-wide retry."""
        async with self.connect_lock:
            if config.connected(self.status) and self.transport_alive: return
            self.connecting_since = time.monotonic()
            try:
                async with asyncio.timeout(HANDSHAKE_TIMEOUT):
                    if config.connected(self.status): await self.retire_transport()
                    registered = wavelink.Pool.nodes.get(self.identifier)
                    if registered is not None and registered is not self:
                        raise NodeFailure('duplicate_node_id', True)
                    # Version probe is authenticated and does not follow redirects.
                    async with self._session.get(self.uri + '/v4/info', headers=self.headers,
                                                 allow_redirects=False) as response:
                        if response.status == 401: raise NodeFailure('wrong_password', True)
                        if response.status in (404, 405): raise NodeFailure('v4_api_missing', True)
                        if response.status != 200: raise NodeFailure('node_http_' + str(response.status))
                        if response.content_length and response.content_length > 131072:
                            raise NodeFailure('invalid_info', True)
                        raw = await response.content.read(131073)
                        if len(raw) > 131072: raise NodeFailure('invalid_info', True)
                        info = json.loads(raw)
                    version = info.get('version') if isinstance(info, dict) else None
                    if not isinstance(version, dict) or str(version.get('major', '')) != '4':
                        raise NodeFailure('unsupported_protocol', True)
                    self.capabilities = {key: info.get(key, []) for key in ('sourceManagers', 'plugins')}
                    if self.identifier not in wavelink.Pool.nodes:
                        await wavelink.Pool.connect(nodes=[self], client=client, cache_capacity=None)
                    else:
                        await self._connect(client=client)
                    # Pool.connect's return is not an audio-ready/handshake acknowledgement.
                    while not config.connected(self.status):
                        if self.status == wavelink.NodeStatus.DISCONNECTED:
                            raise NodeFailure('handshake_failed')
                        await asyncio.sleep(.1)
            except BaseException:
                await self.abort_handshake()
                raise
            finally:
                self.connecting_since = 0.0


class LavalinkRuntime:
    def __init__(self, bot):
        self.bot = bot
        _RUNTIMES.add(self)
        logging.getLogger('TrackException').addFilter(_TRACK_FILTER)
        self.reservations = {}
        self.slot_lock = asyncio.Lock()
        self.nodes = []
        self.sessions = []
        self.lock = asyncio.Lock()
        self.outages = set()
        self.closed = False
        self.configured = False
        self.task = None
        self._config_logged = False

    def start(self):
        if self.closed:
            return self.task
        if self.task is None or self.task.done():
            self.task = asyncio.create_task(self.run(), name='music-node-supervisor')
        return self.task

    async def configure(self):
        if self.configured:
            return
        try:
            specs = config.configurations()
        except config.ConfigurationError as error:
            if not self._config_logged:
                log.error('event=node_config node=none guild=none error=%s', error.code)
                self._config_logged = True
            return
        self.configured = True
        if not specs:
            log.warning('event=node_config node=none guild=none error=not_configured')
        for spec in specs:
            session = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10, connect=5))
            self.sessions.append(session)
            # Wavelink's pool is process-global. Additional music clients must
            # never overwrite the main bot's node or each other's voice sessions.
            namespace = getattr(self.bot, "music_node_namespace", "")
            identifier = f"{namespace}-{spec.identifier}" if namespace else spec.identifier
            self.nodes.append(ManagedNode(identifier=identifier, uri=spec.uri, password=spec.password, session=session, client=self.bot))

    async def tick(self):
        if self.closed or self.lock.locked():
            return
        async with self.lock:
            await self.configure()
            for node in self.nodes:
                if config.connected(node.status) and node.transport_alive:
                    node.attempts = 0
                    node.next_attempt = 0
                    continue
                # Wavelink's one autonomous reconnect has its own ten-second
                # transport timeout. Let it finish before opening another socket.
                if node.status == wavelink.NodeStatus.CONNECTING:
                    if not node.connecting_since:
                        node.connecting_since = time.monotonic()
                    if time.monotonic() - node.connecting_since < HANDSHAKE_TIMEOUT:
                        continue
                if node.permanent or time.monotonic() < node.next_attempt:
                    continue
                try:
                    if node.status == wavelink.NodeStatus.CONNECTING:
                        await node.abort_handshake()
                        node.connecting_since = 0
                        raise NodeFailure('ready_timeout')
                    await node.open_once(self.bot)
                except asyncio.CancelledError:
                    raise
                except Exception as error:
                    code = error.code if isinstance(error, NodeFailure) else type(error).__name__
                    node.last_code = code
                    node.permanent = isinstance(error, NodeFailure) and error.permanent
                    node.attempts += 1
                    # Five attempts per burst, then five-minute cooldown; never spin.
                    base = 300 if node.attempts >= 5 else min(120, 5 * 2 ** (node.attempts - 1))
                    node.next_attempt = time.monotonic() + base + random.uniform(0, base * .2)
                    if node.attempts >= 5: node.attempts = 0
                    log.warning('event=node_connect node=%s guild=none error=%s error_class=%s retry_seconds=%d',
                                node.identifier, code, type(error).__name__, node.next_attempt - time.monotonic())
                else:
                    node.last_code = None
                    node.attempts = 0
                    log.info('event=node_connected node=%s guild=none error=none', node.identifier)

    async def run(self):
        await self.bot.wait_until_ready()
        try:
            while not self.closed and not self.bot.is_closed():
                try:
                    await self.tick()
                except asyncio.CancelledError:
                    raise
                except Exception as error:
                    log.warning('event=node_supervisor node=none guild=none error=%s', type(error).__name__)
                await asyncio.sleep(5)
        finally:
            self.closed = True

    async def close(self):
        self.closed = True
        if self.task is not None:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)
        async def disconnect(player):
            try:
                async with asyncio.timeout(3): await player.disconnect(force=True)
            except Exception: pass
        await asyncio.gather(*(disconnect(player) for node in self.nodes for player in node.players.values()))
        async def close_node(node):
            try:
                async with asyncio.timeout(8): await node.close(eject=True)
            except TimeoutError:
                await node.abort_handshake()
                await node.close(eject=True)
        await asyncio.gather(*(close_node(node) for node in self.nodes), return_exceptions=True)
        await asyncio.gather(*(session.close() for session in self.sessions), return_exceptions=True)
        _RUNTIMES.discard(self)

    @staticmethod
    def node_load(node):
        # All identities share the physical Lavalink capacity even though their
        # Wavelink nodes/sessions must stay separate. Include pending joins too.
        uri = getattr(node, "uri", None)
        return sum(len(candidate.players) + runtime.reservations.get(candidate.identifier, 0)
                   for runtime in list(_RUNTIMES) for candidate in runtime.nodes
                   if candidate is node or uri and getattr(candidate, "uri", None) == uri)

    def choose(self):
        candidates = [node for node in self.nodes if config.connected(node.status)
                      and (not isinstance(node, ManagedNode) or node.transport_alive)]
        maximum = config.limit('MUSIC_MAX_STREAMS_PER_NODE', 0, 0, 200)
        if maximum:
            candidates = [node for node in candidates if self.node_load(node) < maximum]
        if not candidates:
            raise NodeFailure('no_capacity_or_connected_node')
        return min(candidates, key=self.node_load)

    @asynccontextmanager
    async def reservation(self, preferred=None):
        async with self.slot_lock:
            node = preferred or self.choose()
            maximum = config.limit('MUSIC_MAX_STREAMS_PER_NODE', 0, 0, 200)
            count = self.reservations.get(node.identifier, 0)
            if (not config.connected(node.status) or (isinstance(node, ManagedNode) and not node.transport_alive)
                    or (maximum and self.node_load(node) >= maximum)):
                raise NodeFailure('no_capacity_or_connected_node')
            self.reservations[node.identifier] = count + 1
        try:
            yield node
        finally:
            async with self.slot_lock:
                self.reservations[node.identifier] -= 1
