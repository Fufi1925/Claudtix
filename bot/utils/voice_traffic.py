"""Aggregate successful Discord UDP payload bytes, without recording content."""
from threading import Lock

import discord
from discord.voice_state import VoiceConnectionState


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
        super().__init__(client, channel)

    def create_connection_state(self):
        return MeteredVoiceState(self)
