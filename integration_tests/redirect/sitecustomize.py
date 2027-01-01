"""Send a bot process to the local Discord of a test. Never used in production."""
import os

target = os.environ.get("FAKE_DISCORD")
if target:
    if os.environ.get("CUSTOM_BOT_WORKER") == "true":
        # The supervisor discards this output. A test wants to read it.
        log = os.open(os.path.join(os.environ["HOME"], "custom.log"), os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        os.dup2(log, 1)
        os.dup2(log, 2)
    import aiohttp
    import httpx

    original = aiohttp.ClientSession._request

    def local(url):
        text = str(url)
        for official in ("https://discord.com/api/v10/", "https://discordapp.com/api/v10/"):
            if text.startswith(official):
                return f"http://{target}/api/v10/" + text[len(official):]
        if text.startswith("wss://gateway.discord.gg/"):
            return f"ws://{target}/gateway" + text[len("wss://gateway.discord.gg/"):]
        if not text.startswith((f"http://{target}", "http://127.0.0.1", "ws://127.0.0.1")):
            raise aiohttp.ClientConnectionError("The test has no internet: " + text.split("?")[0][:80])
        return text

    async def _request(self, method, url, **kwargs):
        from yarl import URL
        return await original(self, method, URL(local(url), encoded=True), **kwargs)

    aiohttp.ClientSession._request = _request
    send = httpx.AsyncClient.request

    async def request(self, method, url, **kwargs):
        text = str(url)
        if text.startswith("https://discord.com/api/v10/"):
            url = f"http://{target}/api/v10/" + text[len("https://discord.com/api/v10/"):]
        return await send(self, method, url, **kwargs)

    httpx.AsyncClient.request = request
