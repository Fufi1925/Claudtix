"""Private line between the main bot and a custom bot on the same host.

Each custom bot has a directory only this user can open. Both processes serve
one socket in it: one JSON request per connection, one JSON answer.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
from pathlib import Path

LOG = logging.getLogger("cloudtix.bot-bridge")
LIMIT = 4 * 1024 * 1024
MAIN_SOCKET, CUSTOM_SOCKET = "main.sock", "custom.sock"


class BridgeError(RuntimeError):
    """The other bot refused the request or could not be reached."""

    def __init__(self, code="unavailable"):
        super().__init__(code)
        self.code = code


def _directory():
    return Path(os.environ["CUSTOM_BOT_SOCKET"]).parent


async def serve(path, handlers):
    async def handle(reader, writer):
        try:
            async with asyncio.timeout(30):
                request = json.loads(await reader.readline())
            handler = handlers.get(request.get("op"))
            if handler is None:
                answer = {"error": "unknown"}
            else:
                answer = {"result": await handler(**request.get("data", {}))}
        except BridgeError as error:
            answer = {"error": error.code}
        except Exception as error:
            # Names only: requests can contain member data.
            frame = error.__traceback__
            while frame and frame.tb_next:
                frame = frame.tb_next
            LOG.warning("Bot bridge request failed (%s at %s:%s)", type(error).__name__,
                        Path(frame.tb_frame.f_code.co_filename).name if frame else "?", frame.tb_lineno if frame else 0)
            answer = {"error": "failed"}
        try:
            writer.write(json.dumps(answer).encode() + b"\n")
            await writer.drain()
        except (ConnectionError, OSError):
            pass
        finally:
            writer.close()

    Path(path).unlink(missing_ok=True)
    return await asyncio.start_unix_server(handle, path=str(path), limit=LIMIT)


async def call(path, op, *, timeout=30, **data):
    try:
        async with asyncio.timeout(timeout):
            reader, writer = await asyncio.open_unix_connection(str(path), limit=LIMIT)
            try:
                writer.write(json.dumps({"op": op, "data": data}).encode() + b"\n")
                await writer.drain()
                answer = json.loads(await reader.readline() or b"{}")
            finally:
                writer.close()
    except (OSError, TimeoutError, ValueError) as error:
        raise BridgeError("unavailable") from error
    if "result" not in answer:
        raise BridgeError(answer.get("error", "unavailable"))
    return answer["result"]


async def ask_main(op, *, timeout=30, **data):
    """Called inside a custom bot's process."""
    return await call(_directory() / MAIN_SOCKET, op, timeout=timeout, **data)


def custom_socket():
    return _directory() / CUSTOM_SOCKET
