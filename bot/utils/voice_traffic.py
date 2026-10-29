"""Aggregate successful Discord UDP payload bytes, without recording content."""
from threading import Lock
import errno
import logging

import discord
from discord.voice_state import VoiceConnectionState, ConnectionFlowState

log = logging.getLogger(__name__)


class VoiceTraffic:
    def __init__(self):
        self._lock = Lock()
        self.packets = self.payload_bytes = self.dropped_packets = 0

    def record(self, size=None):
        with self._lock:
            if size is None:
                self.dropped_packets += 1
            else:
                self.packets += 1
                self.payload_bytes += size

    def snapshot(self):
        with self._lock:
            return {"sent_packets": self.packets, "sent_udp_payload_bytes": self.payload_bytes,
                    "dropped_packets": self.dropped_packets,
                    "boundary": "successful UDP send calls for this guild; excludes UDP/IP headers; bounded in-memory history"}


class MeteredVoiceState(VoiceConnectionState):
    async def _poll_voice_ws(self, reconnect):
        try:
            return await super()._poll_voice_ws(reconnect)
        finally:
            # Includes Discord's voice 4021 response. The waiting-room worker
            # applies its existing retry pause instead of immediately rejoining.
            if self.state is ConnectionFlowState.disconnected and not getattr(self.voice_client, 'disconnect_requested', False):
                self.voice_client.reconnect_failed = True

    async def _potential_reconnect(self):
        try:
            return await super()._potential_reconnect()
        except OSError as error:
            if error.errno != errno.EBADF:
                raise
            # discord.py 2.7 doesn't handle an intentionally closed UDP
            # socket here. Returning False invokes its normal voice cleanup.
            if self.state is not ConnectionFlowState.disconnected and not getattr(self.voice_client, 'disconnect_requested', False):
                self.voice_client.reconnect_failed = True
                log.warning('Voice socket closed during reconnect; connection is being cleaned up before a delayed retry.')
            return False

    def send_packet(self, packet):
        try:
            super().send_packet(packet)
        except OSError:
            self.voice_client.traffic.record()
            raise
        self.voice_client.traffic.record(len(packet))


class MeteredVoiceClient(discord.VoiceClient):
    def __init__(self, client, channel, *, traffic):
        self.traffic = traffic
        self.reconnect_failed = False
        self.disconnect_requested = False
        super().__init__(client, channel)

    def create_connection_state(self):
        return MeteredVoiceState(self)

    async def disconnect(self, *, force=False):
        self.disconnect_requested = True
        return await super().disconnect(force=force)
