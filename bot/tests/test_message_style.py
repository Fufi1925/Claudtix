"""Every message leaves as Components V2, with the new emojis and working buttons."""
import asyncio
import json
from types import SimpleNamespace as NS
from unittest.mock import patch

import aiosqlite
import discord
import pytest
import pytest_asyncio
from discord.ext import commands

from utils import application_emojis, emoji as icons, guild_delivery, message_colors, message_style as style, panel_emojis

GUILD, ROOM, ME = 42 << 40, 43 << 40, 44 << 40
GREY = style.GREY


def fake_cache(skip=()):
    return {entry["key"]: {"id": str(1500000000000000000 + n), "name": entry["name"], "animated": entry["animated"], "sha256": entry["sha256"]}
            for n, entry in enumerate(application_emojis.MANIFEST["emojis"]) if entry["key"] not in skip and not application_emojis._retired(entry)}


def mono(key):
    return application_emojis.load_collection()["mono_" + key]


@pytest_asyncio.fixture
async def world(monkeypatch, tmp_path):
    monkeypatch.setattr(application_emojis, "_cache", lambda *a: fake_cache())
    monkeypatch.setattr(panel_emojis, "DB", str(tmp_path / "refs.db"))
    style._states.clear()
    before = dict(vars(icons))
    bot = commands.Bot(command_prefix="!", intents=discord.Intents.none())
    calls, stored = [], {}
    bot._connection.user = NS(id=ME, mention="@me")

    async def request(route, **kwargs):
        body = kwargs.get("json")
        for part in kwargs.get("form") or []:
            if part["name"] == "payload_json":
                body = json.loads(part["value"])
        calls.append(NS(method=route.method, path=route.path, url=route.url, body=body))
        mid = str(getattr(route, "message_id", None) or route.url.rsplit("/", 1)[-1])
        if route.method == "GET":
            return stored[mid]
        if not mid.isdigit():
            mid = str((900 + len(stored)) << 40)
        old = stored.get(mid, {"id": mid, "channel_id": str(ROOM), "author": {"id": str(ME), "username": "c", "discriminator": "0", "avatar": None, "bot": True},
                               "content": "", "embeds": [], "components": [], "attachments": [], "mentions": [], "mention_roles": [], "pinned": False,
                               "mention_everyone": False, "tts": False, "timestamp": "2026-01-01T00:00:00+00:00", "edited_timestamp": None, "type": 0, "flags": 0})
        new = {**old, **{k: v for k, v in body.items() if k in ("content", "embeds", "components", "flags")}}
        new["content"] = new["content"] or ""
        check_wire(new)
        stored[mid] = new
        return json.loads(json.dumps(new))
    bot.http.request = request
    monkeypatch.setattr(asyncio, "create_task", asyncio.create_task)
    with patch.object(panel_emojis, "worker", lambda b: asyncio.sleep(0)):
        panel_emojis.install(bot)
    guild_delivery.install(bot)
    guild = discord.Guild(data={"id": str(GUILD), "name": "Wolke", "roles": [{"id": str(GUILD), "name": "@everyone", "permissions": "8", "position": 0, "color": 0, "colors": {"primary_color": 0}, "hoist": False, "managed": False, "mentionable": False}],
                                "channels": [{"id": str(ROOM), "type": 0, "name": "c", "position": 0}]}, state=bot._connection)
    bot._connection._add_guild(guild)
    room = guild.get_channel(ROOM)
    monkeypatch.setattr(discord.Guild, "me", NS(id=ME, roles=[]))
    yield NS(bot=bot, room=room, calls=calls, stored=stored, last=lambda: calls[-1].body, guild=guild)
    await asyncio.sleep(0)
    vars(icons).clear()
    vars(icons).update(before)


def check_wire(message):
    """Discord's rules for Components V2."""
    kinds = [row["type"] for row in message["components"]]
    if message["flags"] & style.V2:
        assert not message["content"] and not message["embeds"], "V2 forbids content and embeds"
        nodes = list(style._walk(message["components"]))
        assert 0 < len(nodes) <= 40
        assert sum(len(n.get("content", "")) for n in nodes) <= 4000
        assert all(n["components"] for n in nodes if n["type"] in (1, 17))
    else:
        assert all(kind == 1 for kind in kinds)


def texts(message):
    return [n["content"] for n in style._walk(message["components"]) if n["type"] == 10]


@pytest.mark.asyncio
async def test_plain_answers_become_grey_cards_with_new_icons(world):
    await world.room.send("✅ Gespeichert, viel Spaß 🎉")
    sent = world.last()
    assert sent["flags"] & style.V2 and "content" not in sent
    assert sent["components"][0]["accent_color"] == GREY
    assert texts(sent) == [f"{mono('yes')} Gespeichert, viel Spaß {mono('party')}"]
    await world.room.send("Settings saved.")
    assert texts(world.last())[0].startswith(mono("yes"))
    await world.room.send("You cannot do that.")
    assert texts(world.last())[0].startswith(mono("warning"))
    await world.room.send("Hallo zusammen")
    assert texts(world.last()) == ["Hallo zusammen"]


@pytest.mark.asyncio
async def test_embeds_keep_every_part(world):
    embed = discord.Embed(title="⚠️ Titel", description="Text", url="https://example.org", colour=0xFF0000, timestamp=discord.utils.utcnow())
    embed.set_author(name="Autor").set_footer(text="Fuss").set_image(url="https://example.org/a.png").set_thumbnail(url="https://example.org/t.png")
    embed.add_field(name="Eins", value="1").add_field(name="Zwei", value="2").add_field(name="Drei", value="3", inline=False)
    await world.room.send("<@5> schau", embed=embed)
    sent = world.last()
    assert texts(sent)[0] == "<@5> schau"
    card = sent["components"][-1]
    shown = json.dumps(card, ensure_ascii=False)
    for part in ("Autor", "Titel", "Text", "Fuss", "**Eins**\\n1\\n\\n**Zwei**\\n2", "**Drei**\\n3", "a.png", "t.png", "https://example.org", "<t:"):
        assert part in shown, part
    assert card["accent_color"] == GREY and "⚠" not in shown
    # An embed never notified anybody and still does not.
    assert sent["allowed_mentions"] == {"parse": [], "users": ["5"], "roles": []}


@pytest.mark.asyncio
async def test_buttons_of_classic_views_still_reach_their_callback(world):
    pressed = []

    class Old(discord.ui.View):
        @discord.ui.button(label="🔒 Finish it", custom_id="old:close", style=discord.ButtonStyle.danger)
        async def close(self, interaction, button):
            pressed.append(button.custom_id)

        @discord.ui.select(custom_id="old:pick", placeholder="📋 Wähle", options=[discord.SelectOption(label="A", value="a", emoji="🎫")])
        async def pick(self, interaction, select):
            pressed.append(select.values)
    view = Old(timeout=60)
    message = await world.room.send("Bitte wählen", view=view)
    nodes = {n["custom_id"]: n for n in style._walk(world.last()["components"]) if n.get("custom_id")}
    button, select = nodes["old:close"], nodes["old:pick"]
    assert button["label"] == "Finish it" and button["emoji"]["name"].startswith("ct_mono_locked") and button["style"] == 2
    assert select["options"][0]["emoji"]["name"].startswith("ct_mono_ticket") and select["placeholder"] == "Wähle"
    store = world.bot._connection._view_store
    assert (2, "old:close") in store._views[message.id]
    store.update_from_message(message.id, world.last()["components"])
    interaction = NS(type=None, data={"custom_id": "old:close", "component_type": 2}, message=message, extras={}, token="t", guild_id=GUILD,
                     channel_id=ROOM, _state=world.bot._connection, user=NS(id=1), client=world.bot, response=NS(is_done=lambda: True))
    store.dispatch_view(2, "old:close", interaction)
    await asyncio.sleep(0.05)
    assert pressed == ["old:close"]


@pytest.mark.asyncio
async def test_partial_edits_keep_the_rest(world):
    view = discord.ui.View()
    view.add_item(discord.ui.Button(label="Link", url="https://example.org"))
    message = await world.room.send("Start", embed=discord.Embed(description="Detail"), view=view)
    assert message.content == "Start" and message.embeds[0].description == "Detail"
    await message.edit(content="Step 2")
    sent = world.last()
    assert texts(sent) == ["Step 2", "Detail"] and sent["content"] is None and sent["embeds"] == []
    assert any(n["type"] == 2 for n in style._walk(sent["components"]))
    await message.edit(view=None)
    assert texts(world.last()) == ["Step 2", "Detail"] and not any(n["type"] == 2 for n in style._walk(world.last()["components"]))
    # The same edit works when the bot restarted in between.
    await message.edit(view=view)
    style._states.clear()
    await message.edit(content="Step 3")
    assert texts(world.last()) == ["Step 3"] and any(n["type"] == 2 for n in style._walk(world.last()["components"]))
    style._states.clear()
    await message.edit(view=None)
    assert texts(world.last()) == ["Step 3"]


@pytest.mark.asyncio
async def test_card_with_extra_text_is_merged_instead_of_rejected(world):
    from utils.panels import Panel
    await world.room.send(content="<@7>", view=Panel("Boost", "Danke 💖", tone="success"))
    sent = world.last()
    assert not sent.get("content") and texts(sent)[0] == "<@7>" and mono("love") in texts(sent)[-1]
    assert sent["components"][-1]["accent_color"] == GREY


@pytest.mark.asyncio
async def test_files_links_and_triggers(world):
    import io
    await world.room.send(file=discord.File(io.BytesIO(b"x"), "bild.png"))
    assert "attachment://bild.png" in json.dumps(world.last())
    await world.room.send(file=discord.File(io.BytesIO(b"x"), "log.txt"))
    assert world.last()["components"][0]["components"][0] == {"type": 13, "file": {"url": "attachment://log.txt"}}
    await world.room.send("https://cdn.discordapp.com/emojis/1.png?size=96")
    assert world.last()["components"][0]["components"][0]["type"] == 12
    # The preview is the message: a video link stays a normal link.
    await world.room.send("https://youtu.be/abc")
    assert world.last()["content"] == "https://youtu.be/abc" and not world.last().get("components")
    with style.raw():
        await world.room.send("!trigger ✅")
    assert world.last()["content"] == "!trigger ✅"


@pytest.mark.asyncio
async def test_owner_texts_keep_their_emojis_and_colours(world):
    from utils import message_builder
    await_view = message_builder.build({"kind": "v2", "color": "#ff0000", "blocks": [{"type": "text", "text": "Mein 🎉 Text"}]})
    await world.room.send(**await_view)
    assert texts(world.last()) == ["Mein 🎉 Text"] and world.last()["components"][0]["accent_color"] == 0xFF0000
    with style.own_design():
        await world.room.send("Regeln 📜")
    assert texts(world.last()) == ["Regeln 📜"]
    assert message_colors.chosen(0x2ECC71) not in style.HOUSE and message_colors.chosen(None, 5) == 5


@pytest.mark.asyncio
async def test_direct_messages_from_a_server_command(world, monkeypatch):
    from utils import dm_delivery, guild_locale
    user = discord.User(state=world.bot._connection, data={"id": "5", "username": "a", "discriminator": "0", "avatar": None})
    channel = discord.DMChannel(me=world.bot._connection.user, state=world.bot._connection, data={"id": str(45 << 40), "recipients": [{"id": "5", "username": "a", "discriminator": "0", "avatar": None}]})
    assert channel.recipient.id == user.id
    world.bot._connection._add_private_channel(channel)
    monkeypatch.setattr(dm_delivery.preferences, "language", lambda uid: "en")
    with guild_locale.scope(GUILD):
        for kwargs in (dict(content="✅ Done"), dict(embed=discord.Embed(title="🎫 Ticket", description="Closed", colour=0xE74C3C))):
            content = kwargs.pop("content", None)
            packet = dm_delivery.prepare(content, kwargs, 5)
            await dm_delivery._ORIGINAL_SEND(channel, **packet)
            sent = world.last()
            assert sent["flags"] & style.V2
            assert all("accent_color" not in node for node in style._walk(sent["components"]))
            assert "ct_mono_" in json.dumps(sent) and "✅" not in json.dumps(sent, ensure_ascii=False)


def test_direct_messages_have_no_colour():
    for colour in (0xFF0000, 0, GREY, 0x5865F2):
        rows = [{"type": 17, "accent_color": colour, "components": [{"type": 10, "content": "x"}]}]
        sent, _ = style.convert({"flags": style.V2, "components": rows}, dm=True)
        assert "accent_color" not in sent["components"][0]
    rows = [{"type": 17, "accent_color": 0x123456, "components": [{"type": 10, "content": "x"}]}]
    assert style.convert({"flags": style.V2, "components": rows}, dm=True)[0]["components"][0]["accent_color"] == 0x123456


def test_code_and_long_texts_stay_complete(world_mapping):
    assert panel_emojis.replace_unicode("`✅` und ✅") == f"`✅` und {mono('yes')}"
    fenced = "```\n✅ log\n```\n1️⃣ los"
    assert panel_emojis.text_markers(fenced) == f"```\n✅ log\n```\n{mono('one')} los"
    long = {"components": [{"type": 10, "content": "✅" * 3000}]}
    assert panel_emojis.normalize(long) == long


@pytest.fixture
def world_mapping(monkeypatch):
    monkeypatch.setattr(application_emojis, "_cache", lambda *a: fake_cache())
    before = dict(vars(icons))
    panel_emojis.refresh_mapping()
    yield
    vars(icons).clear()
    vars(icons).update(before)


@pytest.mark.asyncio
async def test_old_panels_are_rebuilt_once(world):
    neutral = next(e for e in application_emojis.MANIFEST["emojis"] if e["key"] == "neutral_ticket")
    old = {"id": str(77 << 40), "channel_id": str(ROOM), "author": {"id": str(ME), "username": "c", "discriminator": "0", "avatar": None}, "content": "", "attachments": [],
           "embeds": [{"type": "rich", "title": "Support 🎫", "description": f"<:{neutral['name']}:1560218951475007528> Hilfe", "color": 0x5865F2}],
           "components": [{"type": 1, "components": [{"type": 2, "style": 1, "label": "Öffnen", "custom_id": "create_ticket_1", "emoji": {"name": "🎫"}}]}],
           "mentions": [], "mention_roles": [], "pinned": False, "mention_everyone": False, "tts": False, "timestamp": "2026-01-01T00:00:00+00:00", "edited_timestamp": None, "type": 0, "flags": 0}
    world.stored[old["id"]] = old
    await panel_emojis.remember(ROOM, old["id"], GUILD)
    async def fetch(mid):
        return discord.Message(state=world.bot._connection, channel=world.room, data=json.loads(json.dumps(world.stored[str(mid)])))
    with patch.object(discord.TextChannel, "fetch_message", lambda self, mid: fetch(mid)):
        with patch.object(type(world.bot), "guilds", [world.guild]):
            await panel_emojis.refresh_panels(world.bot)
            new = world.stored[old["id"]]
            shown = json.dumps(new, ensure_ascii=False)
            assert new["flags"] & style.V2 and new["components"][0]["accent_color"] == GREY
            assert mono("ticket") in texts(new)[0] and mono("ticket") in shown and "neutral" not in shown and "🎫" not in shown
            assert "create_ticket_1" in shown
            count = len(world.calls)
            await panel_emojis.refresh_panels(world.bot)
            assert len(world.calls) == count


def route(method, path, url=None):
    return NS(method=method, path=path, url=url or "https://discord.com/api" + path, webhook_token="tok", channel_id=None, guild_id=None)


@pytest.mark.asyncio
async def test_slash_answers_edits_and_followups(world):
    guild_delivery._followups["tok"] = (GUILD, 1e12)
    old = {"flags": 0, "content": "Alt", "embeds": [], "components": [{"type": 1, "components": [{"type": 2, "style": 1, "custom_id": "a", "label": "A"}]}]}
    guild_delivery._interaction_messages["tok"] = (12345, old)
    callback = route("POST", "/interactions/{webhook_id}/{webhook_token}/callback", "https://discord.com/api/interactions/1/tok/callback")

    async def send(target, body):
        packet, finish = await guild_delivery._style(target, {"payload": body}, dm=False)
        finish({"id": "999", "channel_id": "1", "content": "", "embeds": []} if target is not callback else {"resource": {"message": {"id": "999", "channel_id": "1"}}})
        return packet["payload"]
    answer = await send(callback, {"type": 4, "data": {"content": "Hallo", "flags": 64}})
    assert answer["data"]["flags"] == 64 | style.V2 and texts(answer["data"]) == ["Hallo"]
    # Editing the first answer keeps what is not sent again.
    original = route("PATCH", "/webhooks/{webhook_id}/{webhook_token}/messages/{message_id}", "https://discord.com/api/webhooks/1/tok/messages/@original")
    again = await send(original, {"components": [{"type": 1, "components": [{"type": 2, "style": 1, "custom_id": "b", "label": "B"}]}]})
    assert texts(again) == ["Hallo"] and again["content"] is None
    # A button that only changes the text keeps the buttons of its message.
    update = await send(callback, {"type": 7, "data": {"content": "Step 2"}})
    assert texts(update["data"]) == ["Step 2"] and "custom_id" in json.dumps(update["data"])
    follow = await send(route("POST", "/webhooks/{webhook_id}/{webhook_token}"), {"embeds": [{"title": "T"}]})
    assert texts(follow) == ["## T"]
    # Waiting states, modals and autocomplete are no messages.
    for kind in (5, 6, 8, 9):
        body = {"type": kind, "data": {"title": "x", "components": []}}
        assert await send(callback, body) == body
    # A real webhook speaks with its own name and is left alone.
    foreign = route("POST", "/webhooks/{webhook_id}/{webhook_token}")
    foreign.webhook_token = "other"
    assert await send(foreign, {"content": "Hi", "username": "Anonym"}) == {"content": "Hi", "username": "Anonym"}


# ── completeness ────────────────────────────────────────────────────


def test_every_automatic_emoji_has_a_mono_counterpart():
    data = application_emojis.AUTOMATIC
    keys = {e["key"] for e in application_emojis.MANIFEST["emojis"]}
    assert application_emojis.AUTOMATIC_TARGETS <= {k for k in keys if k.startswith("mono_")}
    assert {e["key"] for e in application_emojis.MANIFEST["emojis"] if not e.get("manual_only")} == set(data["keys"])


def test_all_constants_resolve_to_the_new_pack(monkeypatch, world_mapping):
    names = {c for e in application_emojis.MANIFEST["emojis"] if not e.get("manual_only") for c in e["constants"]}
    old = {n: getattr(icons, n) for n in names if not getattr(icons, n).startswith("<:ct_mono_")}
    assert not old


def test_missing_uploads_keep_the_previous_artwork(monkeypatch):
    monkeypatch.setattr(application_emojis, "_cache", lambda *a: fake_cache(skip={"mono_ticket"}))
    code = application_emojis.load_collection()["neutral_ticket"]
    assert "neutral" in code


def test_no_visible_emoji_in_bot_copy_is_unmapped():
    """Scan every string of the bot. Drawing glyphs and image text are listed here."""
    import ast
    import pathlib
    import re
    known = set(application_emojis.AUTOMATIC["unicode"])
    emoji = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF\u231a-\u23ff\u2b50\u2b55\u2b1b\u2b1c]")
    glyphs = set("➜❯▸◈◇▪▫☰☐☑♔♕♖♗♘♙♚♛♜♝♞♟➔➤✉✈❝❞" + "⌘⏎❘❙❚")
    missing = {}
    root = pathlib.Path(__file__).resolve().parents[1]
    for path in root.rglob("*.py"):
        if "tests" in path.parts or path.name in ("sync_emojis.py", "rank_card.py", "level_presets.py", "server_stats_store.py"):
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and isinstance(node.value, str):
                for symbol in emoji.findall(node.value):
                    if symbol not in known and symbol not in glyphs and not "\U0001f3fb" <= symbol <= "\U0001f3ff":
                        missing.setdefault(symbol, set()).add(path.name)
    assert not missing
