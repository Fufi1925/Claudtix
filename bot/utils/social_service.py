"""Social notifications: one engine for every platform.

Checking and sending are two separate steps with the database in between.

* ``Engine.look`` runs only in the main bot. It asks the platforms, compares
  with what is stored and writes new events together with their deliveries.
* ``Engine.send`` runs in the bot that handles the server, which can be a
  custom bot. It picks up open deliveries, also after a restart.

Push messages only say "look now". The answer always comes from the platform
itself, so a repeated, late or forged message cannot create a notification.
"""
from __future__ import annotations

import asyncio
import io
import json
import logging
import random
import time
from typing import Any
from urllib.parse import urlsplit

import discord

from utils import bot_duties, community_cards as cards, guild_locale, guild_modules, links, social_platforms as platforms, social_store as store
from utils.custom_bots import WORKER
from utils.verification_tokens import decrypt_refresh_token as decrypt, encrypt_refresh_token as encrypt

log = logging.getLogger(__name__)
TOKENS = ("{creator.name}", "{creator.url}", "{media.title}", "{media.url}", "{media.category}", "{media.starts_at}", "{platform.name}", "{server.name}")
TEXT = {
    "de": {
        "youtube": {"video": ("{creator.name} hat ein neues Video", "**{media.title}**"), "short": ("{creator.name} hat ein neues Short", "**{media.title}**"),
                    "live": ("{creator.name} ist live", "**{media.title}**"), "upcoming": ("{creator.name} kündigt einen Livestream an", "**{media.title}**\nStart: {media.starts_at}"),
                    "premiere": ("{creator.name} zeigt eine Premiere", "**{media.title}**")},
        "twitch": {"live": ("{creator.name} ist live", "**{media.title}**\n{media.category}"), "offline": ("Der Stream von {creator.name} ist vorbei", "Danke fürs Zuschauen."),
                   "update": ("{creator.name} hat den Stream geändert", "**{media.title}**\n{media.category}"), "video": ("{creator.name} hat ein neues Video", "**{media.title}**"),
                   "clip": ("Neuer Clip von {creator.name}", "**{media.title}**")},
        "tiktok": {"video": ("{creator.name} hat ein neues TikTok", "{media.title}")},
    },
    "en": {
        "youtube": {"video": ("{creator.name} uploaded a new video", "**{media.title}**"), "short": ("{creator.name} uploaded a new Short", "**{media.title}**"),
                    "live": ("{creator.name} is live", "**{media.title}**"), "upcoming": ("{creator.name} announced a live stream", "**{media.title}**\nStarts: {media.starts_at}"),
                    "premiere": ("{creator.name} is premiering a video", "**{media.title}**")},
        "twitch": {"live": ("{creator.name} is live", "**{media.title}**\n{media.category}"), "offline": ("{creator.name} ended the stream", "Thanks for watching."),
                   "update": ("{creator.name} changed the stream", "**{media.title}**\n{media.category}"), "video": ("{creator.name} uploaded a new video", "**{media.title}**"),
                   "clip": ("New clip from {creator.name}", "**{media.title}**")},
        "tiktok": {"video": ("{creator.name} posted a new TikTok", "{media.title}")},
    },
}
WATCH = {"de": ("Ansehen", "Zum Kanal"), "en": ("Watch", "Open channel")}
RETRIES = (60, 300, 900, 3600)   # Seconds between attempts while Discord has trouble.
TOO_LATE = 6 * 3600
NONCE_WINDOW = 240               # As long as Discord recognises a repeated message.
SHOW_ERROR_AFTER = 3             # A single failed check is not worth a warning.
_HINTS = (0, 20, 60, 120)        # After a push message the platform itself can lag behind.
#: Problems the dashboard explains. Without an entry here the text is the last one.
ERRORS = {
    "not_found": ("Diesen Kanal gibt es nicht. Prüfe Name oder Link.", "This channel does not exist. Check the name or link."),
    "not_found_id": ("YouTube findet diesen Namen gerade nicht. Nutze den Link mit der Kanal-ID, sie beginnt mit UC.", "YouTube cannot find this name right now. Use the link with the channel ID, it starts with UC."),
    "not_configured": ("Diese Plattform ist auf CloudTIX noch nicht freigeschaltet.", "This platform is not enabled on CloudTIX yet."),
    "key_rejected": ("Die Plattform lehnt die Zugangsdaten von CloudTIX ab. Der Betreiber muss sie prüfen.", "The platform rejects CloudTIX’s credentials. The operator has to check them."),
    "rate_limited": ("Die Plattform begrenzt gerade die Abfragen. Es geht automatisch weiter.", "The platform is limiting requests right now. It continues automatically."),
    "login_expired": ("Die Freigabe des Creators ist abgelaufen. Erstelle einen neuen Link zum Verbinden.", "The creator’s permission expired. Create a new link to connect."),
    "scope_missing": ("Der Zugriff auf Videos wurde nicht erlaubt.", "Access to videos was not allowed."),
    "channel_gone": ("Der Kanal liefert nichts mehr. Vielleicht wurde er gelöscht.", "The channel no longer delivers anything. It may have been deleted."),
    "unavailable": ("Die Plattform antwortet gerade nicht. CloudTIX versucht es weiter.", "The platform is not responding right now. CloudTIX keeps trying."),
}


def explain(code: str) -> tuple[str, str]:
    return ERRORS.get(code, ERRORS["unavailable"])


def defaults(guild_id: int, platform: str) -> dict[str, dict[str, str]]:
    return {kind: {"title": title, "message": text} for kind, (title, text) in TEXT[guild_locale.language(guild_id)][platform].items()}


def callback(platform: str) -> str:
    """The website takes push messages and passes them on, the bot itself is not public."""
    site = links.dashboard_url()
    return f"{site}/api/social/{platform}" if site.startswith("https://") else ""


# ── The message ─────────────────────────────────────────────────────


def values(guild, source: dict, item: dict) -> dict[str, str]:
    safe = discord.utils.escape_markdown
    return {"{creator.name}": safe(source["title"] or source["handle"]), "{creator.url}": source["url"], "{creator.avatar}": source["avatar"],
            "{media.title}": safe(item.get("title") or "")[:300], "{media.url}": item.get("url") or source["url"], "{media.category}": safe(item.get("category") or ""),
            "{media.image}": item.get("image") or "", "{media.starts_at}": f"<t:{int(item['starts'])}:F>" if item.get("starts") else "–",
            "{platform.name}": platforms.BY_KEY[source["platform"]].name, "{server.name}": safe(guild.name),
            "{server.icon}": str(guild.icon.url) if getattr(guild, "icon", None) else ""}


def _buttons(config: dict, kind: str, found: dict[str, str], language: str) -> list[discord.ui.Button]:
    chosen = config["card"]["buttons"]
    if chosen is None:
        chosen = [{"label": WATCH[language][kind == "offline"], "url": "{media.url}"}]
    rows = [(cards.fill(button["label"], found)[:80], cards.fill(button["url"], found)) for button in chosen]
    return [discord.ui.Button(label=label or "CloudTIX", url=url) for label, url in rows if url.startswith("https://") and len(url) <= 512]


async def _picture(web: platforms.Web, source: dict, item: dict) -> tuple[dict, discord.File | None]:
    """TikTok covers stop working after a few hours, so the message brings its own copy."""
    url = item.get("image") or ""
    host = urlsplit(url).hostname or ""
    if source["platform"] != "tiktok" or not url.startswith("https://"):
        return item, None
    if web is None or not host.endswith((".tiktokcdn.com", ".tiktokcdn-us.com", ".tiktokcdn-eu.com")):
        return {**item, "image": ""}, None
    try:
        session = web.session
        async with web.slots, session.get(url, allow_redirects=False) as answer:
            data = await answer.content.read(platforms.MAX_BYTES + 1)
            if answer.status != 200 or len(data) > platforms.MAX_BYTES or not answer.headers.get("Content-Type", "").startswith("image/"):
                raise ValueError("no picture")
    except Exception:
        return {**item, "image": ""}, None
    return {**item, "image": "attachment://cover.jpg"}, discord.File(io.BytesIO(data), filename="cover.jpg")


async def post(guild, channel, source: dict, config: dict, item: dict, *, notify=True, nonce: str | None = None, web=None):
    """Send one notification. The wording belongs to the server and is never translated."""
    from utils import dm_i18n, message_style
    event, language = config["events"][item["kind"]], guild_locale.language(guild.id)
    item, file = await _picture(web, source, item)
    if file and not channel.permissions_for(guild.me).attach_files:
        file.close()
        item, file = {**item, "image": ""}, None
    found = values(guild, source, item)
    card = {**config["card"], "title": event["title"], "message": event["message"]}
    buttons = _buttons(config, item["kind"], found, language)
    view, allowed = cards.build(card, defaults(guild.id, source["platform"])[item["kind"]], found, None, None, notify=notify, buttons=buttons)
    options: dict[str, Any] = {"file": file} if file else {}
    if card["autodel"]:
        options["delete_after"] = card["autodel"]
    if nonce:
        options["nonce"] = nonce
    try:
        with message_style.own_design():
            return await channel.send(view=dm_i18n.preserve(view), allowed_mentions=allowed, **options)
    finally:
        if file:
            file.close()


def example(source: dict, kind: str, language: str) -> dict:
    """Clearly an example, with the real creator and links."""
    title = {"de": "Beispiel: So sieht die Meldung aus", "en": "Example: this is how the message looks"}[language]
    return {"kind": kind, "id": "test", "title": title, "category": {"de": "Beispielkategorie", "en": "Example category"}[language] if source["platform"] == "twitch" else "",
            "url": source["url"], "image": source["avatar"], "starts": int(time.time()) + 86400, "at": int(time.time())}


# ── The engine ──────────────────────────────────────────────────────


class Engine:
    def __init__(self, bot):
        self.bot = bot
        self.web = platforms.Web()
        self.platforms = {cls.key: cls(self.web) for cls in platforms.PLATFORMS}
        self.platforms["tiktok"].load, self.platforms["tiktok"].save = self._tokens, self._keep_tokens
        self.due: dict[int, float] = {}
        self.failures: dict[int, int] = {}
        self.paused: dict[str, float] = {}
        self.pushed_at: dict[str, float] = {}
        self.push_round = 0.0
        self.sources: tuple[float, list[dict]] = (0.0, [])
        self.wake = asyncio.Event()
        self.looking, self.sending = asyncio.Lock(), asyncio.Lock()
        self.clock = time.monotonic

    async def close(self) -> None:
        await self.web.close()

    @staticmethod
    async def _tokens(source_id: int) -> dict | None:
        row = await asyncio.to_thread(store.credential, source_id)
        try:
            return json.loads(decrypt(row[0]) or "null") if row else None
        except ValueError:
            return None

    @staticmethod
    async def _keep_tokens(source_id: int, tokens: dict) -> None:
        await asyncio.to_thread(store.save_credential, source_id, encrypt(json.dumps(tokens)), tokens["until"])

    # ── looking ─────────────────────────────────────────────────────

    def _allowed(self, guild_id: int) -> bool:
        # A custom bot knows the switch of its own server and checks it before sending.
        if not bot_duties.responsible(guild_id, self.bot.user.id):
            return True
        return guild_modules.is_enabled(guild_id, "notify") and self.bot.get_guild(guild_id) is not None

    def soon(self, source_ids, delays=(0,)) -> None:
        """Look at these creators now, and again a little later."""
        now, self.sources = self.clock(), (0.0, [])
        for source_id in source_ids:
            self.due[source_id] = min(self.due.get(source_id, now), now + delays[0])
        for delay in delays[1:]:
            asyncio.get_running_loop().call_later(delay, self.soon, list(source_ids))
        self.wake.set()

    async def look(self) -> int:
        """Ask for every creator whose turn it is. Returns the number of new messages."""
        async with self.looking:
            now, created = self.clock(), 0
            if now >= self.sources[0]:
                # Servers with their own bot add creators in another process, a minute is soon enough.
                self.sources = now + 60, await asyncio.to_thread(store.sources, platforms.kinds_of)
            sources = self.sources[1]
            known = {source["id"] for source in sources}
            for table in (self.due, self.failures):
                for source_id in set(table) - known:
                    del table[source_id]
            for key, platform in self.platforms.items():
                if self.paused.get(key, 0) > now:
                    continue
                turn = []
                for source in sources:
                    if source["platform"] != key or not any(map(self._allowed, source["guilds"])):
                        continue
                    # After a start everybody is due, spread over half a minute.
                    if source["id"] not in self.due:
                        self.due[source["id"]] = now + (random.uniform(0, 30) if source["ready"] else 0)
                    if self.due[source["id"]] <= now:
                        turn.append(source)
                if turn:
                    created += await self._ask(key, platform, turn)
            return created

    async def _ask(self, key: str, platform, turn: list[dict]) -> int:
        try:
            seen = await asyncio.to_thread(store.seen, [source["id"] for source in turn])
            results = await platform.check(turn, seen)
        except platforms.Problem as problem:
            if problem.wait:
                self.paused[key] = self.clock() + problem.wait
            results = [{"source": source, "error": problem.code, "wait": problem.wait} for source in turn]
        except Exception:
            log.exception("Social check failed for %s", key)
            results = [{"source": source, "error": "unavailable", "wait": 0} for source in turn]
        now, save = self.clock(), []
        for result in results:
            source = result["source"]
            if result.get("error"):
                count = self.failures[source["id"]] = self.failures.get(source["id"], 0) + 1
                self.due[source["id"]] = now + max(result.get("wait") or 0, min(3600, platform.every * 2 ** min(count, 6)) * random.uniform(0.9, 1.1))
                if count >= SHOW_ERROR_AFTER and source["error"] != result["error"] or result["error"] == "login_expired" != source["error"]:
                    save.append(result)
                continue
            self.failures.pop(source["id"], None)
            every = platform.every_with_push if source["push_until"] > time.time() else platform.every
            self.due[source["id"]] = now + (result.get("soon") or every * random.uniform(0.95, 1.05))
            known = set(source["state"].get("kinds") or ())
            for item in result["items"]:
                # The first time an event is looked at, what exists already is not news.
                if item["kind"] not in known and source["ready"] and source["state"].get("kinds") is not None:
                    item["quiet"] = True
            result["items"] = [item for item in result["items"] if (item["kind"], item["id"]) not in seen[source["id"]]]
            result["state"] = {**result["state"], "kinds": sorted(known | set(result["covered"]))}
            profile = {name: value for name, value in (result.get("profile") or {}).items() if value and value != source[name]}
            result["profile"] = profile
            if result["items"] or result["state"] != source["state"] or profile or source["error"] or not source["ready"]:
                save.append(result)
        # Nothing new means nothing to write.
        created = await asyncio.to_thread(store.record, save, platforms.kinds_of, allowed=self._allowed) if save else 0
        if save:
            self.sources = (0.0, [])
        if created:
            self.wake.set()
        return created

    async def renew_push(self) -> None:
        """Keep the push subscriptions alive. Everything also works without them."""
        if self.clock() < self.push_round:
            return
        self.push_round = self.clock() + 600
        sources = await asyncio.to_thread(store.sources, platforms.kinds_of)
        for key, platform in self.platforms.items():
            address, mine = callback(key), [source for source in sources if source["platform"] == key]
            if not address or not mine or not platform.ready() or self.paused.get(key, 0) > self.clock():
                continue
            ending = [source for source in mine if source["push_until"] < time.time() + 2 * 86400] if key == "youtube" else mine
            # A hub that does not answer is asked again after hours, not every round.
            if not ending or self.clock() < self.pushed_at.get(key, 0):
                continue
            self.pushed_at[key] = self.clock() + 6 * 3600
            try:
                covered = await platform.subscribe(ending, address)
                for until in set(covered.values()):
                    await asyncio.to_thread(store.set_push, [source_id for source_id, value in covered.items() if value == until], until)
            except platforms.Problem as problem:
                log.info("Push for %s is not available (%s)", key, problem.code)

    # ── sending ─────────────────────────────────────────────────────

    async def send(self) -> int:
        """Deliver what is open for the servers this bot handles."""
        async with self.sending:
            rows = await asyncio.to_thread(store.open_deliveries)
            mine = [row for row in rows if bot_duties.responsible(row["guild_id"], self.bot.user.id)]
            if not mine:
                return 0
            claimed = await asyncio.to_thread(store.claim, [row["id"] for row in mine])
            sent = 0
            for row in mine:
                if row["id"] in claimed:
                    result = await self._deliver(row)
                    await asyncio.to_thread(store.finish, [{"id": row["id"], **result}])
                    sent += result["status"] == "sent"
            return sent

    async def _deliver(self, row: dict) -> dict:
        now, failed = int(time.time()), lambda code: {"status": "failed", "error": code}
        if row["status"] == "sending" and now - row["updated_at"] > NONCE_WINDOW:
            # The bot stopped while sending. Silence is better than a second ping.
            return failed("interrupted")
        if now - row["created_at"] > TOO_LATE:
            return failed(row["error"] or "too_late")
        guild = self.bot.get_guild(row["guild_id"])
        if guild is None or guild.unavailable:
            return {"status": "pending", "next_try": now + 300, "error": "server_missing"}
        if not guild_modules.is_enabled(guild.id, "notify"):
            return {"status": "skipped", "error": "module_off"}
        sub = await asyncio.to_thread(store.get_sub, guild.id, row["sub_id"], platforms.kinds_of)
        if sub is None or not sub["enabled"]:
            return {"status": "skipped", "error": "off"}
        target = int(sub["config"]["events"][row["kind"]]["channel"] or sub["channel_id"])
        problem = cards.channel_problem(guild, target)
        if problem:
            return {**failed(problem), "channel_id": target}
        try:
            message = await post(guild, guild.get_channel(target), sub["source"], sub["config"], row["payload"], nonce=f"ct-social-{row['id']}", web=self.web)
            return {"status": "sent", "message_id": message.id, "channel_id": target}
        except (discord.Forbidden, discord.NotFound) as error:
            return {**failed(cards.error_code(error)), "channel_id": target}
        except (discord.HTTPException, OSError, asyncio.TimeoutError) as error:
            if isinstance(error, discord.HTTPException) and 400 <= error.status < 500 and error.status != 429 or row["attempts"] >= len(RETRIES):
                return {**failed("discord"), "channel_id": target}
            return {"status": "pending", "error": "discord", "next_try": now + RETRIES[row["attempts"]], "channel_id": target}
        except Exception:
            log.exception("Social message %s failed", row["id"])
            return {**failed("internal"), "channel_id": target}

    async def run(self) -> None:
        """One loop for everything. A custom bot only sends."""
        while True:
            try:
                if not WORKER:
                    await self.renew_push()
                    await self.look()
                await self.send()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("Social round failed")
            self.wake.clear()
            try:
                await asyncio.wait_for(self.wake.wait(), 30)
                await asyncio.sleep(1)
            except asyncio.TimeoutError:
                pass

    # ── push messages ───────────────────────────────────────────────

    async def push(self, key: str, method: str, query: dict, headers: dict, body: bytes) -> tuple[int, str]:
        """What the website passes on. Returns the status and text for the platform."""
        platform = self.platforms.get(key)
        if key == "youtube" and method == "GET":
            asked = platform.challenge(query)
            source = await asyncio.to_thread(store.source_by, key, asked[1]) if asked else None
            if not asked or (asked[0] == "subscribe") != bool(source) or asked[0] not in ("subscribe", "unsubscribe"):
                return 404, ""
            if source:
                await asyncio.to_thread(store.set_push, [source["id"]], int(time.time()) + asked[2])
            return 200, query.get("hub.challenge", "")[:500]
        if key not in ("youtube", "twitch") or method != "POST":
            return 404, ""
        if not platform.verify(headers, body):
            # WebSub wants a success answer and no processing, Twitch a refusal.
            return (200, "") if key == "youtube" else (403, "")
        try:
            challenge, creators = (None, platform.received(body)) if key == "youtube" else platform.received(headers, body)
        except (ValueError, AttributeError):
            return 400, ""
        if challenge is not None:
            return 200, challenge
        found = [await asyncio.to_thread(store.source_by, key, creator) for creator in dict.fromkeys(creators)]
        if any(found):
            self.soon([source["id"] for source in found if source], _HINTS)
        return 204 if key == "twitch" else 200, ""


# ── For dashboard, commands and connected AIs ───────────────────────


def engine(bot) -> Engine | None:
    return getattr(bot.get_cog("NotifCommands"), "engine", None)


def need_engine(bot) -> Engine:
    found = engine(bot)
    if found is None:
        raise store.SocialError("Der Bot startet gerade. Versuche es gleich noch einmal.", "The bot is starting. Try again in a moment.", "starting")
    return found


async def find(bot, platform: str, typed: str) -> dict:
    """The creator behind a name or link."""
    worker = need_engine(bot)
    found = worker.platforms.get(platform)
    if found is None or found.connect != "name":
        raise store.SocialError("Diese Plattform lässt sich nicht über einen Namen verbinden.", "This platform cannot be connected by name.")
    if not typed.strip() or len(typed) > 300:
        raise store.SocialError("Gib einen Namen oder Link ein.", "Enter a name or link.")
    if not found.ready():
        raise store.SocialError(*explain("not_configured"), "not_configured")
    try:
        return await found.resolve(typed)
    except platforms.Problem as problem:
        raise store.SocialError(*explain("unavailable" if problem.code == "refused" else problem.code), problem.code) from None


def starting_events(platform) -> dict[str, dict]:
    """What most servers want: new videos and live streams."""
    return {"events": {kind: {"on": True} for kind in ("video", "short", "live") if kind in platform.kinds and platform.missing(kind) is None
                       and not (platform.key == "twitch" and kind == "video")}}


async def add(bot, guild, platform: str, typed: str, channel_id: int, patch: dict | None = None) -> tuple[dict, bool]:
    found = await find(bot, platform, typed)
    worker = need_engine(bot)
    known = await asyncio.to_thread(store.subs, guild.id, platforms.kinds_of)
    exists = any(sub["source"]["platform"] == platform and sub["source"]["external_id"] == found["external_id"] for sub in known)
    patch = dict(patch or {})
    if not exists:
        events = starting_events(worker.platforms[platform])["events"]
        patch["events"] = {**events, **{kind: {**events.get(kind, {}), **event} for kind, event in (patch.get("events") or {}).items() if isinstance(event, dict)}}
    sub_id, new = await asyncio.to_thread(store.follow, guild.id, found, channel_id, patch, platforms.kinds_of(platform))
    sub = await asyncio.to_thread(store.get_sub, guild.id, sub_id, platforms.kinds_of)
    worker.soon([sub["source_id"]])
    worker.pushed_at.pop(platform, None)
    worker.push_round = 0.0
    return sub, new


async def remove(bot, guild_id: int, sub_id: int) -> dict | None:
    gone = await asyncio.to_thread(store.unfollow, guild_id, sub_id)
    worker = engine(bot)
    if gone and gone["last"] and worker:
        asyncio.create_task(_release(worker, gone))
    return gone


async def _release(worker: Engine, gone: dict) -> None:
    """Nobody follows this creator any more: end push and give the access back."""
    platform = worker.platforms.get(gone["platform"])
    try:
        if gone["platform"] == "youtube" and callback("youtube"):
            await platform.unsubscribe(gone, callback("youtube"))
        elif gone["platform"] == "tiktok" and gone["secret"]:
            await platform.revoke(json.loads(decrypt(gone["secret"]) or "{}"))
    except Exception as error:
        log.info("Releasing %s was not confirmed (%s)", gone["platform"], type(error).__name__)


async def connect_link(bot, guild, actor: str, channel_id: int) -> dict:
    """A link for the TikTok creator. It works once, for 24 hours."""
    platform = need_engine(bot).platforms["tiktok"]
    if not platform.ready() or not callback("tiktok"):
        raise store.SocialError(*explain("not_configured"), "not_configured")
    state, expires = await asyncio.to_thread(store.new_link, guild.id, actor, channel_id)
    return {"url": platform.link(state, callback("tiktok")), "expires_at": expires}


async def connected(bot, state: str, code: str) -> dict:
    """The creator agreed at TikTok. Runs in the main bot, the server may belong to a custom bot."""
    worker = need_engine(bot)
    link = await asyncio.to_thread(store.take_link, state)
    if link is None:
        raise store.SocialError("Dieser Link ist abgelaufen oder wurde schon benutzt.", "This link expired or was already used.", "link_expired")
    platform = worker.platforms["tiktok"]
    try:
        found, tokens = await platform.sign_in(code, callback("tiktok"))
    except platforms.Problem as problem:
        raise store.SocialError(*explain(problem.code), problem.code) from None
    secret = encrypt(json.dumps(tokens)), tokens["until"]
    sub_id, _ = await asyncio.to_thread(store.follow, link["guild_id"], found, link["channel_id"], starting_events(platform), platform.kinds, secret=secret)
    sub = await asyncio.to_thread(store.get_sub, link["guild_id"], sub_id, platforms.kinds_of)
    worker.soon([sub["source_id"]])
    return {"creator": found["title"], "guild_id": str(link["guild_id"])}


async def send_test(bot, guild, sub: dict, patch: dict, kind: str) -> tuple[str, str | None, Any]:
    """The real message with unsaved changes. Notifies nobody."""
    kinds = platforms.kinds_of(sub["source"]["platform"])
    if kind not in kinds:
        raise store.SocialError("Dieses Ereignis gibt es auf der Plattform nicht.", "This event does not exist on the platform.")
    config = store.merge_config(sub["config"], patch, kinds)
    channel = config["events"][kind]["channel"] or patch.get("channel_id") or sub["channel_id"]
    problem = cards.channel_problem(guild, channel) if str(channel).isdigit() else "channel_missing"
    if problem:
        return "failed", problem, None
    try:
        message = await post(guild, guild.get_channel(int(channel)), sub["source"], config, example(sub["source"], kind, guild_locale.language(guild.id)), notify=False)
        return "sent", None, message
    except Exception as failure:
        log.warning("Social test failed in server %s (%s)", guild.id, type(failure).__name__)
        return "failed", cards.error_code(failure), None


def describe(guild, sub: dict, platform) -> dict[str, Any]:
    """One entry as dashboard and connected AIs see it."""
    source, config = sub["source"], sub["config"]
    targets = {str(sub["channel_id"])} | {event["channel"] for event in config["events"].values() if event["on"] and event["channel"]}

    def channel(channel_id):
        found = guild.get_channel(int(channel_id))
        return {"id": str(channel_id), "name": found.name if found else None, "problem": cards.channel_problem(guild, channel_id)}
    role = config["card"]["ping_role"]
    return {
        "id": str(sub["id"]), "platform": source["platform"], "name": source["title"], "handle": source["handle"], "url": source["url"],
        "avatar": source["avatar"] or None, "enabled": sub["enabled"], "channel_id": str(sub["channel_id"]),
        "channels": [channel(target) for target in sorted(targets, key=lambda target: target != str(sub["channel_id"]))],
        "events": config["events"], "card": config["card"], "include": config["include"], "exclude": config["exclude"], "cooldown": config["cooldown"],
        "error": source["error"], "error_at": source["error_at"], "waiting": not source["ready"] and not source["error"],
        "ping_problem": cards.role_problem(guild, role) if role else None,
        # Chosen, but this installation cannot deliver it.
        "unavailable": [kind for kind, event in config["events"].items() if event["on"] and platform and platform.missing(kind)],
    }


async def overview(bot, guild) -> dict[str, Any]:
    """Everything the dashboard shows. Only what really happened."""
    subs, past = await asyncio.gather(asyncio.to_thread(store.subs, guild.id, platforms.kinds_of), asyncio.to_thread(store.history, guild.id))
    worker = engine(bot)
    known = worker.platforms if worker else {cls.key: cls(None) for cls in platforms.PLATFORMS}

    def event(row):
        channel = guild.get_channel(row["channel_id"]) if row["channel_id"] else None
        return {"id": str(row["id"]), "sub_id": str(row["sub_id"]), "platform": row["platform"], "creator": row["creator"], "avatar": row["avatar"] or None, "kind": row["kind"],
                "title": row["payload"].get("title") or "", "url": row["payload"].get("url") or "", "status": "open" if row["status"] in ("pending", "sending") else row["status"],
                "error": row["error"], "at": row["created_at"], "channel_name": channel.name if channel else None,
                "message_url": f"https://discord.com/channels/{guild.id}/{row['channel_id']}/{row['message_id']}" if row["message_id"] else None}
    return {
        "version": 2, "guild_id": str(guild.id), "server": guild.name, "language": guild_locale.language(guild.id),
        "platforms": [{"key": platform.key, "name": platform.name, "connect": platform.connect, "ready": platform.ready(),
                       "events": [{"key": kind, "missing": platform.missing(kind)} for kind in platform.kinds]
                       + [{"key": kind, "missing": reason} for kind, reason in platform.never.items()]} for platform in known.values()],
        "creators": [describe(guild, sub, known.get(sub["source"]["platform"])) for sub in subs],
        "defaults": {key: defaults(guild.id, key) for key in known}, "default_buttons": {"watch": WATCH[guild_locale.language(guild.id)][0], "channel": WATCH[guild_locale.language(guild.id)][1]},
        "tokens": list(TOKENS), "max": store.MAX_PER_GUILD, "max_buttons": store.MAX_BUTTONS,
        "stats": {key: past[key] for key in ("sent", "failed", "skipped")}, "events": [event(row) for row in past["events"]], "history_days": store.HISTORY_DAYS,
    }
