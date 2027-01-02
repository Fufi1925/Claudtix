#!/usr/bin/env python3
"""Social notifications: every event once, nothing old, nothing lost after a restart.

Platform answers are examples in the documented format. No network is used.

Run:  python3 tests/test_social_notifications.py
"""
import asyncio
import hashlib
import hmac
import json
import os
import sqlite3
import sys
import tempfile
import time
import types
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import discord  # noqa: E402

from utils import bot_duties, guild_locale, guild_modules, social_platforms as platforms, social_service as service, social_store as store  # noqa: E402

GID, CHANNEL, EXTRA = 100000000000000001, 200000000000000001, 200000000000000002
UC = "UC" + "a" * 22
KEYS = {"YOUTUBE_API_KEY": "yt", "TWITCH_CLIENT_ID": "id", "TWITCH_CLIENT_SECRET": "secret", "TIKTOK_CLIENT_KEY": "ck", "TIKTOK_CLIENT_SECRET": "cs",
        "INTERNAL_ACTOR_SECRET": "Aq7!xK2#pL9$wZ4&nB6*vC1@mD3%fG5^", "OAUTH_TOKEN_SECRET": "Zt8?yH3+rS6=uJ0-eN4_oP7~iW2:kX9;", "DASHBOARD_URL": "https://site.test"}


def iso(ago=0): return datetime.fromtimestamp(time.time() - ago, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def feed(*entries, name="Kanal"):
    rows = "".join(f"<entry><id>yt:video:{video}</id><yt:videoId>{video}</yt:videoId><yt:channelId>{UC}</yt:channelId><title>{title}</title>"
                   f'<link rel="alternate" href="https://www.youtube.com/{"shorts/" if short else "watch?v="}{video}"/><published>{iso(ago)}</published></entry>'
                   for video, title, ago, short in entries)
    return f'<?xml version="1.0"?><feed><yt:channelId>{UC}</yt:channelId><title>{name}</title>{rows}</feed>'


def vid(letter): return letter * 11


class Web:
    """Answers by address. A list is used up one by one, an exception is raised."""
    def __init__(self): self.answers, self.calls, self.session = {}, [], None

    async def call(self, method, url, *, text=False, missing_ok=False, **options):
        self.calls.append((method, url, options))
        for part, answer in self.answers.items():
            if part in url:
                if isinstance(answer, list):
                    answer = answer.pop(0) if len(answer) > 1 else answer[0]
                if callable(answer):
                    answer = answer(options)
                if isinstance(answer, Exception):
                    raise answer
                return answer
        raise AssertionError("unexpected request " + url)

    def count(self, part): return sum(part in url for _, url, _ in self.calls)
    async def close(self): pass


class Channel:
    def __init__(self, cid): self.id, self.name, self.sent, self.allowed, self.error = cid, f"c{cid}", [], discord.Permissions.all(), None
    def permissions_for(self, _): return self.allowed

    async def send(self, **message):
        if self.error:
            raise self.error
        self.sent.append({**message, "wire": json.dumps(message["view"].to_components(), ensure_ascii=False)})
        return types.SimpleNamespace(id=900 + len(self.sent), jump_url="https://discord.test/1")


class Guild:
    def __init__(self, gid=GID):
        self.id, self.name, self.icon, self.unavailable = gid, "Testserver", None, False
        self.channels = {cid: Channel(cid) for cid in (CHANNEL, EXTRA)}
        self.me = types.SimpleNamespace(guild_permissions=discord.Permissions.all())
    def get_channel(self, cid): return self.channels.get(cid)
    def get_role(self, _): return types.SimpleNamespace(mentionable=True)


class Base(unittest.IsolatedAsyncioTestCase):
    keys = KEYS

    async def asyncSetUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        environment = {name: value for name, value in os.environ.items() if name not in KEYS}
        for patcher in (patch.object(store, "DB_PATH", f"{folder.name}/notify.db"), patch.object(guild_modules, "_disabled", set()),
                        patch.dict(os.environ, {**environment, **self.keys}, clear=True), patch.object(bot_duties, "responsible", lambda *_: True)):
            patcher.start()
            self.addCleanup(patcher.stop)
        for gid in (GID, GID + 1):
            guild_locale._languages[gid] = "de"
            self.addCleanup(guild_locale._languages.pop, gid, None)
        self.guilds, self.time, self.web = {GID: Guild(), GID + 1: Guild(GID + 1)}, 1000.0, Web()
        self.bot = types.SimpleNamespace(user=types.SimpleNamespace(id=1), get_guild=lambda gid: self.guilds.get(gid),
                                         get_cog=lambda name: types.SimpleNamespace(engine=self.engine) if name == "NotifCommands" else None)
        self.restart()

    def restart(self):
        """A new process: only the database survives."""
        self.engine = service.Engine(self.bot)
        self.engine.clock = lambda: self.time
        self.engine.web = self.web
        for platform in self.engine.platforms.values():
            platform.web = self.web
        self.engine.platforms["twitch"].access = ("token", time.time() + 9999)

    async def round(self, forward=4000):
        self.time += forward
        await self.engine.look()
        await self.engine.send()

    def follow(self, platform="youtube", external=UC, gid=GID, kinds=None, **patch_):
        found = platforms.profile(platform, external, "@kanal", "Kanal", "https://www.youtube.com/channel/" + external if platform == "youtube" else "https://www.twitch.tv/kanal")
        on = kinds or platforms.kinds_of(platform)
        config = {"events": {kind: {"on": kind in on, **patch_.pop("event", {})} for kind in platforms.kinds_of(platform)}, **patch_}
        return store.follow(gid, found, CHANNEL, config, platforms.kinds_of(platform))[0]

    def sent(self, gid=GID, cid=CHANNEL): return [message["wire"] for message in self.guilds[gid].channels[cid].sent]


class YouTubeWithoutKey(Base):
    keys = {name: value for name, value in KEYS.items() if name != "YOUTUBE_API_KEY"}

    async def test_only_new_uploads_are_announced_once(self):
        self.follow()
        self.web.answers["feeds/videos.xml"] = feed((vid("a"), "Alt", 500, False))
        await self.round()
        self.assertEqual(self.sent(), [], "what exists when following is not news")
        self.web.answers["feeds/videos.xml"] = feed((vid("c"), "Kurz", 10, True), (vid("b"), "Neu &amp; gut", 20, False), (vid("a"), "Alt", 500, False))
        for _ in range(3):
            await self.round()
        self.restart()
        await self.round()
        self.assertEqual(len(self.sent()), 2)
        text = " ".join(self.sent())
        self.assertIn("Neu & gut", text)
        self.assertIn("/shorts/ccccccccccc", text)
        self.assertEqual(self.web.count("googleapis"), 0)

    async def test_a_quiet_round_writes_nothing(self):
        self.follow()
        self.web.answers["feeds/videos.xml"] = feed((vid("a"), "Alt", 500, False))
        await self.round()
        before = os.stat(store.DB_PATH).st_mtime_ns
        await self.round()
        self.assertEqual(os.stat(store.DB_PATH).st_mtime_ns, before)

    async def test_an_old_backlog_after_an_outage_stays_quiet(self):
        self.follow()
        self.web.answers["feeds/videos.xml"] = feed()
        await self.round()
        self.web.answers["feeds/videos.xml"] = feed((vid("b"), "Frisch", 60, False), (vid("a"), "Gestern", 90000, False))
        await self.round()
        self.assertEqual(len(self.sent()), 1)

    async def test_failures_back_off_and_show_up_after_a_while(self):
        self.follow()
        self.web.answers["feeds/videos.xml"] = platforms.Problem("unavailable")
        for expected in (None, None, "unavailable"):
            await self.round()
            self.assertEqual((await service.overview(self.bot, self.guilds[GID]))["creators"][0]["error"], expected)
        calls = self.web.count("feeds")
        await self.round(100)
        self.assertEqual(self.web.count("feeds"), calls, "no request during the pause")
        self.web.answers["feeds/videos.xml"] = feed()
        await self.round()
        self.assertIsNone((await service.overview(self.bot, self.guilds[GID]))["creators"][0]["error"])

    async def test_what_is_missing_is_said_openly(self):
        view = await service.overview(self.bot, self.guilds[GID])
        youtube, _, tiktok = view["platforms"]
        self.assertEqual({event["key"]: event["missing"] for event in youtube["events"]},
                         {"video": None, "short": None, "live": "youtube_key", "upcoming": "youtube_key", "premiere": "youtube_key"})
        self.assertIn({"key": "live", "missing": "tiktok_live"}, tiktok["events"])

    async def test_names_are_resolved_through_the_feed_link_of_the_page(self):
        self.web.answers = {"/@kanal": f'<link rel="alternate" type="application/rss+xml" href="https://www.youtube.com/feeds/videos.xml?channel_id={UC}">',
                            "feeds/videos.xml": feed(name="Mein Kanal")}
        sub, new = await service.add(self.bot, self.guilds[GID], "youtube", "https://www.youtube.com/@kanal/videos", CHANNEL)
        self.assertEqual((new, sub["source"]["external_id"], sub["source"]["title"]), (True, UC, "Mein Kanal"))
        self.assertEqual([kind for kind, event in sub["config"]["events"].items() if event["on"]], ["video", "short"])
        for bad in ("https://evil.test/@kanal", "http://127.0.0.1/@kanal", "a b"):
            with self.assertRaises(store.SocialError):
                await service.add(self.bot, self.guilds[GID], "youtube", bad, CHANNEL)
        self.assertTrue(all(url.startswith("https://www.youtube.com/") for _, url, _ in self.web.calls))


class YouTubeWithKey(Base):
    def video(self, stage="none", length="PT5M", live=None, title="Titel"):
        return {"snippet": {"title": title, "liveBroadcastContent": stage}, "contentDetails": {"duration": length}, "status": {"uploadStatus": "processed"},
                **({"liveStreamingDetails": live} if live else {})}

    def details(self, **videos):
        self.web.answers["youtube/v3/videos"] = {"items": [{"id": vid(letter), **video} for letter, video in videos.items()]}

    async def start(self, **options):
        self.follow(**options)
        self.web.answers["feeds/videos.xml"] = feed()
        await self.round()

    async def test_planned_stream_start_and_recording(self):
        await self.start()
        self.web.answers["feeds/videos.xml"] = feed((vid("a"), "Stream", 10, False))
        plan = {"scheduledStartTime": iso(-3600)}
        self.details(a=self.video("upcoming", "P0D", plan, "Stream"))
        await self.round()
        await self.round()
        self.assertEqual((len(self.sent()), "kündigt einen Livestream an" in self.sent()[0], "<t:" in self.sent()[0]), (1, True, True))
        self.details(a=self.video("live", "P0D", {"actualStartTime": iso(5)}, "Stream"))
        self.engine.platforms["youtube"].looked.clear()
        await self.round()
        await self.round()
        self.assertEqual((len(self.sent()), "ist live" in self.sent()[1]), (2, True))
        self.details(a=self.video("none", "PT1H", {"actualStartTime": iso(3600), "actualEndTime": iso(1)}, "Stream"))
        self.restart()
        await self.round()
        self.assertEqual(len(self.sent()), 2, "the recording is not a new video")

    async def test_a_premiere_is_announced_when_it_starts(self):
        await self.start()
        self.web.answers["feeds/videos.xml"] = feed((vid("p"), "Film", 10, False))
        self.details(p=self.video("upcoming", "PT10M", {"scheduledStartTime": iso(-300)}))
        await self.round()
        self.assertEqual(self.sent(), [])
        self.details(p=self.video("live", "PT10M", {"actualStartTime": iso(5)}))
        await self.round(130)
        self.assertIn("zeigt eine Premiere", self.sent()[0])

    async def test_a_short_premiere_between_two_checks_is_not_lost(self):
        await self.start()
        self.web.answers["feeds/videos.xml"] = feed((vid("p"), "Film", 10, False))
        self.details(p=self.video("upcoming", "PT1M", {"scheduledStartTime": iso(-60)}))
        await self.round()
        self.details(p=self.video("none", "PT1M", {"actualStartTime": iso(90), "actualEndTime": iso(20)}))
        await self.round(130)
        await self.round()
        self.assertEqual(len(self.sent()), 1)

    async def test_a_broken_feed_falls_back_to_the_data_api(self):
        await self.start()
        self.web.answers["feeds/videos.xml"] = platforms.Refused(404, b"")
        self.web.answers["playlistItems"] = {"items": [{"contentDetails": {"videoId": vid("n"), "videoPublishedAt": iso(10)}, "snippet": {"title": "Neu"}}]}
        self.details(n=self.video(title="Neu"))
        await self.round()
        self.assertEqual(len(self.sent()), 1)

    async def test_quota_pauses_the_platform(self):
        await self.start()
        self.web.answers["feeds/videos.xml"] = feed((vid("n"), "Neu", 10, False))
        self.web.answers["youtube/v3/videos"] = platforms.Refused(403, b'{"reason":"quotaExceeded"}')
        await self.round()
        calls = self.web.count("youtube/v3/videos")
        await self.round(1800)
        self.assertEqual(self.web.count("youtube/v3/videos"), calls)
        self.details(n=self.video(title="Neu"))
        await self.round(8000)
        self.assertEqual(len(self.sent()), 1, "nothing is lost during the pause")

    async def test_push_needs_the_right_signature_and_repeats_do_nothing(self):
        await self.start()
        body = feed((vid("x"), "Sofort", 5, False)).encode()
        secret = platforms.secret_for("youtube").encode()
        good = {"x-hub-signature": "sha1=" + hmac.new(secret, body, "sha1").hexdigest()}
        self.assertEqual(await self.engine.push("youtube", "POST", {}, {"x-hub-signature": "sha1=" + "0" * 40}, body), (200, ""))
        self.assertEqual(self.engine.platforms["youtube"].pushed, {})
        self.details(x=self.video(title="Sofort"))
        for _ in range(3):
            self.assertEqual((await self.engine.push("youtube", "POST", {}, good, body))[0], 200)
            await self.round(1)
        self.assertEqual(len(self.sent()), 1, "announced although the feed itself still lags behind")

    async def test_the_hub_is_only_confirmed_for_followed_channels(self):
        await self.start()
        query = lambda channel, mode="subscribe": {"hub.mode": mode, "hub.topic": platforms.YouTube.TOPIC + channel, "hub.challenge": "abc", "hub.lease_seconds": "864000"}
        self.assertEqual(await self.engine.push("youtube", "GET", query(UC), {}, b""), (200, "abc"))
        self.assertGreater(store.source_by("youtube", UC)["push_until"], time.time() + 800000)
        self.assertEqual((await self.engine.push("youtube", "GET", query("UC" + "z" * 22), {}, b""))[0], 404)
        self.assertEqual((await self.engine.push("youtube", "GET", query(UC, "unsubscribe"), {}, b""))[0], 404)
        self.assertEqual((await self.engine.push("youtube", "GET", {**query(UC), "hub.topic": "https://evil.test/?channel_id=" + UC}, {}, b""))[0], 404)


class Twitch(Base):
    def stream(self, number="s1", title="Hallo", game="Chess", **extra):
        self.web.answers["helix/streams"] = {"data": [{"id": number, "user_id": "77", "type": "live", "title": title, "game_name": game, "started_at": iso(30),
                                                       "thumbnail_url": "https://static.test/{width}x{height}.jpg", **extra}] if number else []}

    async def start(self, kinds=("live", "offline", "update")):
        self.stream(None)
        sub = self.follow("twitch", "77", kinds=kinds)
        await self.round()
        return sub

    async def test_start_change_and_end(self):
        await self.start()
        self.stream()
        await self.round()
        await self.round()
        self.stream(title="Neuer Titel")
        await self.round()
        self.stream(title="Hallo")
        await self.round()
        self.stream(None)
        await self.round()
        self.assertEqual(len(self.sent()), 3, "one empty answer is not the end yet")
        await self.round()
        await self.round()
        self.assertEqual([("ist live" in text, "geändert" in text, "vorbei" in text) for text in self.sent()],
                         [(True, False, False), (False, True, False), (False, True, False), (False, False, True)])
        self.assertIn("1280x720", self.sent()[0])

    async def test_a_running_stream_survives_a_restart_without_a_second_message(self):
        await self.start()
        self.stream()
        await self.round()
        self.restart()
        await self.round()
        self.assertEqual(len(self.sent()), 1)

    async def test_videos_and_clips_cost_nothing_until_wanted(self):
        sub = await self.start(kinds=("live",))
        self.assertEqual((self.web.count("helix/videos"), self.web.count("helix/clips")), (0, 0))
        old = {"id": "v1", "title": "Alt", "url": "https://www.twitch.tv/videos/1", "type": "upload", "published_at": iso(60), "thumbnail_url": ""}
        self.web.answers["helix/videos"] = {"data": [old, {**old, "id": "v0", "type": "archive"}]}
        self.web.answers["helix/clips"] = {"data": []}
        store.change(GID, sub, {"events": {"video": {"on": True}, "clip": {"on": True}}}, platforms.kinds_of)
        await self.round()
        self.assertEqual(self.sent(), [], "switching an event on does not announce what is already there")
        self.web.answers["helix/videos"] = {"data": [{**old, "id": "v2", "title": "Neu"}, old]}
        self.engine.platforms["twitch"].extras.clear()
        await self.round()
        self.assertEqual(len(self.sent()), 1)

    def signed(self, body, number="m1", kind="notification", ago=0):
        stamp = iso(ago)
        sign = "sha256=" + hmac.new(platforms.secret_for("twitch").encode(), number.encode() + stamp.encode() + body, hashlib.sha256).hexdigest()
        return {"twitch-eventsub-message-id": number, "twitch-eventsub-message-timestamp": stamp, "twitch-eventsub-message-type": kind, "twitch-eventsub-message-signature": sign}

    async def test_eventsub(self):
        await self.start()
        body = json.dumps({"subscription": {"type": "stream.online"}, "event": {"broadcaster_user_id": "77"}}).encode()
        self.stream()
        self.assertEqual((await self.engine.push("twitch", "POST", {}, {**self.signed(body), "twitch-eventsub-message-signature": "sha256=0"}, body))[0], 403)
        self.assertEqual((await self.engine.push("twitch", "POST", {}, self.signed(body, ago=3600), body))[0], 403)
        for _ in range(2):
            self.assertEqual((await self.engine.push("twitch", "POST", {}, self.signed(body), body))[0], 204)
            await self.round(1)
        self.assertEqual(len(self.sent()), 1)
        end = json.dumps({"subscription": {"type": "stream.offline"}, "event": {"broadcaster_user_id": "77"}}).encode()
        self.stream(None)
        await self.engine.push("twitch", "POST", {}, self.signed(end, "m2"), end)
        await self.round(1)
        self.assertEqual(len(self.sent()), 2, "with the message from Twitch the end is certain at once")
        hello = json.dumps({"challenge": "xyz", "subscription": {}}).encode()
        self.assertEqual(await self.engine.push("twitch", "POST", {}, self.signed(hello, "m3", "webhook_callback_verification"), hello), (200, "xyz"))

    async def test_an_expired_token_is_renewed_once(self):
        self.web.answers.update({"helix/users": [platforms.Refused(401, b""), {"data": [{"id": "77", "login": "kanal", "display_name": "Kanal"}]}],
                                 "oauth2/token": {"access_token": "neu", "expires_in": 5000}})
        sub, _ = await service.add(self.bot, self.guilds[GID], "twitch", "twitch.tv/Kanal", CHANNEL)
        self.assertEqual((sub["source"]["external_id"], [k for k, e in sub["config"]["events"].items() if e["on"]]), ("77", ["live"]))


class TikTok(Base):
    async def test_consent_videos_and_renewal(self):
        link = await service.connect_link(self.bot, self.guilds[GID], "1", CHANNEL)
        self.assertTrue(link["url"].startswith("https://www.tiktok.com/v2/auth/authorize/?client_key=ck&"))
        state = link["url"].split("state=")[1]
        tokens = {"access_token": "zugang", "refresh_token": "erneuern", "open_id": "o1", "scope": "user.info.basic,video.list", "expires_in": 86400}
        self.web.answers = {"oauth/token": tokens, "user/info": {"data": {"user": {"display_name": "Tänzerin"}}, "error": {"code": "ok"}}}
        self.assertEqual((await service.connected(self.bot, state, "code"))["creator"], "Tänzerin")
        with self.assertRaises(store.SocialError):
            await service.connected(self.bot, state, "code")
        with sqlite3.connect(store.DB_PATH) as db:
            self.assertNotIn("zugang", db.execute("SELECT secret FROM social_credentials").fetchone()[0])
        video = lambda n: {"id": n, "title": "Tanz " + n, "create_time": int(time.time()), "share_url": f"https://www.tiktok.com/@taenzerin/video/{n}?x=1", "cover_image_url": ""}
        self.web.answers["video/list"] = {"data": {"videos": [video("1")]}, "error": {"code": "ok"}}
        await self.round()
        self.assertEqual(self.sent(), [])
        source = store.source_by("tiktok", "o1")
        store.save_credential(source["id"], service.encrypt(json.dumps({"access": "alt", "refresh": "erneuern", "open_id": "o1", "scope": "", "until": 1})), 1)
        self.web.answers["video/list"] = {"data": {"videos": [video("2"), video("1")]}, "error": {"code": "ok"}}
        await self.round()
        self.assertEqual(len(self.sent()), 1)
        self.assertEqual(store.source_by("tiktok", "o1")["url"], "https://www.tiktok.com/@taenzerin")
        self.web.answers["video/list"] = platforms.Refused(401, b"")
        await self.round()
        self.assertEqual(store.source_by("tiktok", "o1")["error"], "login_expired", "shown at once, the creator has to act")

    async def test_without_the_video_permission_nothing_is_stored(self):
        state = (await service.connect_link(self.bot, self.guilds[GID], "1", CHANNEL))["url"].split("state=")[1]
        self.web.answers = {"oauth/token": {"access_token": "a", "refresh_token": "b", "open_id": "o1", "scope": "user.info.basic"}}
        with self.assertRaises(store.SocialError):
            await service.connected(self.bot, state, "code")
        self.assertEqual(store.subs(GID, platforms.kinds_of), [])


class Delivery(Base):
    def item(self, number="v1", kind="video", **extra):
        return {"kind": kind, "id": number, "title": "Titel", "url": "https://www.youtube.com/watch?v=" + number, "image": "https://i.ytimg.com/vi/x/hqdefault.jpg", "at": int(time.time()), **extra}

    def event(self, *items):
        source = store.sources(platforms.kinds_of)[0]
        return store.record([{"source": source, "items": list(items), "state": {}, "covered": []}], platforms.kinds_of)

    async def test_two_servers_get_their_own_message_once(self):
        self.follow()
        self.follow(gid=GID + 1)
        self.assertEqual((self.event(self.item()), self.event(self.item())), (2, 0))
        await asyncio.gather(self.engine.send(), self.engine.send())
        self.assertEqual((len(self.sent()), len(self.sent(GID + 1))), (1, 1))

    async def test_messages_waiting_during_a_restart_are_sent(self):
        self.follow()
        self.event(self.item())
        self.restart()
        await self.engine.send()
        await self.engine.send()
        self.assertEqual(len(self.sent()), 1)
        self.assertEqual(self.guilds[GID].channels[CHANNEL].sent[0]["nonce"], "ct-social-1")

    async def test_a_crash_while_sending_never_pings_twice(self):
        self.follow()
        self.event(self.item())
        with store.connect() as db:
            old = int(time.time()) - 1000
            db.execute("UPDATE social_deliveries SET status='sending', attempts=1, next_try=?, updated_at=?", (old + 120, old))
        await self.engine.send()
        self.assertEqual((self.sent(), store.history(GID)["events"][0]["error"]), ([], "interrupted"))
        self.assertTrue(store.again(GID, 1))
        await self.engine.send()
        self.assertEqual(len(self.sent()), 1)

    async def test_an_outage_at_discord_is_retried_later(self):
        self.follow()
        self.event(self.item())
        channel = self.guilds[GID].channels[CHANNEL]
        channel.error = discord.HTTPException(types.SimpleNamespace(status=503, reason="x"), "x")
        await self.engine.send()
        row = store.history(GID)["events"][0]
        self.assertEqual((row["status"], row["attempts"]), ("pending", 1))
        self.assertGreater(row["next_try"], time.time() + 50)
        channel.error = None
        with patch.object(service.time, "time", return_value=time.time() + 70):
            await self.engine.send()
        self.assertEqual(len(self.sent()), 1)

    async def test_a_missing_permission_fails_once_and_says_why(self):
        self.follow()
        self.event(self.item())
        self.guilds[GID].channels[CHANNEL].allowed = discord.Permissions(view_channel=True)
        await self.engine.send()
        self.assertEqual(store.history(GID)["events"][0]["error"], "channel_silent")
        self.assertEqual(store.open_deliveries(int(time.time()) + 9999), [])

    async def test_switches_filters_pause_and_channels(self):
        sub = self.follow(kinds=("video", "live"), include=["turnier"], exclude=["wiederholung"], cooldown=30)
        store.change(GID, sub, {"events": {"live": {"channel": str(EXTRA)}}}, platforms.kinds_of)
        self.event(self.item("a", title="Turnier Finale"), self.item("b", title="Kochen"), self.item("c", title="Turnier Wiederholung"),
                   self.item("d", title="Turnier Zwei"), self.item("e", "live", title="Turnier live"), self.item("f", "short", title="Turnier kurz"))
        await self.engine.send()
        self.assertEqual((len(self.sent()), len(self.sent(cid=EXTRA))), (1, 1))
        self.assertEqual(sorted(row["error"] or "" for row in store.history(GID)["events"]), ["", "", "cooldown", "filtered", "filtered"])
        guild_modules._disabled.add((GID, "notify"))
        self.event(self.item("g", "live", title="Turnier neu", at=int(time.time())))
        await self.engine.send()
        self.assertEqual(len(self.sent(cid=EXTRA)), 1)

    async def test_own_design_and_safe_mentions(self):
        role = "300000000000000001"
        self.follow(card={"color": "#112233", "footer": "{server.name}", "ping_role": role, "buttons": [{"label": "Zu {creator.name}", "url": "{creator.url}"}], "image": ""},
                    event={"title": "", "message": "Schau: {media.title} {media.url} {unbekannt.wert}"})
        self.event(self.item(title="@everyone **fett** {server.name}"))
        await self.engine.send()
        message = self.guilds[GID].channels[CHANNEL].sent[0]
        for part in ("Schau: ", "https://www.youtube.com/watch?v=v1", "{unbekannt.wert}", "Zu Kanal", "-# Testserver", f"<@&{role}>", "{server.name}"):
            self.assertIn(part, message["wire"])
        self.assertNotIn("**fett**", message["wire"])
        allowed = message["allowed_mentions"]
        self.assertEqual((allowed.everyone, allowed.users, [r.id for r in allowed.roles]), (False, False, [int(role)]))

    async def test_a_test_message_notifies_nobody_and_uses_unsaved_changes(self):
        sub = store.get_sub(GID, self.follow(card={"ping_role": "300000000000000001"}), platforms.kinds_of)
        status, _, _ = await service.send_test(self.bot, self.guilds[GID], sub, {"events": {"video": {"message": "Entwurf"}}}, "video")
        message = self.guilds[GID].channels[CHANNEL].sent[0]
        self.assertEqual((status, "Entwurf" in message["wire"], message["allowed_mentions"].roles), ("sent", True, False))
        self.assertIsNone(store.get_sub(GID, sub["id"], platforms.kinds_of)["config"]["events"]["video"]["message"])

    def test_bad_settings_are_refused(self):
        sub = self.follow()
        for bad in ({"card": {"buttons": [{"label": "x", "url": "javascript:alert(1)"}]}}, {"card": {"buttons": [{"label": "", "url": "https://a.test"}]}},
                    {"card": {"image": "http://intern"}}, {"cooldown": 9999}, {"include": ["x"] * 30}, {"events": {"clip": {"on": True}}}, {"events": {"video": {"channel": "1"}}}):
            with self.assertRaises(ValueError, msg=str(bad)):
                store.change(GID, sub, bad, platforms.kinds_of)
        config = store.change(GID, sub, {"reset": True}, platforms.kinds_of)["config"]
        self.assertTrue(config["events"]["video"]["on"])

    def test_the_limit_counts_creators_not_changes(self):
        for number in range(store.MAX_PER_GUILD):
            self.follow("twitch", str(number))
        self.follow("twitch", "0")
        with self.assertRaises(store.SocialError):
            self.follow("twitch", "99")
        self.assertIsNotNone(store.unfollow(GID, store.subs(GID, platforms.kinds_of)[0]["id"]))
        self.assertIsNone(store.source_by("twitch", "0"))


class Migration(Base):
    def old(self):
        with sqlite3.connect(store.DB_PATH) as db:
            db.execute("CREATE TABLE yt_subs (guild_id INTEGER NOT NULL, channel_id TEXT NOT NULL, handle TEXT NOT NULL, title TEXT, post_channel INTEGER NOT NULL,"
                       " role_id INTEGER, on_upload INTEGER NOT NULL DEFAULT 1, on_live INTEGER NOT NULL DEFAULT 1, last_video TEXT, last_live TEXT, PRIMARY KEY (guild_id, channel_id))")
            db.execute("INSERT INTO yt_subs VALUES (?,?,?,?,?,?,1,0,?,?)", (GID, UC, "@kanal", "Kanal", CHANNEL, 300000000000000001, vid("b"), vid("l")))
            db.execute("INSERT INTO yt_subs VALUES (?,?,?,?,?,NULL,0,1,?,NULL)", (GID + 1, UC, "@kanal", "Kanal", EXTRA, vid("b")))

    async def test_former_subscriptions_keep_everything_and_miss_nothing(self):
        self.old()
        mine, other = store.subs(GID, platforms.kinds_of)[0], store.subs(GID + 1, platforms.kinds_of)[0]
        on = lambda sub: [kind for kind, event in sub["config"]["events"].items() if event["on"]]
        self.assertEqual((mine["channel_id"], mine["config"]["card"]["ping_role"], on(mine)), (CHANNEL, "300000000000000001", ["video", "short"]))
        self.assertEqual((other["channel_id"], on(other), other["source_id"]), (EXTRA, ["live", "premiere"], mine["source_id"]))
        # One upload happened while the bot was being updated.
        self.web.answers["feeds/videos.xml"] = feed((vid("c"), "Neu", 30, False), (vid("b"), "Gemeldet", 300, False), (vid("a"), "Alt", 900, False))
        self.web.answers["youtube/v3/videos"] = {"items": [{"id": vid(x), "snippet": {"title": x, "liveBroadcastContent": "none"}, "contentDetails": {"duration": "PT5M"}} for x in "abc"]}
        await self.round()
        await self.round()
        self.assertEqual(len(self.sent()), 1)
        self.assertIn(vid("c"), self.sent()[0])

    def test_it_runs_once(self):
        self.old()
        store.unfollow(GID, store.subs(GID, platforms.kinds_of)[0]["id"])
        store.cards._ready.clear()
        self.assertEqual(store.subs(GID, platforms.kinds_of), [], "a removed creator does not come back")


class Interface(Base):
    """The real API with all its checks."""

    def client(self):
        import api.dependencies as dependencies
        from api.server import create_app
        from security_api_client import TestClient
        self.bot.cogs, self.bot.guilds, self.bot.is_ready = {}, list(self.guilds.values()), lambda: True
        for guild in self.guilds.values():
            guild.get_member = lambda _: None
        dependencies.set_bot(self.bot)
        for name in ("INTERNAL_ACTOR_SECRET", "DASHBOARD_API_KEY"):
            os.environ[name] = KEYS.get(name, "Synthetic-feature-api-key-N7q1cD8vL0mS3rA6xP9tB4")
        return TestClient(create_app())

    async def test_follow_change_test_and_remove(self):
        self.web.answers = {"helix/users": {"data": [{"id": "77", "login": "nora", "display_name": "Nora"}]}}
        client, base = self.client(), f"/api/v1/extras/{GID}/notify"
        call = lambda method, url, **body: asyncio.to_thread(client.request, method, url, **({"json": body} if method != "DELETE" else {}))
        self.assertEqual((await call("POST", base, platform="twitch", name="nora", channel_id="1")).status_code, 400)
        answer = (await call("POST", base, platform="twitch", name="twitch.tv/nora", channel_id=str(CHANNEL))).json()
        entry = answer["config"]["creators"][0]
        self.assertEqual((entry["name"], entry["events"]["live"]["on"], entry["events"]["video"]["on"]), ("Nora", True, False))
        changed = await call("PATCH", f"{base}/{entry['id']}", cooldown=15, events={"clip": {"on": True, "channel": str(EXTRA)}})
        self.assertEqual(changed.json()["config"]["creators"][0]["cooldown"], 15)
        self.assertEqual((await call("PATCH", f"{base}/{entry['id']}", events={"clip": {"channel": "300000000000000009"}})).status_code, 400)
        self.assertEqual((await call("POST", f"{base}/{entry['id']}/test", kind="live", draft={})).status_code, 200)
        self.assertEqual((await call("PATCH", f"/api/v1/extras/{GID + 1}/notify/{entry['id']}", cooldown=1)).status_code, 404, "another server cannot touch it")
        self.assertEqual((await call("DELETE", f"{base}/{entry['id']}")).json()["config"]["creators"], [])

    async def test_the_inbox_is_closed_to_everybody_but_the_website(self):
        from fastapi.testclient import TestClient
        client = self.client()
        plain = TestClient(client.app)
        self.assertEqual((await asyncio.to_thread(plain.post, "/api/v1/social/push/twitch", json={})).status_code, 401)
        answer = await asyncio.to_thread(client.post, "/api/v1/social/push/twitch", json={"method": "POST", "body": "", "headers": {}, "query": {}})
        self.assertEqual(answer.json(), {"status": 403, "text": ""}, "the platform's own signature still decides")


@unittest.skipUnless(os.getenv("NO_NETWORK") == "0", "only on request: NO_NETWORK=0 asks the real YouTube")
class RealYouTube(unittest.IsolatedAsyncioTestCase):
    async def test_the_public_feed_still_looks_as_expected(self):
        web = platforms.Web()
        try:
            title, entries = platforms.read_feed(await web.call("GET", platforms.YouTube.FEED + "UC_x5XG1OV2P6uZZ5FSM9Ttw", text=True))
        finally:
            await web.close()
        self.assertTrue(title and entries and all(entry["id"] and entry["title"] and entry["at"] for entry in entries))


if __name__ == "__main__":
    unittest.main()
