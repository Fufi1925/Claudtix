"""YouTube, Twitch and TikTok through their official interfaces.

A platform is one class with the events it knows, ``resolve`` and ``check``.
The engine in social_service.py handles storage, repeats and messages, so a
further platform only needs another class in ``PLATFORMS``.

* YouTube: public channel feed and WebSub. With YOUTUBE_API_KEY also the Data
  API, the only official way to tell live streams, premieres and plans apart.
* Twitch: Helix with an app token, EventSub as a push channel.
* TikTok: Login Kit. Only creators who agree themselves can be followed, and
  TikTok offers no way to see whether somebody is live.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import html
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any
from urllib.parse import parse_qs, quote, urlencode, urlsplit

import aiohttp

from utils.security_keys import require_key

MAX_BYTES = 3 * 1024 * 1024
TIMEOUT = aiohttp.ClientTimeout(total=15, connect=5)
AGENT = {"User-Agent": "CloudTIX/1.0 (+https://cloudtix.vercel.app)", "Accept-Language": "en"}


class Problem(Exception):
    """A platform did not deliver. ``code`` is shown in the dashboard, ``wait`` respects its limits."""

    def __init__(self, code: str, wait: float = 0):
        super().__init__(code)
        self.code, self.wait = code, wait


def moment(value: str | None) -> int | None:
    try:
        return int(datetime.fromisoformat(str(value).replace("Z", "+00:00")).astimezone(timezone.utc).timestamp())
    except (ValueError, TypeError):
        return None


def secret_for(platform: str) -> str:
    """One push secret per platform, derived and therefore nowhere stored."""
    return hmac.new(require_key("INTERNAL_ACTOR_SECRET").encode(), f"cloudtix:social-push:{platform}".encode(), hashlib.sha256).hexdigest()


class Web:
    """One bounded client for all platforms."""

    def __init__(self):
        self.session: aiohttp.ClientSession | None = None
        self.slots = asyncio.Semaphore(4)

    async def call(self, method: str, url: str, *, text=False, missing_ok=False, **options) -> Any:
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(timeout=TIMEOUT, trust_env=True, connector=aiohttp.TCPConnector(limit=8, limit_per_host=4))
        options["headers"] = {**AGENT, **(options.get("headers") or {})}
        try:
            async with self.slots, self.session.request(method, url, allow_redirects=text, **options) as answer:
                if answer.status == 429 or answer.status == 403 and answer.headers.get("Retry-After"):
                    wait = answer.headers.get("Retry-After") or ""
                    reset = answer.headers.get("Ratelimit-Reset") or ""
                    raise Problem("rate_limited", min(3600, float(wait) if wait.isdigit() else max(30, int(reset) - time.time()) if reset.isdigit() else 120))
                body = await answer.content.read(MAX_BYTES + 1)
                if len(body) > MAX_BYTES:
                    body = body[:MAX_BYTES] if text else b""
                if answer.status >= 400:
                    if missing_ok and answer.status == 404:
                        return None
                    raise Refused(answer.status, body)
                return body.decode("utf-8", "replace") if text else json.loads(body or b"{}")
        except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as error:
            raise Problem("unavailable") from error

    async def close(self) -> None:
        if self.session and not self.session.closed:
            await self.session.close()


class Refused(Problem):
    def __init__(self, status: int, body: bytes):
        super().__init__("unavailable" if status >= 500 else "refused")
        self.status, self.body = status, body


class Platform:
    key = name = ""
    kinds: tuple[str, ...] = ()
    #: Events the platform has but does not offer officially, with the reason.
    never: dict[str, str] = {}
    connect = "name"
    every, every_with_push = 300, 900

    def __init__(self, web: Web):
        self.web = web

    def missing(self, kind: str) -> str | None:
        """Why an event is not available on this installation, or None."""
        return None

    def ready(self) -> bool:
        return any(self.missing(kind) is None for kind in self.kinds)

    async def resolve(self, typed: str) -> dict:
        raise NotImplementedError

    async def check(self, sources: list[dict], seen: dict[int, set]) -> list[dict]:
        """One result per source: source, items, state, covered and optionally error, soon, profile."""
        raise NotImplementedError

    async def subscribe(self, sources: list[dict], callback: str) -> dict[int, int]:
        """Ask for push messages. Returns how long each source is covered."""
        return {}


def profile(platform: str, external: str, handle: str, title: str, url: str, avatar: str = "") -> dict:
    return {"platform": platform, "external_id": external, "handle": handle[:100], "title": (title or handle)[:100], "url": url, "avatar": avatar if avatar.startswith("https://") else ""}


# ── YouTube ─────────────────────────────────────────────────────────

_CHANNEL = re.compile(r"UC[\w-]{22}")
_VIDEO = re.compile(r"[\w-]{11}")


def _seconds(duration: str | None) -> int:
    found = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", duration or "")
    return sum(int(part or 0) * size for part, size in zip(found.groups(), (86400, 3600, 60, 1))) if found else 0


def read_feed(xml: str) -> tuple[str, list[dict]]:
    """Channel name and entries of a YouTube feed or WebSub message, newest first."""
    plain = lambda found: html.unescape(found[1]).strip() if found else ""  # noqa: E731
    entries = []
    for block in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        video = plain(re.search(r"<yt:videoId>([\w-]{11})</yt:videoId>", block))
        if video:
            entries.append({"id": video, "channel": plain(re.search(r"<yt:channelId>([\w-]+)</yt:channelId>", block)),
                            "title": plain(re.search(r"<title>(.*?)</title>", block, re.S)) or plain(re.search(r"<media:title>(.*?)</media:title>", block, re.S)),
                            "at": moment(plain(re.search(r"<published>(.*?)</published>", block))),
                            "short": bool(re.search(r'<link[^>]+href="https://www\.youtube\.com/shorts/', block))})
    head = xml.split("<entry>", 1)[0]
    return plain(re.search(r"<title>(.*?)</title>", head, re.S)), entries


class YouTube(Platform):
    key, name = "youtube", "YouTube"
    kinds = ("video", "short", "live", "upcoming", "premiere")
    FEED = "https://www.youtube.com/feeds/videos.xml?channel_id="
    TOPIC = "https://www.youtube.com/xml/feeds/videos.xml?channel_id="
    HUB = "https://pubsubhubbub.appspot.com/subscribe"
    API = "https://www.googleapis.com/youtube/v3/"

    def __init__(self, web):
        super().__init__(web)
        self.pushed: dict[str, list[dict]] = {}
        self.looked: dict[str, float] = {}

    @property
    def token(self) -> str:
        return os.getenv("YOUTUBE_API_KEY", "").strip()

    def missing(self, kind):
        return "youtube_key" if kind in ("live", "upcoming", "premiere") and not self.token else None

    async def api(self, resource: str, **query) -> dict:
        try:
            return await self.web.call("GET", self.API + resource, params={**query, "key": self.token})
        except Refused as error:
            if b"quotaExceeded" in error.body or b"rateLimitExceeded" in error.body:
                raise Problem("rate_limited", 3600) from None
            raise Problem("key_rejected" if error.status in (400, 401, 403) and (b"API key" in error.body or b"keyInvalid" in error.body) else error.code, 900) from None

    async def resolve(self, typed):
        raw = typed.strip()
        found = _CHANNEL.search(raw)
        parts = urlsplit(raw if "//" in raw else "https://www.youtube.com/" + raw.lstrip("/"))
        if raw and "//" in raw and not re.fullmatch(r"(?:www\.|m\.)?youtube\.com", parts.hostname or ""):
            raise Problem("not_found")
        path = [part for part in parts.path.split("/") if part]
        name = (path[1] if len(path) > 1 and path[0] in ("c", "user", "channel") else path[0] if path else "").lstrip("@")
        if not found and not re.fullmatch(r"[^\s/?#&]{2,100}", name):
            raise Problem("not_found")
        if self.token:
            query = {"id": found[0]} if found else {"forHandle": "@" + name}
            answer = await self.api("channels", part="snippet", **query)
            if not answer.get("items") and not found:
                answer = await self.api("channels", part="snippet", forUsername=name)
            if not answer.get("items"):
                raise Problem("not_found")
            item = answer["items"][0]
            snippet = item["snippet"]
            pictures = snippet.get("thumbnails") or {}
            return profile(self.key, item["id"], snippet.get("customUrl") or "@" + name, snippet.get("title") or name,
                           f"https://www.youtube.com/channel/{item['id']}", (pictures.get("medium") or pictures.get("default") or {}).get("url") or "")
        if not found:
            # Every channel page names its own feed for feed readers.
            for path in ("@", "c/", "user/"):
                try:
                    page = await self.web.call("GET", f"https://www.youtube.com/{path}{quote(name)}", text=True, missing_ok=True)
                except Refused:
                    page = None
                found = re.search(r'feeds/videos\.xml\?channel_id=(UC[\w-]{22})', page or "")
                if found:
                    break
            if not found:
                raise Problem("not_found_id")
        channel = found[1] if found.re.groups else found[0]
        try:
            xml = await self.web.call("GET", self.FEED + channel, text=True, missing_ok=True)
        except Refused:
            xml = None
        if not xml:
            raise Problem("not_found")
        title, _ = read_feed(xml)
        return profile(self.key, channel, "@" + name if name and not _CHANNEL.fullmatch(name) else channel, title, f"https://www.youtube.com/channel/{channel}")

    async def _entries(self, source) -> tuple[str, list[dict]]:
        try:
            title, entries = read_feed(await self.web.call("GET", self.FEED + source["external_id"], text=True))
        except Problem as error:
            if not self.token:
                raise Problem("channel_gone" if getattr(error, "status", 0) == 404 else error.code, error.wait) from None
            answer = await self.api("playlistItems", part="contentDetails,snippet", maxResults=15, playlistId="UU" + source["external_id"][2:])
            title, entries = "", [{"id": item["contentDetails"]["videoId"], "title": item["snippet"].get("title") or "", "short": False,
                                   "at": moment(item["contentDetails"].get("videoPublishedAt"))} for item in answer.get("items") or []]
        known = {entry["id"] for entry in entries}
        return title, [entry for entry in self.pushed.pop(source["external_id"], []) if entry["id"] not in known] + entries

    async def check(self, sources, seen):
        now, results, looked = time.time(), [], {}

        async def read(source):
            try:
                return source, *await self._entries(source)
            except Problem as error:
                return source, error, []
        for source, title, entries in await asyncio.gather(*map(read, sources)):
            if isinstance(title, Problem):
                results.append({"source": source, "error": title.code, "wait": title.wait})
                continue
            done, open_ = {item for _, item in seen[source["id"]]}, dict(source["state"].get("open") or {})
            new = [entry for entry in entries if entry["id"] not in done and entry["id"] not in open_]
            due = [video for video, plan in open_.items()
                   if now >= plan["at"] - 600 or now - self.looked.get(video, 0) > 6 * 3600] if self.token else []
            results.append({"source": source, "entries": entries, "new": new, "due": due, "open": open_, "title": title})
            looked.update({entry["id"]: None for entry in new} | {video: None for video in due})
        if self.token and looked:
            ids = list(looked)
            for start in range(0, len(ids), 50):
                answer = await self.api("videos", part="snippet,contentDetails,status,liveStreamingDetails", id=",".join(ids[start:start + 50]), maxResults=50)
                looked.update({item["id"]: item for item in answer.get("items") or []})
            self.looked.update(dict.fromkeys(ids, now))
            if len(self.looked) > 5000:
                self.looked = dict(list(self.looked.items())[-2500:])
        return [result if "error" in result else self._read(result, looked, now) for result in results]

    def _item(self, entry, kind, **extra) -> dict:
        short = kind == "short"
        return {"kind": kind, "id": entry["id"], "title": entry["title"], "url": f"https://www.youtube.com/{'shorts/' if short else 'watch?v='}{entry['id']}",
                "image": f"https://i.ytimg.com/vi/{entry['id']}/hqdefault.jpg", "at": entry.get("at"), **extra}

    def _read(self, result, looked, now) -> dict:
        source, open_, items, soon = result["source"], result["open"], [], None
        after = source["state"].get("after")
        order = [entry["id"] for entry in result["entries"]]
        old = set(order[order.index(after):]) if after in order else set()
        by_id = {entry["id"]: entry for entry in result["entries"]}
        for video in dict.fromkeys([entry["id"] for entry in result["new"]] + result["due"]):
            entry, details = by_id.get(video) or {"id": video, "title": "", "short": False, "at": None}, looked.get(video)
            quiet = {"quiet": True} if video in old else {}
            if not self.token:
                items.append(self._item(entry, "short" if entry["short"] else "video", **quiet))
                continue
            if details is None:
                open_.pop(video, None)  # Deleted or private. A new entry is asked for again later.
                continue
            snippet, live = details.get("snippet") or {}, details.get("liveStreamingDetails") or {}
            length, stage = _seconds((details.get("contentDetails") or {}).get("duration")), snippet.get("liveBroadcastContent")
            entry = {**entry, "title": html.unescape(snippet.get("title") or entry["title"])}
            if stage in ("upcoming", "live"):
                # A premiere is a finished upload with a length, a live stream has none yet.
                premiere, starts = length > 0, moment(live.get("scheduledStartTime"))
                if stage == "live":
                    items.append(self._item({**entry, "at": moment(live.get("actualStartTime"))}, "premiere" if premiere else "live", **quiet))
                    open_.pop(video, None)
                else:
                    if video not in open_ and not premiere:
                        items.append(self._item({**entry, "at": None}, "upcoming", starts=starts, **quiet))
                    open_[video] = {"at": starts or int(now), **({"premiere": True} if premiere else {})}
                    if now > open_[video]["at"] + 86400:
                        open_.pop(video)
                # The recording stays in the feed and is not a new video.
                items += [self._item(entry, kind, quiet=True) for kind in ("video", "short")]
                continue
            plan = open_.pop(video, None)
            if live:
                if plan and plan.get("premiere"):
                    items.append(self._item({**entry, "at": moment(live.get("actualStartTime"))}, "premiere", **quiet))
                items += [self._item(entry, kind, quiet=True) for kind in ("video", "short")]
            else:
                items.append(self._item(entry, "short" if entry["short"] and length <= 180 else "video", **quiet))
        if any(now >= plan["at"] - 600 for plan in open_.values()):
            soon = 120
        state = {**{key: value for key, value in source["state"].items() if key not in ("after", "open")}, **({"open": open_} if open_ else {})}
        return {"source": source, "items": items, "state": state, "covered": [kind for kind in self.kinds if self.missing(kind) is None],
                # Coming from the former version, newer uploads than the last announced one are still news.
                "first": not source["ready"] and not (after in order), "soon": soon, "profile": {"title": result["title"][:100]} if result["title"] else {}}

    async def subscribe(self, sources, callback):
        for source in sources:
            try:
                await self.web.call("POST", self.HUB, text=True, data={
                    "hub.callback": callback, "hub.mode": "subscribe", "hub.topic": self.TOPIC + source["external_id"], "hub.verify": "async",
                    "hub.lease_seconds": "864000", "hub.secret": secret_for(self.key)})
            except Problem:
                break  # Checks continue on the normal schedule.
            await asyncio.sleep(0.2)
        return {}  # The hub confirms through the callback.

    async def unsubscribe(self, source, callback) -> None:
        await self.web.call("POST", self.HUB, text=True, data={"hub.callback": callback, "hub.mode": "unsubscribe",
                                                               "hub.topic": self.TOPIC + source["external_id"], "hub.verify": "async"})

    def challenge(self, query: dict[str, str]) -> tuple[str, str, int] | None:
        """Mode, channel and lease of a hub question about one of our topics."""
        topic = query.get("hub.topic", "")
        channel = (parse_qs(urlsplit(topic).query).get("channel_id") or [""])[0]
        if not topic.startswith(("https://www.youtube.com/xml/feeds/videos.xml?", "https://www.youtube.com/feeds/videos.xml?")) or not _CHANNEL.fullmatch(channel):
            return None
        lease = query.get("hub.lease_seconds", "")
        return query.get("hub.mode", ""), channel, min(int(lease), 864000) if lease.isdigit() else 0

    def verify(self, headers, body: bytes) -> bool:
        method, _, given = headers.get("x-hub-signature", "").partition("=")
        if method not in ("sha1", "sha256"):
            return False
        return hmac.compare_digest(given.lower(), hmac.new(secret_for(self.key).encode(), body, method).hexdigest())

    def received(self, body: bytes) -> list[str]:
        """Remember pushed entries, the feed itself can lag behind. Returns the channels to look at."""
        _, entries = read_feed(body.decode("utf-8", "replace"))
        for entry in entries:
            if _CHANNEL.fullmatch(entry["channel"]):
                self.pushed.setdefault(entry["channel"], []).append(entry)
        return [entry["channel"] for entry in entries]


# ── Twitch ──────────────────────────────────────────────────────────


class Twitch(Platform):
    key, name = "twitch", "Twitch"
    kinds = ("live", "offline", "update", "video", "clip")
    every, every_with_push = 60, 180
    API = "https://api.twitch.tv/helix/"
    PUSH = (("stream.online", "1"), ("stream.offline", "1"), ("channel.update", "2"))

    def __init__(self, web):
        super().__init__(web)
        self.access: tuple[str, float] = ("", 0)
        self.extras: dict[tuple[int, str], float] = {}
        self.ended: dict[str, float] = {}
        self.messages: dict[str, float] = {}

    @property
    def keys(self) -> tuple[str, str]:
        return os.getenv("TWITCH_CLIENT_ID", "").strip(), os.getenv("TWITCH_CLIENT_SECRET", "").strip()

    def missing(self, kind):
        return None if all(self.keys) else "twitch_key"

    async def _login(self) -> str:
        if self.access[1] < time.time():
            client, secret = self.keys
            if not client or not secret:
                raise Problem("not_configured", 900)
            try:
                answer = await self.web.call("POST", "https://id.twitch.tv/oauth2/token", data={
                    "client_id": client, "client_secret": secret, "grant_type": "client_credentials"})
            except Refused as error:
                raise Problem("key_rejected" if error.status < 500 else "unavailable", 900) from None
            self.access = answer["access_token"], time.time() + max(60, int(answer.get("expires_in") or 3600) - 300)
        return self.access[0]

    async def api(self, method: str, resource: str, **options) -> dict:
        for attempt in range(2):
            headers = {"Authorization": "Bearer " + await self._login(), "Client-Id": self.keys[0]}
            try:
                return await self.web.call(method, self.API + resource, headers=headers, **options)
            except Refused as error:
                if error.status != 401 or attempt:
                    raise
                self.access = ("", 0)
        raise Problem("unavailable")

    async def resolve(self, typed):
        raw = typed.strip()
        parts = urlsplit(raw if "//" in raw else "https://twitch.tv/" + re.sub(r"^(?:www\.|m\.)?twitch\.tv/", "", raw, flags=re.I).lstrip("/@"))
        login = (parts.path.strip("/").split("/") or [""])[0].lower()
        if not re.fullmatch(r"(?:www\.|m\.)?twitch\.tv", parts.hostname or "") or not re.fullmatch(r"\w{2,25}", login):
            raise Problem("not_found")
        rows = (await self.api("GET", "users", params={"login": login})).get("data") or []
        if not rows:
            raise Problem("not_found")
        row = rows[0]
        return profile(self.key, row["id"], row["login"], row["display_name"], "https://www.twitch.tv/" + row["login"], row.get("profile_image_url") or "")

    async def check(self, sources, seen):
        live: dict[str, dict] = {}
        for start in range(0, len(sources), 100):
            part = sources[start:start + 100]
            answer = await self.api("GET", "streams", params=[("user_id", source["external_id"]) for source in part] + [("first", "100")])
            live.update({row["user_id"]: row for row in answer.get("data") or [] if row.get("type", "live") == "live"})
        results = []
        for source in sources:
            result = self._stream(source, live.get(source["external_id"]))
            wanted = set().union(*source["guilds"].values())
            for kind, every in (("video", 900), ("clip", 600)):
                # Only asked for when somebody wants it, each costs one request per creator.
                if kind in wanted and time.time() - self.extras.get((source["id"], kind), 0) >= every:
                    try:
                        result["items"] += await (self._videos if kind == "video" else self._clips)(source)
                        result["covered"].append(kind)
                        self.extras[source["id"], kind] = time.time()
                    except Problem as error:
                        if error.code == "rate_limited":
                            raise
            results.append(result)
        return results

    def _stream(self, source, row) -> dict:
        state, items, soon = dict(source["state"]), [], None
        channel, name = source["url"], source["title"]
        before = state.get("stream")
        if row:
            title, category = row.get("title") or name, row.get("game_name") or ""
            picture = str(row.get("thumbnail_url") or "").replace("{width}", "1280").replace("{height}", "720")
            base = {"title": title, "category": category, "url": channel, "image": f"{picture}?t={int(time.time())}" if picture.startswith("https://") else "",
                    "at": moment(row.get("started_at"))}
            if row["id"] != before:
                items.append({"kind": "live", "id": row["id"], **base})
                state.update(stream=row["id"], rev=0)
            elif (title, category) != (state.get("title"), state.get("category")):
                state["rev"] = int(state.get("rev") or 0) + 1
                items.append({"kind": "update", "id": f"{row['id']}:{state['rev']}", **base, "at": int(time.time())})
            state.update(title=title, category=category)
            state.pop("gone", None)
        elif before:
            # One empty answer can be a hiccup. Twice, or a message from Twitch, means the stream is over.
            if state.get("gone") or self.ended.pop(source["external_id"], 0) > time.time() - 600:
                items.append({"kind": "offline", "id": before, "title": state.get("title") or name, "category": state.get("category") or "",
                              "url": channel, "image": "", "at": int(time.time())})
                state = {key: value for key, value in state.items() if key not in ("stream", "title", "category", "rev", "gone")}
            else:
                state["gone"], soon = True, 60
        return {"source": source, "items": items, "state": state, "covered": ["live", "offline", "update"], "first": not source["ready"], "soon": soon}

    async def _videos(self, source) -> list[dict]:
        rows = (await self.api("GET", "videos", params={"user_id": source["external_id"], "type": "all", "first": "20"})).get("data") or []
        # Twitch stores every stream as an archive on its own. That is not a new video.
        return [{"kind": "video", "id": row["id"], "title": row.get("title") or "", "category": "", "url": row["url"], "at": moment(row.get("published_at")),
                 "image": str(row.get("thumbnail_url") or "").replace("%{width}", "1280").replace("%{height}", "720")} for row in rows if row.get("type") != "archive"]

    async def _clips(self, source) -> list[dict]:
        since = datetime.fromtimestamp(time.time() - 7200, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        rows = (await self.api("GET", "clips", params={"broadcaster_id": source["external_id"], "started_at": since, "first": "20"})).get("data") or []
        return [{"kind": "clip", "id": row["id"], "title": row.get("title") or "", "category": "", "url": row["url"], "at": moment(row.get("created_at")),
                 "image": row.get("thumbnail_url") or ""} for row in rows[:5]]

    async def subscribe(self, sources, callback):
        """Bring the subscriptions at Twitch in line with the creators. Runs every few hours."""
        wanted = {source["external_id"]: source["id"] for source in sources}
        have: dict[str, set[str]] = {}
        cursor = None
        for _ in range(100):
            answer = await self.api("GET", "eventsub/subscriptions", params={"after": cursor} if cursor else {})
            for row in answer.get("data") or []:
                if (row.get("transport") or {}).get("callback") != callback:
                    continue
                creator = (row.get("condition") or {}).get("broadcaster_user_id", "")
                if row.get("status") in ("enabled", "webhook_callback_verification_pending") and creator in wanted:
                    have.setdefault(creator, set()).add(row["type"])
                else:
                    await self.api("DELETE", "eventsub/subscriptions", params={"id": row["id"]}, missing_ok=True, text=True)
            cursor = (answer.get("pagination") or {}).get("cursor")
            if not cursor:
                break
        for creator in wanted:
            for kind, version in self.PUSH:
                if kind in have.get(creator, ()):
                    continue
                try:
                    await self.api("POST", "eventsub/subscriptions", json={"type": kind, "version": version, "condition": {"broadcaster_user_id": creator},
                                   "transport": {"method": "webhook", "callback": callback, "secret": secret_for(self.key)}})
                except Refused as error:
                    if error.status != 409:
                        return {}
        return {wanted[creator]: int(time.time()) + 8 * 3600 for creator, kinds in have.items() if len(kinds) == len(self.PUSH)}

    def verify(self, headers, body: bytes) -> bool:
        number, stamp = headers.get("twitch-eventsub-message-id", ""), headers.get("twitch-eventsub-message-timestamp", "")
        expected = "sha256=" + hmac.new(secret_for(self.key).encode(), number.encode() + stamp.encode() + body, "sha256").hexdigest()
        sent = moment(re.sub(r"(\.\d{1,6})\d*", r"\1", stamp))
        return hmac.compare_digest(headers.get("twitch-eventsub-message-signature", ""), expected) and sent is not None and abs(time.time() - sent) < 600

    def received(self, headers, body: bytes) -> tuple[str | None, list[str]]:
        """The answer to a challenge, or the creators to look at now."""
        data = json.loads(body)
        if headers.get("twitch-eventsub-message-type") == "webhook_callback_verification":
            return str(data.get("challenge") or "")[:500], []
        number = headers.get("twitch-eventsub-message-id", "")
        if headers.get("twitch-eventsub-message-type") != "notification" or number in self.messages:
            return None, []
        self.messages[number] = time.time()
        if len(self.messages) > 2000:
            self.messages = dict(list(self.messages.items())[-1000:])
        creator = str((data.get("event") or {}).get("broadcaster_user_id") or "")
        if (data.get("subscription") or {}).get("type") == "stream.offline":
            self.ended[creator] = time.time()
        return None, [creator] if creator else []


# ── TikTok ──────────────────────────────────────────────────────────


class TikTok(Platform):
    key, name = "tiktok", "TikTok"
    kinds = ("video",)
    never = {"live": "tiktok_live"}
    connect = "login"
    every = every_with_push = 900
    API = "https://open.tiktokapis.com/v2/"
    SCOPES = "user.info.basic,video.list"

    def __init__(self, web, load=None, save=None):
        super().__init__(web)
        self.load, self.save = load, save

    @property
    def keys(self) -> tuple[str, str]:
        return os.getenv("TIKTOK_CLIENT_KEY", "").strip(), os.getenv("TIKTOK_CLIENT_SECRET", "").strip()

    def missing(self, kind):
        return None if all(self.keys) else "tiktok_key"

    def link(self, state: str, callback: str) -> str:
        return "https://www.tiktok.com/v2/auth/authorize/?" + urlencode({
            "client_key": self.keys[0], "scope": self.SCOPES, "response_type": "code", "redirect_uri": callback, "state": state})

    async def _tokens(self, **fields) -> dict:
        client, secret = self.keys
        if not client or not secret:
            raise Problem("not_configured", 900)
        try:
            answer = await self.web.call("POST", self.API + "oauth/token/", data={"client_key": client, "client_secret": secret, **fields})
        except Refused as error:
            raise Problem("login_expired" if error.status < 500 else "unavailable") from None
        if not answer.get("access_token") or not answer.get("refresh_token") or not answer.get("open_id"):
            raise Problem("login_expired")
        return {"access": answer["access_token"], "refresh": answer["refresh_token"], "open_id": answer["open_id"], "scope": str(answer.get("scope") or ""),
                "until": int(time.time()) + int(answer.get("expires_in") or 3600) - 300}

    async def sign_in(self, code: str, callback: str) -> tuple[dict, dict]:
        """Exchange the code of a creator who agreed. Returns profile and tokens."""
        tokens = await self._tokens(grant_type="authorization_code", code=code, redirect_uri=callback)
        if "video.list" not in tokens["scope"].split(","):
            raise Problem("scope_missing")
        answer = await self._api(tokens["access"], "GET", "user/info/?fields=open_id,display_name,avatar_url")
        user = (answer.get("data") or {}).get("user") or {}
        return profile(self.key, tokens["open_id"], user.get("display_name") or "TikTok", user.get("display_name") or "TikTok",
                       "https://www.tiktok.com/", user.get("avatar_url") or ""), tokens

    async def _api(self, access: str, method: str, path: str, **options) -> dict:
        try:
            answer = await self.web.call(method, self.API + path, headers={"Authorization": "Bearer " + access}, **options)
        except Refused as error:
            raise Problem("login_expired" if error.status in (401, 403) or b"access_token_invalid" in error.body or b"scope_not_authorized" in error.body else error.code) from None
        code = (answer.get("error") or {}).get("code", "ok")
        if code != "ok":
            raise Problem("rate_limited" if code == "rate_limit_exceeded" else "login_expired" if code in ("access_token_invalid", "scope_not_authorized") else "unavailable", 600)
        return answer

    async def check(self, sources, seen):
        results = []
        for source in sources:
            try:
                tokens = await self.load(source["id"])
                if tokens is None:
                    raise Problem("login_expired", 6 * 3600)
                if tokens["until"] < time.time():
                    tokens = await self._tokens(grant_type="refresh_token", refresh_token=tokens["refresh"])
                    await self.save(source["id"], tokens)
                answer = await self._api(tokens["access"], "POST", "video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url",
                                         json={"max_count": 10})
            except Problem as error:
                results.append({"source": source, "error": error.code, "wait": error.wait})
                continue
            items = [{"kind": "video", "id": str(row["id"]), "title": (row.get("title") or row.get("video_description") or "")[:200], "category": "",
                      "url": str(row.get("share_url") or "").split("?")[0], "image": row.get("cover_image_url") or "", "at": row.get("create_time")}
                     for row in (answer.get("data") or {}).get("videos") or [] if str(row.get("share_url") or "").startswith("https://www.tiktok.com/")]
            page = re.match(r"https://www\.tiktok\.com/@[\w.]+", items[0]["url"]) if items else None
            results.append({"source": source, "items": items, "state": source["state"], "covered": ["video"], "first": not source["ready"],
                            "profile": {"url": page[0]} if page and page[0] != source["url"] else {}})
        return results

    async def revoke(self, tokens: dict) -> None:
        client, secret = self.keys
        await self.web.call("POST", self.API + "oauth/revoke/", data={"client_key": client, "client_secret": secret, "token": tokens["access"]})


PLATFORMS = (YouTube, Twitch, TikTok)
BY_KEY = {platform.key: platform for platform in PLATFORMS}


def kinds_of(platform: str) -> tuple[str, ...]:
    return BY_KEY[platform].kinds if platform in BY_KEY else ()
