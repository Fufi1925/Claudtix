"""Connected AI: full Components V2 designs, shared ticket categories, merged panels."""
import json
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import aiosqlite
import discord
import pytest
import pytest_asyncio
from fastapi import HTTPException

from api import ticket_panels as panels
from api.routes import dashboard_ai as bridge, extras, guilds, tickets
from cogs.commands import ticket_workflow
from test_ai_dashboard import client  # noqa: F401  (shared fixture)
from utils import ai_dashboard as dashboard, ai_server_plan, greet_extras, greet_render, message_layouts as layouts, ticket_settings

DESIGN = {"color": "#101010", "blocks": [
    {"type": "gallery", "images": ["https://example.org/a.png", "https://example.org/b.png"]},
    {"type": "section", "text": "# Support\nWe help you.", "thumbnail": "https://example.org/logo.png"},
    {"type": "divider", "large": True},
    {"type": "text", "text": "**Open**\n{availability}"},
    {"type": "tickets"},
    {"type": "buttons", "buttons": [{"label": "Rules", "url": "https://example.org/rules", "emoji": "📜"}]},
]}


def parts(view):
    return view.to_components()[0]["components"]


# ── the design itself ───────────────────────────────────────────────


def test_every_block_reaches_discord_and_storing_twice_changes_nothing():
    clean = layouts.normalize(DESIGN, slots=("tickets",))
    assert layouts.normalize(json.loads(json.dumps(clean)), slots=("tickets",)) == clean
    buttons = [discord.ui.Button(label=f"T{i}", custom_id=f"create_ticket_{i}") for i in range(7)]
    found = parts(layouts.ticket_view(clean, buttons, ["Support: `1/50`"]))
    # gallery, section, divider, text, two ticket rows, link row in exactly this order
    assert [c["type"] for c in found] == [12, 9, 14, 10, 1, 1, 1]
    assert len(found[0]["items"]) == 2
    assert found[1]["accessory"]["media"]["url"].endswith("logo.png")
    assert "Support: `1/50`" in found[3]["content"]
    assert [b["custom_id"] for row in found[4:6] for b in row["components"]] == [f"create_ticket_{i}" for i in range(7)]


def test_missing_ticket_slot_is_added_and_dropdown_works():
    clean = layouts.normalize({"blocks": [{"type": "text", "text": "Hi"}]}, slots=("tickets",))
    assert clean["blocks"][-1] == {"type": "tickets"}
    select = discord.ui.Select(custom_id="create_ticket_select", options=[discord.SelectOption(label="A", value="1")])
    assert parts(layouts.ticket_view(clean, [select]))[-1]["components"][0]["custom_id"] == "create_ticket_select"


@pytest.mark.parametrize("blocks", [
    [], [{"type": "divider"}], [{"type": "html", "text": "x"}], [{"type": "text", "text": "@everyone"}],
    [{"type": "text", "text": "x", "custom_id": "t_close"}], [{"type": "image", "url": "http://example.org/a.png"}],
    [{"type": "buttons", "buttons": [{"label": "x", "url": "javascript:alert(1)"}]}],
    [{"type": "buttons", "buttons": [{"label": "x", "url": "https://user:pw@example.org"}]}],
    [{"type": "section", "text": "x"}], [{"type": "text", "text": "x" * 2100}] * 2,
    [{"type": "text", "text": "x"}] * 21, [{"type": "tickets"}, {"type": "text", "text": "x"}],
    [{"type": "text", "text": "x"}, *[{"type": "buttons", "buttons": [{"label": "x", "url": "https://example.org"}] * 5}] * 7],
])
def test_bad_designs_are_refused(blocks):
    with pytest.raises(ValueError):
        layouts.normalize({"blocks": blocks})


def test_only_panels_store_a_ticket_design():
    assert ticket_settings.validate({"layout": DESIGN})["layout"]["blocks"][4] == {"type": "tickets"}
    assert ticket_settings.validate({"layout": None}) == {}
    with pytest.raises(ValueError):
        ticket_settings.validate({"layout": DESIGN}, category=True)


# ── tickets with the real storage ───────────────────────────────────


@pytest_asyncio.fixture
async def shop(client, monkeypatch, tmp_path):
    path = str(tmp_path / "ticket.db")
    db = await aiosqlite.connect(path)
    db.row_factory = aiosqlite.Row
    await panels.ensure_schema(db)
    monkeypatch.setattr(tickets, "DB", path)
    monkeypatch.setattr(tickets, "_db", AsyncMock(return_value=db))
    monkeypatch.setattr(tickets.feature_gates, "has_premium_access", lambda *a, **k: True)
    perms = client.perms
    perms.manage_roles = perms.embed_links = True
    home = NS(id=700000000000000001, name="Support-Tickets", permissions_for=lambda m: perms, category_id=None, type="category")
    client.guild.categories = [home]
    client.guild.default_role = NS(id=42)
    client.guild.owner_id = 1
    client.guild.create_category = AsyncMock(side_effect=lambda name, **k: NS(id=700000000000000002, name=name, permissions_for=lambda m: perms))
    client.guild.create_text_channel = AsyncMock(return_value=client.channel)
    client.channel.mention = "#c"
    client.channel.send = AsyncMock(side_effect=lambda **k: NS(id=900000000000000001, jump_url="link"))
    client.channel.fetch_message = AsyncMock(return_value=NS(delete=AsyncMock()))
    client.bot.add_view = lambda *a, **k: None
    client.d.mode = "full"

    async def panel(name, types, discord_category=home.id, **settings):
        pid = await panels.create_panel(db, 42, name)
        await panels.update_panel(db, 42, pid, {"channel_id": str(client.channel.id), **settings})
        for kind in types:
            await panels.upsert_category(db, 42, pid, {"name": kind, "discord_category_id": str(discord_category), "staff_roles": ["5"]})
        return pid

    async def call(action, module="tickets", **kwargs):
        client.d.last_write = 0
        return await client.call(action, module, **kwargs)
    yield NS(db=db, panel=panel, call=call, home=home, client=client, list=lambda: panels.list_panels(db, 42))
    await db.close()


@pytest.mark.asyncio
async def test_new_topics_go_into_the_same_panel_and_discord_category(shop):
    await shop.panel("Support", ["Frage"])
    result = await shop.call("update", panel="Support", changes={"categories": [
        {"add": True, "name": "Bewerbung", "emoji": "📝", "button_style": 3},
        {"add": True, "name": "Partner", "discord_category": "support-tickets"},
        {"category": "Frage", "emoji": "❓"}]})
    assert result["status"] == "applied" and result["output"]["result"]["verified"]
    listed = await shop.list()
    assert len(listed) == 1
    assert [c["name"] for c in listed[0]["categories"]] == ["Frage", "Bewerbung", "Partner"]
    assert {c["discord_category_id"] for c in listed[0]["categories"]} == {str(shop.home.id)}
    shop.client.guild.create_category.assert_not_awaited()
    for bad in ([{"add": True, "name": "frage"}], [{"add": True}], [{"add": True, "name": "X", "discord_category": "gibt es nicht"}],
                [{"category": "Frage", "add": True, "name": "X"}]):
        with pytest.raises(HTTPException):
            await shop.call("update", panel="Support", changes={"categories": bad})


@pytest.mark.asyncio
async def test_a_full_design_is_saved_sent_and_can_be_undone(shop):
    await shop.panel("Support", ["Frage", "Bug"])
    result = await shop.call("update", panel="Support", changes={"layout": DESIGN})
    assert result["output"]["verified"]
    await shop.call("send_panel", panel="Support")
    sent = shop.client.channel.send.await_args.kwargs
    assert [c["type"] for c in parts(sent["view"])] == [12, 9, 14, 10, 1, 1]
    assert not sent["allowed_mentions"].everyone and not sent["allowed_mentions"].roles
    note = await shop.call("update", panel="Support", changes={"embed_title": "Neu"})
    assert "layout" in note["output"]["note"]
    read = await shop.call("read")
    assert read["panels"][0]["layout"]["blocks"][4] == {"type": "tickets"}
    settings = await shop.call("update", panel="Support", changes={"settings": {"ticket_limit": 2}})
    assert settings["output"]["verified"] and (await shop.list())[0]["settings"]["layout"]
    await shop.call("update", panel="Support", changes={"layout": None})
    assert "layout" not in (await shop.list())[0]["settings"]
    await shop.call("send_panel", panel="Support")
    assert "## Neu" in str(shop.client.channel.send.await_args.kwargs["view"].to_components())


@pytest.mark.asyncio
async def test_several_panels_become_one_without_losing_anything(shop):
    target = await shop.panel("Support", ["Frage"], settings={"prefix": "hilfe"})
    await shop.panel("Bewerbung", ["Team"], staff_roles=["9"], settings={"ticket_limit": 1},
                     ticket_welcome_title="Hallo Bewerber", ticket_questions=[{"label": "Alter?", "type": "short"}])
    await shop.panel("Partner", ["Partnerschaft"])
    await shop.db.execute("UPDATE ticket_panels SET message_id=77 WHERE name='Partner'")
    ids = {c["name"]: c["category_id"] for p in await shop.list() for c in p["categories"]}
    await shop.db.execute("INSERT INTO open_tickets(channel_id,guild_id,category_db_id) VALUES(1,42,?)", (ids["Team"],))
    await shop.db.commit()
    result = await shop.call("merge_tickets", "assistant", panel="Support", sources=["Bewerbung", "Partner"])
    assert result["output"]["ticket_types"] == ["Frage", "Team", "Partnerschaft"]
    assert not result["output"]["messages_to_delete_by_hand"]
    listed = await shop.list()
    assert [p["panel_id"] for p in listed] == [target]
    moved = {c["name"]: c for c in listed[0]["categories"]}
    assert {n: c["category_id"] for n, c in moved.items()} == ids
    assert moved["Team"]["open_tickets"] == 1 and moved["Team"]["staff_roles"] == ["5", "9"]
    assert moved["Team"]["ticket_welcome_title"] == "Hallo Bewerber"
    assert moved["Team"]["settings"]["ticket_limit"] == 1
    # The old panel used the default prefix; it must not follow the new panel.
    assert moved["Team"]["settings"]["prefix"] == "ticket"
    assert moved["Team"]["settings"]["opening_questions"][0]["label"] == "Alter?"
    with pytest.raises(HTTPException):
        await shop.call("merge_tickets", "assistant", panel="Support", sources=["Support"])


@pytest.mark.asyncio
async def test_a_conflicting_merge_changes_nothing(shop):
    await shop.panel("A", ["Frage"])
    await shop.panel("B", ["frage"])
    with pytest.raises(HTTPException) as error:
        await shop.call("merge_tickets", "assistant", panel="A", sources=["B"])
    assert "different names" in error.value.detail
    assert len(await shop.list()) == 2


@pytest.fixture
def staff(shop):
    class Role(NS):
        def __lt__(self, other):
            return self.id < other.id

        def __gt__(self, other):
            return self.id > other.id
        __hash__ = object.__hash__
    role = Role(id=500000000000000005, name="Staff", managed=False, is_default=lambda: False)
    top = Role(id=600000000000000006)
    class Principal(NS):
        __hash__ = object.__hash__
    guild = shop.client.guild
    guild.roles = [role]
    guild.get_role = lambda rid: role if rid == role.id else None
    guild.me = Principal(guild_permissions=shop.client.perms, top_role=top, id=2)
    guild.fetch_member = AsyncMock(return_value=Principal(id=1, guild_permissions=shop.client.perms, top_role=top))
    guild.default_role = Principal(id=42)
    return role


@pytest.mark.asyncio
async def test_setup_creates_one_panel_with_types_and_reuses_the_discord_category(shop, staff):
    setup = dict(name="Hilfe", role="Staff", channel="counting", types=["Frage", "Bug", "Partner"], category="Support-Tickets")
    result = await shop.call("setup_support", "assistant", **setup)
    assert result["status"] == "applied"
    listed = await shop.list()
    assert len(listed) == 1 and [c["name"] for c in listed[0]["categories"]] == ["Frage", "Bug", "Partner"]
    assert {c["discord_category_id"] for c in listed[0]["categories"]} == {str(shop.home.id)}
    shop.client.guild.create_category.assert_not_awaited()
    with pytest.raises(HTTPException) as error:
        await shop.call("setup_support", "assistant", name="Zweites", role="Staff", channel="counting")
    assert "Add ticket types" in error.value.detail
    await shop.call("setup_support", "assistant", name="Zweites", role="Staff", channel="counting", separate="yes")
    listed = await shop.list()
    assert len(listed) == 2 and listed[1]["categories"][0]["discord_category_id"] == str(shop.home.id)
    shop.client.guild.create_category.assert_not_awaited()


@pytest.mark.asyncio
async def test_repair_gives_the_new_type_a_working_discord_category(shop, staff):
    await shop.panel("Leer", [])
    await shop.call("repair_tickets", "assistant", panel="Leer", role="Staff")
    created = (await shop.list())[0]["categories"][0]
    assert created["discord_category_id"] == "700000000000000002"


@pytest.mark.asyncio
async def test_a_plan_with_a_panel_per_topic_is_refused(client):
    step = dict(kind="setup_support", name="A", role="Staff", channel="a")
    with pytest.raises(HTTPException) as error:
        await ai_server_plan.prepare(client.bot, client.d, {"steps": [step, dict(step, name="B", channel="b")]})
    assert "types" in error.value.detail


@pytest.mark.asyncio
async def test_the_minute_refresh_keeps_the_design(monkeypatch):
    message = NS(edit=AsyncMock())
    channel = NS(fetch_message=AsyncMock(return_value=message))
    guild = NS(id=42, get_channel=lambda i: channel)
    panel = dict(panel_id=1, guild_id=42, channel_id=3, message_id=4, name="S", embed_title="S", embed_description="", embed_color=None, embed_image_url=None, embed_thumbnail_url=None)
    db = NS(fetchone=lambda sql, *a: {"n": 2} if "COUNT" in sql else {"name": "x"},
            fetchall=lambda sql, *a: [panel] if "ticket_panels" in sql else [dict(category_id=9, name="Frage", emoji="")])
    controls = NS(children=[discord.ui.Button(label="Frage", custom_id="create_ticket_9")])
    cog = NS(db=db, bot=NS(get_guild=lambda i: guild), preferences=lambda *a: ticket_settings.DEFAULTS, create_panel_view_async=AsyncMock(return_value=controls))
    from utils import guild_modules
    monkeypatch.setattr(guild_modules, "is_enabled", lambda *a: True)
    settings = ticket_settings.resolve(ticket_settings.validate({"layout": DESIGN}))
    monkeypatch.setattr(ticket_workflow.ticket_settings, "sync_settings", lambda *a: settings)
    await ticket_workflow.refresh_panels(cog)
    found = parts(message.edit.await_args.kwargs["view"])
    assert found[0]["type"] == 12 and "`2/50`" in found[3]["content"]
    assert found[4]["components"][0]["custom_id"] == "create_ticket_9"


# ── greetings, sticky and posts ─────────────────────────────────────


def someone():
    guild = NS(name="Wolke", id=42, member_count=12, icon=None, members=[])
    return NS(name="alex", display_name="Alex", id=7, mention="<@7>", guild=guild, joined_at=None, created_at=None,
              display_avatar=NS(url="https://cdn.example.org/alex.png"))


GREETING = {"color": "none", "blocks": [
    {"type": "section", "text": "# Hey {user}\nMitglied {server_membercount}", "thumbnail": "{user_avatar}"}, {"type": "banner"}]}


def test_greeting_fills_names_picture_and_banner():
    clean = layouts.normalize(GREETING, slots=("banner",), dynamic=True)
    payload = greet_render.message_payload({"layout": clean}, someone(), NS(filename="welcome.gif"))
    section, banner = parts(payload["view"])
    assert section["components"][0]["content"] == "# Hey <@7>\nMitglied 12"
    assert section["accessory"]["media"]["url"] == "https://cdn.example.org/alex.png"
    assert banner["items"][0]["media"]["url"] == "attachment://welcome.gif"
    assert payload["file"].filename == "welcome.gif" and not payload["allowed_mentions"].everyone
    goodbye = greet_extras.message_payload({"leave_layout": clean, "leave_auto_delete_duration": 5}, someone())
    assert goodbye["delete_after"] == 5 and "file" not in goodbye


@pytest.mark.asyncio
async def test_welcome_design_is_stored_next_to_the_classic_message(client, monkeypatch, tmp_path):
    monkeypatch.setattr(greet_extras, "GREET_DB", str(tmp_path / "greet.db"))
    cfg = guilds.WelcomeConfig(guild_id=42, welcome_type="embed", channel_id=str(client.channel.id), embed_data=guilds.WelcomeEmbedData(title="Alt"))
    monkeypatch.setattr(guilds, "get_guild_welcome", AsyncMock(return_value=cfg))
    classic = AsyncMock()
    monkeypatch.setattr(guilds, "patch_guild_welcome", classic)
    client.d.mode = "full"
    result = await client.call("update", "welcome", changes={"layout": GREETING})
    assert result["output"]["verified"]
    classic.assert_not_awaited()
    assert (await greet_extras.get(42))["welcome_layout"]["blocks"][1] == {"type": "banner"}
    # The dashboard form saves its own fields and keeps the design.
    await greet_extras.save(42, {"welcome_image_enabled": False})
    assert (await greet_extras.get(42))["welcome_layout"]
    client.d.last_write = 0
    await client.call("update", "welcome", changes={"layout": None})
    assert (await greet_extras.get(42))["welcome_layout"] is None


@pytest.mark.asyncio
async def test_sticky_takes_a_design_or_text(client, monkeypatch):
    save = AsyncMock(return_value={})
    monkeypatch.setattr(extras, "set_sticky", save)
    monkeypatch.setattr(extras, "get_sticky", AsyncMock(return_value={"entries": []}))
    client.d.mode = "full"
    design = {"blocks": [{"type": "text", "text": "# Regeln"}, {"type": "divider"}]}
    await client.call("update", "sticky", changes={"channel": "counting", "layout": design})
    assert save.await_args.args[1]["payload"]["kind"] == "v2"
    client.d.last_write = 0
    with pytest.raises(HTTPException):
        await client.call("update", "sticky", changes={"channel": "counting", "layout": design, "message": "x"})


def test_posts_take_the_new_blocks_and_explain_mistakes():
    post = dict(action="post", channel_id="1" * 18)
    op = bridge._discord_op(dict(post, layout={"kind": "v2", "blocks": [DESIGN["blocks"][0], DESIGN["blocks"][1]]}))
    assert [b["type"] for b in op["layout"]["blocks"]] == ["gallery", "section"]
    with pytest.raises(HTTPException) as error:
        bridge._discord_op(dict(post, layout={"kind": "v2", "blocks": [{"type": "section", "text": "x"}]}))
    assert error.value.detail == "Invalid Components V2 layout: A section needs one thumbnail or one button"


def test_catalog_describes_designs_and_types():
    data = dashboard.catalog()
    assert set(layouts._FIELDS) == set(data["layout"]["blocks"])
    assert "add" in data["ticket_categories"]["item"] and "discord_category" in data["ticket_categories"]["item"]
