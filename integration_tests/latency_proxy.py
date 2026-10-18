"""Local-only TCP relay adding latency to real TLS PostgreSQL responses."""
import asyncio
from contextlib import contextmanager
from concurrent.futures import Future
import threading
from urllib.parse import urlsplit


@contextmanager
def delayed_postgres(url, delay=0.01):
    parsed = urlsplit(url)
    if parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("Only disposable local PostgreSQL is allowed")
    ready = Future()
    loop = asyncio.new_event_loop()
    stop = asyncio.Event()

    async def relay(reader, writer):
        async def copy(source, destination, pause):
            while data := await source.read(65536):
                if pause:
                    await asyncio.sleep(pause)
                destination.write(data)
                await destination.drain()
        remote = None
        try:
            upstream, remote = await asyncio.open_connection(parsed.hostname, parsed.port)
            tasks = [asyncio.create_task(copy(reader, remote, 0)),
                     asyncio.create_task(copy(upstream, writer, delay))]
            try:
                await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            finally:
                for task in tasks:
                    task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
        finally:
            writer.close()
            if remote:
                remote.close()

    async def serve():
        server = await asyncio.start_server(relay, "127.0.0.1", 0)
        ready.set_result(server.sockets[0].getsockname()[1])
        try:
            await stop.wait()
        finally:
            server.close()
            await server.wait_closed()
            tasks = asyncio.all_tasks() - {asyncio.current_task()}
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)

    def run():
        asyncio.set_event_loop(loop)
        try:
            loop.run_until_complete(serve())
        except BaseException as error:
            if not ready.done():
                ready.set_exception(error)
        finally:
            loop.close()

    thread = threading.Thread(target=run, daemon=True)
    thread.start()
    try:
        port = ready.result(timeout=5)
        yield parsed._replace(netloc=parsed.netloc.rsplit(":", 1)[0] + ":" + str(port)).geturl()
    finally:
        loop.call_soon_threadsafe(stop.set)
        thread.join(timeout=5)
        if thread.is_alive():
            raise RuntimeError("Latency proxy did not stop")
