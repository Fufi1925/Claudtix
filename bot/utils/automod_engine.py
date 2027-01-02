"""AutoMod at work: one look at a message, at most one consequence.

All rules are checked together. If several match, the strictest one decides and
the log names all of them. Whatever the same person sends in the next seconds is
removed quietly and counted, instead of punished and reported again.
"""
from __future__ import annotations

import asyncio
from collections import OrderedDict, deque
from dataclasses import dataclass, field
from datetime import timedelta
from functools import lru_cache
import hashlib
import logging
import re
import time
from typing import Any
from urllib.parse import urlsplit

import discord

from utils import automod_store as store, bot_duties, guild_modules, guild_owner
from utils.links import guild_dashboard_url
from utils.moderation_notices import notice_context, notify
from utils.protection_cards import NO_PINGS, card, link, name_of, tr

log = logging.getLogger(__name__)

LINK = re.compile(r"(?:https?://|www\.)[^\s<>]+", re.I)
INVITE = re.compile(r"(?:discord\.(?:gg|io|me|li)|discord(?:app)?\.com/invite)/([\w-]+)", re.I)
# Mostly music, pictures and Discord itself, hardly ever an advertiser.
KNOWN_HOSTS = ("discord.com", "discord.gg", "discordapp.com", "discordapp.net", "spotify.com", "tenor.com", "giphy.com", "gfycat.com")
CUSTOM_EMOJI = re.compile(r"<a?:\w+:\d+>")
_SYMBOL = "[\u2600-\u26ff\u2700-\u27bf\u2b00-\u2bff\U0001f300-\U0001faff]"
# A family or a flag is one emoji, although it consists of several characters.
EMOJI = re.compile(rf"[\U0001f1e6-\U0001f1ff]{{2}}|{_SYMBOL}[\ufe0f\U0001f3fb-\U0001f3ff]*(?:\u200d{_SYMBOL}[\ufe0f\U0001f3fb-\U0001f3ff]*)*|[0-9#*]\ufe0f?\u20e3")
MIN_CAPS = 45
SETTLE, LONGEST = 2.5, 15.0       # one log entry after the burst
COOLING = 8.0                     # Discord needs a moment until a timeout takes effect
NOTICE_PAUSE, NOTICE_SECONDS = 10.0, 12
MAX_TRACKED, MAX_MEMBERS = 40, 20000
RESULTS = {
    "log": ("Nur protokolliert", "Only logged"), "delete": ("Nachricht gelöscht", "Message deleted"), "warn": ("Verwarnt", "Warned"),
    "mute": ("Timeout", "Timed out"), "kick": ("Vom Server entfernt", "Removed from the server"), "ban": ("Gebannt", "Banned"),
}
FAILURES = {
    "rank": ("Die Person steht nicht unter der Bot-Rolle", "The person is not below the bot role"),
    "permission": ("Dem Bot fehlt das Recht dafür", "The bot lacks the permission"),
    "refused": ("Discord hat die Maßnahme verweigert", "Discord refused the action"),
}
NEEDED = {"mute": "moderate_members", "kick": "kick_members", "ban": "ban_members"}


@lru_cache(maxsize=512)
def word_pattern(words: tuple[str, ...], whole: bool) -> re.Pattern:
    """Plain words, never expressions of the server: a search cannot hang."""
    body = "|".join(re.escape(word).replace(r"\ ", r"\s+") for word in sorted(words, key=len, reverse=True))
    return re.compile(rf"(?<!\w)(?:{body})(?!\w)" if whole else body)


def foreign_links(content: str, allowed: list[str]) -> int:
    """The real host counts. "evil.example/?x=spotify.com" is not Spotify."""
    count = 0
    for found in LINK.findall(content):
        try:
            host = (urlsplit(found if "://" in found else "https://" + found).hostname or "").rstrip(".")
            host = host.encode("idna").decode()
        except (ValueError, UnicodeError):
            host = ""
        if not any(host == known or host.endswith("." + known) for known in (*KNOWN_HOSTS, *allowed)):
            count += 1
    return count


def emojis(content: str) -> int:
    plain, custom = CUSTOM_EMOJI.subn("", content)
    return custom + len(EMOJI.findall(plain))


def shouting(content: str) -> float:
    """Share of capital letters. Names of emojis and links are not words."""
    text = LINK.sub("", CUSTOM_EMOJI.sub("", content))
    letters = [char for char in text if char.isalpha() and char.lower() != char.upper()]
    return 100 * sum(char.isupper() for char in letters) / len(letters) if len(text) >= MIN_CAPS and letters else 0


def mentioned(message) -> int:
    """People and roles, each once. The person who is answered does not count."""
    answered = getattr(getattr(message.reference, "resolved", None), "author", None) if message.reference else None
    people = {user.id for user in message.mentions} - {message.author.id, getattr(answered, "id", 0)}
    return len(people | {role.id for role in message.role_mentions}) + bool(message.mention_everyone)


@dataclass
class Case:
    """Everything one person triggered in a row."""
    message: Any
    member: Any
    action: str
    rules: list[str]
    started: float
    last: float
    messages: int = 1
    result: str = "done"
    settings: dict[str, Any] = field(default_factory=dict)


class Engine:
    def __init__(self, bot):
        self.bot = bot
        self.seen: OrderedDict[tuple[int, int], deque] = OrderedDict()
        self.cases: dict[tuple[int, int], Case] = {}
        self.tasks: set[asyncio.Task] = set()
        self.invites: OrderedDict[str, int | None] = OrderedDict()
        self.notices: dict[int, float] = {}
        self.settle = SETTLE

    async def settings(self, guild) -> dict[str, Any] | None:
        if not guild_modules.is_enabled(guild.id, "automod") or not bot_duties.responsible(guild.id, getattr(self.bot.user, "id", None)):
            return None
        settings = store.cached(guild.id) or await asyncio.to_thread(store.load, guild.id)
        return settings if settings["enabled"] else None

    @staticmethod
    def exempt(message, settings: dict[str, Any]) -> bool:
        member, channel = message.author, message.channel
        rights = getattr(member, "guild_permissions", None)
        if guild_owner.is_owner(message.guild, member.id) or settings["protect_staff"] and rights and (rights.administrator or rights.manage_messages):
            return True
        # A thread belongs to its channel, and a channel to its category.
        places = {channel.id, getattr(channel, "parent_id", None), getattr(channel, "category_id", None)}
        return bool(places & set(settings["ignored_channels"])) or any(role.id in settings["ignored_roles"] for role in getattr(member, "roles", ()))

    async def message(self, message, *, edited: bool = False) -> None:
        if message.guild is None or message.author.bot or message.webhook_id or message.is_system():
            return
        settings = await self.settings(message.guild)
        if settings is None or self.exempt(message, settings):
            return
        key, now = (message.guild.id, message.author.id), time.monotonic()
        running = self.cases.get(key)
        if running and not edited and self._still_flooding(running, now):
            running.last, running.messages = now, running.messages + 1
            await self._remove([message])
            return
        rules = [] if edited else self._repeated(key, message, settings, now)
        together = [item for rule in rules for item in self._tracked(key, rule, settings, now)]
        rules += await self._content(message, settings)
        if not rules or await self._handled_elsewhere(message):
            return
        running = self.cases.get(key)
        if running and now - running.last < COOLING and running.action != "log":
            running.last, running.messages = now, running.messages + 1
            running.rules += [rule for rule in rules if rule not in running.rules]
            await self._remove([message])
            return
        found = [(rule, settings["rules"].get(rule) or next(item for item in settings["words"] if item["id"] == rule)) for rule in rules]
        strictest, chosen = max(found, key=lambda item: (store.ACTIONS.index(item[1]["punishment"]), item[1]["duration"]))
        action = chosen["punishment"]
        unique = {item.id: item for item in (*together, message)}
        case = Case(message, message.author, action, [strictest, *(rule for rule, _ in found if rule != strictest)], now, now, len(unique), settings=settings)
        self.cases[key] = case
        self.seen.pop(key, None)
        task = asyncio.create_task(self._close(key, case), name=f"automod-{key[0]}-{key[1]}")
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)
        if action == "log":
            return
        await self._remove(list(unique.values()))
        case.result = await self._punish(message, action, chosen["duration"], self.names(settings, case.rules, None)[0])
        case.last = time.monotonic()
        await self._notice(case)

    def _still_flooding(self, case: Case, now: float) -> bool:
        """The rest of a burst that was already on its way when the timeout came."""
        patience = COOLING if case.action in NEEDED else self.settle
        return case.action != "log" and bool({"spam", "duplicates"} & set(case.rules)) and now - case.last < patience

    # ── finding something ───────────────────────────────────────────

    def _repeated(self, key, message, settings, now: float) -> list[str]:
        """Rules about several messages. Counted per server, never across servers."""
        if not any(store.active(settings, rule) for rule in ("spam", "duplicates")):
            return []
        text = " ".join(message.content.split()).casefold()
        files = ",".join(f"{item.filename}:{item.size}" for item in message.attachments)
        # Only a fingerprint stays in memory, for two minutes at most.
        mark = hashlib.blake2s(f"{text}|{files}".encode(), digest_size=8).digest() if len(text) >= 5 or files else None
        entries = self.seen.setdefault(key, deque(maxlen=MAX_TRACKED))
        self.seen.move_to_end(key)
        entries.append((now, mark, message))
        while entries and now - entries[0][0] > 120:
            entries.popleft()
        while self.seen and (len(self.seen) > MAX_MEMBERS or not next(iter(self.seen.values())) or now - next(iter(self.seen.values()))[-1][0] > 120):
            self.seen.popitem(last=False)
        return [rule for rule, more in (("spam", 1), ("duplicates", 0))
                if store.active(settings, rule) and len(self._tracked(key, rule, settings, now)) >= settings["rules"][rule]["threshold"] + more]

    def _tracked(self, key, rule: str, settings, now: float) -> list:
        entries, window = self.seen.get(key) or (), settings["rules"][rule]["window"]
        latest = entries[-1][1] if entries else None
        if rule == "duplicates" and latest is None:
            return []
        return [message for at, mark, message in entries if now - at <= window and (rule == "spam" or mark == latest)]

    async def _content(self, message, settings) -> list[str]:
        content, rules = message.content or "", settings["rules"]
        on = lambda rule: store.active(settings, rule)
        found = []
        if on("mentions") and mentioned(message) >= rules["mentions"]["threshold"] and not await self._antinuke(message):
            found.append("mentions")
        # Forwarded messages carry their text separately.
        content = "\n".join([content, *(item.content or "" for item in getattr(message, "message_snapshots", ()))]).strip()
        if not content:
            return found
        if on("invites"):
            codes = list(dict.fromkeys(INVITE.findall(content)))
            if len(codes) >= rules["invites"]["threshold"] and await self._foreign(message.guild, codes) >= rules["invites"]["threshold"]:
                found.append("invites")
        if on("links") and foreign_links(content, settings["allowed_domains"]) >= rules["links"]["threshold"]:
            found.append("links")
        if on("emoji") and emojis(content) > rules["emoji"]["threshold"]:
            found.append("emoji")
        if on("caps") and shouting(content) > rules["caps"]["threshold"]:
            found.append("caps")
        folded = content.casefold()
        found += [rule["id"] for rule in settings["words"] if rule["enabled"] and word_pattern(tuple(rule["words"]), rule["whole"]).search(folded)]
        return found

    async def _foreign(self, guild, codes: list[str]) -> int:
        """Invites to other servers. One that cannot be checked counts as foreign."""
        async def other(code: str) -> bool:
            if code == getattr(guild, "vanity_url_code", None):
                return False
            if code not in self.invites:
                try:
                    invite = await asyncio.wait_for(self.bot.fetch_invite(code, with_counts=False), 3)
                    self.invites[code] = getattr(invite.guild, "id", None)
                except Exception as error:
                    log.info("AutoMod could not check an invite (%s)", type(error).__name__)
                    return True
                while len(self.invites) > 1000:
                    self.invites.popitem(last=False)
            return self.invites[code] != guild.id
        return sum(await asyncio.gather(*(other(code) for code in codes[:10])))

    async def _antinuke(self, message) -> bool:
        from utils import antinuke_engine
        guard = antinuke_engine.engine(self.bot)
        return bool(guard and await guard.covers(message))

    async def _handled_elsewhere(self, message) -> bool:
        """The honeypot deals with its own channel. Two punishments for one message help nobody."""
        cog = self.bot.get_cog("Honeypot")
        if cog is None or not guild_modules.is_enabled(message.guild.id, "honeypot"):
            return False
        from utils import honeypot
        try:
            return await honeypot.bait_channel(await cog._db(), message.guild.id) == message.channel.id
        except Exception:
            log.warning("AutoMod could not ask the honeypot of %s", message.guild.id)
            return False

    # ── consequences ────────────────────────────────────────────────

    @staticmethod
    async def _remove(messages: list) -> None:
        places: dict[int, list] = {}
        for message in messages:
            places.setdefault(message.channel.id, []).append(message)
        for group in places.values():
            try:
                if len(group) == 1:
                    await group[0].delete()
                else:
                    await group[0].channel.delete_messages(group)
            except (discord.HTTPException, discord.ClientException, AttributeError):
                continue  # Already gone, or the bot may not delete here. The log shows the result.

    async def _punish(self, message, action: str, minutes: int, reason: str) -> str:
        """``done`` or ``failed:<reason>``."""
        guild, member = message.guild, message.author
        if action == "delete":
            return "done" if message.channel.permissions_for(guild.me).manage_messages else "failed:permission"
        needed = NEEDED.get(action)
        if needed and not getattr(guild.me.guild_permissions, needed):
            return "failed:permission"
        top = getattr(member, "top_role", None)
        if needed and (top is None or guild.me.top_role <= top or action == "mute" and member.guild_permissions.administrator):
            return "failed:rank"
        audit = f"CloudTIX AutoMod: {reason}"[:400]
        try:
            with notice_context(reason=reason, moderator="CloudTIX AutoMod"):
                if action == "mute":
                    await member.timeout(timedelta(minutes=minutes), reason=audit)
                elif action == "kick":
                    await guild.kick(member, reason=audit)
                elif action == "ban":
                    await guild.ban(member, reason=audit, delete_message_seconds=0)
                elif action == "warn":
                    await notify(self.bot, member, guild, "warn", reason=reason)
        except discord.NotFound:
            return "done"  # Left the server in the meantime.
        except (discord.HTTPException, asyncio.TimeoutError, OSError) as error:
            log.warning("AutoMod: %s refused in %s (%s)", action, guild.id, type(error).__name__)
            return "failed:refused"
        return "done"

    # ── telling about it ────────────────────────────────────────────

    @staticmethod
    def names(settings, rules: list[str], guild_id) -> list[str]:
        """Names in the server language, or the fixed reasons for receipts."""
        own = {rule["id"]: rule["name"] for rule in settings["words"]}
        if guild_id is None:
            return [store.RULES[rule]["reason"] if rule in store.RULES else "Unerwünschtes Wort" for rule in rules]
        return [tr(guild_id, store.RULES[rule]["de"], store.RULES[rule]["en"]) if rule in store.RULES else discord.utils.escape_markdown(own.get(rule, rule)) for rule in rules]

    async def _notice(self, case: Case) -> None:
        """One short line for the person, gone after a few seconds."""
        channel, gid, now = case.message.channel, case.message.guild.id, time.monotonic()
        if not case.settings["notify"] or case.action in ("kick", "ban") or now - self.notices.get(channel.id, -NOTICE_PAUSE) < NOTICE_PAUSE:
            return
        self.notices = {item: at for item, at in self.notices.items() if now - at < NOTICE_PAUSE} | {channel.id: now}
        try:
            await channel.send(view=card("automod", tr(gid, "Nachricht entfernt", "Message removed"), [], text=tr(
                gid, f"{case.member.mention}, das ist hier nicht erlaubt: {self.names(case.settings, case.rules, gid)[0]}.",
                f"{case.member.mention}, this is not allowed here: {self.names(case.settings, case.rules, gid)[0]}."), banner=False),
                allowed_mentions=discord.AllowedMentions(users=[case.member]), delete_after=NOTICE_SECONDS)
        except discord.HTTPException:
            pass

    async def _close(self, key, case: Case) -> None:
        try:
            while True:
                await asyncio.sleep(self.settle)
                now = time.monotonic()
                if now - case.last >= self.settle or now - case.started >= LONGEST:
                    break
            guild = case.message.guild
            await asyncio.to_thread(store.record, guild.id, case.member.id, str(case.member), case.rules, case.action, case.result, case.messages, case.message.channel.id)
            await self._log(case)
            # Late messages are still removed quietly until the timeout works everywhere.
            await asyncio.sleep(max(0.0, COOLING - (time.monotonic() - case.last)))
        except Exception:
            log.exception("AutoMod log failed in %s", key[0])
        finally:
            if self.cases.get(key) is case:
                del self.cases[key]

    async def _log(self, case: Case) -> None:
        guild = case.message.guild
        gid, channel = guild.id, guild.get_channel(case.settings["log_channel"]) if case.settings["log_channel"] else None
        if channel is None or not hasattr(channel, "send"):
            return
        ok = case.result == "done"
        problem = "" if ok else tr(gid, *FAILURES[case.result.removeprefix("failed:")])
        done = tr(gid, *RESULTS[case.action])
        if case.action == "mute" and ok:
            until = getattr(guild.get_member(case.member.id), "timed_out_until", None)
            done += f" · {discord.utils.format_dt(until, 'R')}" if until else ""
        view = card(
            "automod" if ok else "warning", tr(gid, "AutoMod hat eingegriffen", "AutoMod stepped in") if ok else tr(gid, "AutoMod konnte nicht alles tun", "AutoMod could not do everything"),
            [("member", "Person", name_of(case.member)), ("rules", tr(gid, "Regel", "Rule"), ", ".join(self.names(case.settings, case.rules, gid))),
             ("sword", tr(gid, "Maßnahme", "Action"), done if ok else ""), ("warning", tr(gid, "Nicht möglich", "Not possible"), f"{done}. {problem}." if problem else ""),
             ("message", tr(gid, "Nachrichten", "Messages"), str(case.messages) if case.messages > 1 else ""), ("channel", tr(gid, "Kanal", "Channel"), f"<#{case.message.channel.id}>")],
            buttons=[link(tr(gid, "AutoMod öffnen", "Open AutoMod"), guild_dashboard_url(gid, "automod"))] if not ok else ())
        try:
            await channel.send(view=view, allowed_mentions=NO_PINGS)
        except discord.HTTPException as error:
            log.warning("AutoMod log not posted in %s (%s)", gid, type(error).__name__)

    def stop(self) -> None:
        for task in list(self.tasks):
            task.cancel()


def engine(bot) -> Engine | None:
    return getattr(bot.get_cog("AutoModGuard"), "engine", None)
