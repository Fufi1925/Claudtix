"""Shared Discord VR IDENTIFY properties, without changing availability status.

Standalone-safe so the independent status bot can use the same implementation.
"""
from functools import wraps

from discord.gateway import DiscordWebSocket


def install() -> bool:
    """Install once per process, covering every shard and future connection."""
    original = DiscordWebSocket.send_as_json
    if getattr(original, "_cloudtix_vr_presence", False) is True:
        return False

    @wraps(original)
    async def vr_presence(self, data):
        outgoing = data
        if isinstance(data, dict) and data.get("op") == 2:
            payload = data.get("d")
            properties = payload.get("properties") if isinstance(payload, dict) else None
            if isinstance(properties, dict):
                prefix = "$" if "$browser" in properties else ""
                # Copy only the edited containers. Authentication, intents,
                # presence and shard data pass through unchanged; no logging.
                outgoing = {**data, "d": {**payload, "properties": {
                    **properties,
                    prefix + "os": "android",
                    prefix + "browser": "Discord VR",
                    prefix + "device": "Discord VR",
                }}}
        return await original(self, outgoing)

    vr_presence._cloudtix_vr_presence = True
    DiscordWebSocket.send_as_json = vr_presence
    return True
