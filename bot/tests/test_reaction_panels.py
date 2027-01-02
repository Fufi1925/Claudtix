#!/usr/bin/env python3
"""Role panels: reactions, buttons and menus give exactly the roles they offer.

Run:  python3 tests/test_reaction_panels.py
"""
import os
import sqlite3
import sys
import tempfile
import types
import unittest
from contextlib import closing
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import discord  # noqa: E402

from cogs.commands.reactionroles import ReactionRoles  # noqa: E402
from utils import ai_reactionroles, guild_locale, guild_modules, reaction_role_service as service, reaction_role_store as store  # noqa: E402

GID, CHANNEL, OTHER, A, B, C, HIGH = 100000000000000001, 200000000000000001, 200000000000000002, 500000000000000001, 500000000000000002, 500000000000000003, 500000000000000009


def refused(status, code=0):
    kind = {403: discord.Forbidden, 404: discord.NotFound}.get(status, discord.HTTPException)
    return kind(types.SimpleNamespace(status=status, reason="x"), {"code": code, "message": "x"})


class Role:
    def __init__(self, rid, position=1, **rights):
        self.id, self.position, self.managed, self.name, self.mention, self.members = rid, position, False, f"Rolle {rid % 10}", f"<@&{rid}>", []
        self.color, self.permissions = types.SimpleNamespace(value=0), discord.Permissions(**rights)

    def is_default(self): return False
    def __ge__(self, other): return self.position >= other.position
    def __lt__(self, other): return self.position < other.position


class Member:
    def __init__(self, guild, uid):
        self.guild, self.id, self.bot, self.roles, self.mail, self.error, self.calls = guild, uid, False, [], [], None, 0
        self.guild_permissions, self.top_role, self.mention = discord.Permissions.all(), Role(9, 40), f"<@{uid}>"
        guild.people[uid] = self

    async def _do(self, roles):
        if self.error:
            raise self.error
        self.calls += 1
        self.roles = roles

    async def add_roles(self, *roles, reason=None): await self._do(self.roles + list(roles))
    async def remove_roles(self, *roles, reason=None): await self._do([role for role in self.roles if role not in roles])
    async def edit(self, *, roles, reason=None): await self._do(list(roles))
    async def send(self, view=None, **_): self.mail.append(str(view.to_components()))

    @property
    def ids(self): return sorted(role.id for role in self.roles)


class Message:
    def __init__(self, channel, mid): self.channel, self.id, self.marks, self.taken, self.view, self.edits = channel, mid, [], [], None, 0

    @property
    def reactions(self): return [types.SimpleNamespace(emoji=emoji, me=True) for emoji in self.marks]

    def _there(self):
        if self.id not in self.channel.messages:
            raise refused(404, 10008)
        return self.channel.messages[self.id]

    async def add_reaction(self, emoji):
        if emoji == "🚫":
            raise refused(400, 10014)
        self._there().marks.append(emoji)

    async def remove_reaction(self, emoji, member):
        message = self._there()
        if member.id == 7:
            message.marks.remove(emoji)
        else:
            message.taken.append((emoji, member.id))

    async def clear_reaction(self, emoji): self._there().marks.remove(emoji)
    async def delete(self): self.channel.messages.pop(self._there().id)

    async def edit(self, *, view, **_):
        message = self._there()
        message.view, message.edits = view, message.edits + 1


class Channel:
    def __init__(self, cid):
        self.id, self.name, self.messages, self.allowed, self.last_message_id, self.fetched = cid, f"kanal-{cid % 10}", {}, discord.Permissions.all(), None, 0

    def permissions_for(self, _): return self.allowed
    def get_partial_message(self, mid): return Message(self, mid)

    async def send(self, *, view, **_):
        message = Message(self, 900000000000000000 + len(self.messages) + self.id % 10 * 100 + self.fetched)
        self.fetched += 1
        message.view, self.messages[message.id] = view, message
        return message

    async def fetch_message(self, mid):
        self.fetched += 1
        if mid not in self.messages:
            raise refused(404, 10008)
        return self.messages[mid]


class Guild:
    def __init__(self):
        self.id, self.name, self.owner_id, self.icon, self.member_count, self.people = GID, "Test", 1, None, 5, {}
        self.by_id = {rid: Role(rid) for rid in (A, B, C)} | {HIGH: Role(HIGH, 99)}
        self.text_channels = [Channel(CHANNEL), Channel(OTHER)]
        self.me = types.SimpleNamespace(guild_permissions=discord.Permissions.all(), top_role=Role(3, 50))

    @property
    def roles(self): return list(self.by_id.values())
    def get_member(self, uid): return self.people.get(uid)
    def get_role(self, rid): return self.by_id.get(rid)
    def get_channel_or_thread(self, cid): return next((channel for channel in self.text_channels if channel.id == cid), None)


def controls(view):
    return [item for item in view.walk_children() if isinstance(item, (discord.ui.Button, discord.ui.Select))]


class Base(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for target, name, value in ((store, "DB_PATH", f"{folder.name}/rr.db"), (store, "SELFROLES_DB", f"{folder.name}/selfroles.db"), (guild_modules, "_disabled", set())):
            patcher = patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        guild_locale._languages[GID] = "de"
        self.addCleanup(guild_locale._languages.pop, GID, None)
        self.guild = Guild()
        self.channel, self.other = self.guild.text_channels
        self.bot = types.SimpleNamespace(get_guild=lambda gid: self.guild, guilds=[self.guild], user=types.SimpleNamespace(id=7), get_cog=lambda _: self.cog)
        self.owner, self.member = Member(self.guild, 1), Member(self.guild, 2)
        await self.restart()

    async def restart(self):
        self.cog = ReactionRoles(self.bot)
        self.engine = self.cog.engine
        await self.engine.load()

    async def create(self, kind="button", pairs=(A, B, C), **values):
        rows = [{"role_id": str(rid), "emoji": emoji} for rid, emoji in zip(pairs, ("🎮", "❤️", "⭐"))]
        return await self.engine.save(self.guild, self.owner, {"kind": kind, "channel_id": str(CHANNEL), "roles": rows, **values})

    async def change(self, panel, **values): return await self.engine.save(self.guild, self.owner, values, panel["panel_id"])

    def message(self, panel): return self.guild.get_channel_or_thread(panel["channel_id"]).messages.get(panel["message_id"])

    async def react(self, panel, emoji, *, add=True, member=None):
        member = member or self.member
        payload = types.SimpleNamespace(guild_id=GID, message_id=panel["message_id"], channel_id=CHANNEL, user_id=member.id, member=member if add else None, emoji=emoji)
        await (self.cog.on_raw_reaction_add if add else self.cog.on_raw_reaction_remove)(payload)

    async def click(self, panel, custom_id, *values, mine=False):
        """Returns the private answer as a view."""
        channel = types.SimpleNamespace(id=CHANNEL)
        interaction = types.SimpleNamespace(
            type=discord.InteractionType.component, guild=self.guild, guild_id=GID, user=self.member, data={"custom_id": custom_id, "values": [str(value) for value in values]},
            message=types.SimpleNamespace(id=1 if mine else panel["message_id"], channel=channel), response=types.SimpleNamespace(defer=AsyncMock()),
            followup=types.SimpleNamespace(send=AsyncMock()), edit_original_response=AsyncMock())
        await self.cog.on_interaction(interaction)
        interaction.response.defer.assert_awaited_once()
        return (interaction.edit_original_response if mine else interaction.followup.send).await_args.kwargs["view"]


class Posting(Base):
    async def test_every_kind_posts_a_message_that_works(self):
        buttons, menu, reaction = [await self.create(kind) for kind in store.KINDS[1:] + store.KINDS[:1]]
        self.assertEqual([item.custom_id for item in controls(self.message(buttons).view)], [f"rolepick:{rid}" for rid in (A, B, C)])
        select = controls(self.message(menu).view)[0]
        self.assertEqual((select.custom_id, select.min_values, select.max_values, len(select.options)), ("selfroles_pick", 0, 3, 3))
        self.assertEqual((controls(self.message(reaction).view), self.message(reaction).marks), ([], ["🎮", "❤️", "⭐"]))
        self.assertIn(f"🎮 <@&{A}>", str(self.message(reaction).view.to_components()))

    async def test_a_wrong_emoji_leaves_nothing_behind(self):
        with self.assertRaises(store.PanelError) as error:
            await self.create("reaction", roles=[{"role_id": str(A), "emoji": "🎮"}, {"role_id": str(B), "emoji": "🚫"}])
        self.assertEqual((error.exception.code, self.channel.messages, store.panels(GID)), ("emoji", {}, []))

    async def test_an_existing_message_only_gets_reactions(self):
        self.channel.messages[42] = Message(self.channel, 42)
        panel = await self.create("reaction", own=False, message_id="42")
        self.assertEqual((panel["own"], self.channel.messages[42].marks), (False, ["🎮", "❤️", "⭐"]))
        for values in ({"kind": "button"}, {"kind": "reaction"}, {"kind": "reaction", "message_id": "43"}):
            with self.assertRaises(store.PanelError):
                await self.create(own=False, **{"message_id": "42", **values})
        await self.engine.delete(self.guild, panel["panel_id"])
        self.assertEqual((self.channel.messages[42].marks, store.panels(GID)), ([], []))

    async def test_impossible_panels_are_refused_before_posting(self):
        cases = [({"roles": []}, "no_roles"), ({"roles": [{"role_id": str(A)}, {"role_id": str(A)}]}, "duplicate"), ({"kind": "reaction", "roles": [{"role_id": str(A)}]}, "emoji"),
                 ({"kind": "reaction", "roles": [{"role_id": str(A), "emoji": "❤️"}, {"role_id": str(B), "emoji": "❤"}]}, "duplicate"), ({"roles": [{"role_id": str(HIGH)}]}, "role_high"),
                 ({"roles": [{"role_id": "5"}]}, "role_missing"), ({"kind": "x"}, "invalid"), ({"max_roles": 26}, "invalid"), ({"channel_id": "5"}, "channel_missing"),
                 ({"required_roles": [str(A)], "blocked_roles": [str(A)]}, "duplicate"), ({"card": {"color": "rot"}}, "card"), ({"roles": [{"role_id": str(A), "emoji": "abc"}]}, "emoji")]
        for values, code in cases:
            with self.assertRaises(store.PanelError) as error:
                await self.create(**values)
            self.assertEqual(error.exception.code, code, values)
        self.owner.id, self.guild.by_id[B] = 2, Role(B, 1, administrator=True)
        self.owner.guild_permissions = discord.Permissions(manage_roles=True)
        with self.assertRaises(store.PanelError) as error:
            await self.create()
        self.assertEqual((error.exception.code, self.channel.messages), ("role_power", {}))

    async def test_editing_touches_only_what_changed(self):
        panel = await self.create("reaction")
        await self.change(panel, name="Spiele", removable=False)
        self.assertEqual(self.message(panel).edits, 0)
        await self.change(panel, roles=[{"role_id": str(A), "emoji": "🎮"}, {"role_id": str(B), "emoji": "🔔"}])
        self.assertEqual((self.message(panel).edits, self.message(panel).marks), (1, ["🎮", "🔔"]))
        await self.change(panel, kind="menu")
        self.assertEqual((self.message(panel).marks, len(controls(self.message(panel).view))), ([], 1))
        moved = await self.change(panel, channel_id=str(OTHER))
        self.assertEqual((self.channel.messages, moved["channel_id"], len(self.other.messages)), ({}, OTHER, 1))

    async def test_a_deleted_message_is_named_and_can_be_sent_again(self):
        panel = await self.create()
        self.channel.messages.clear()
        await self.cog.on_raw_message_delete(types.SimpleNamespace(guild_id=GID, message_id=panel["message_id"]))
        self.assertEqual((await service.overview(self.bot, self.guild))["panels"][0]["problems"], ["message_gone"])
        fresh = await self.engine.resend(self.guild, panel["panel_id"])
        self.assertEqual((fresh["panel_id"], fresh["gone"], len(self.channel.messages)), (panel["panel_id"], False, 1))
        # Deleted while the bot was away: editing notices it.
        self.channel.messages.clear()
        self.assertTrue((await self.change(panel, card={"title": "Neu"}))["gone"])

    async def test_check_repairs_reactions(self):
        panel = await self.create("reaction")
        self.message(panel).marks.remove("⭐")
        self.assertEqual(await self.engine.check(self.guild), {"checked": 1, "repaired": 1, "gone": 0})
        self.assertIn("⭐", self.message(panel).marks)


class Picking(Base):
    async def test_reactions_give_and_take(self):
        panel = await self.create("reaction")
        await self.react(panel, "❤")
        self.assertEqual((self.member.ids, len(self.member.mail)), ([B], 1), "the variation mark does not matter")
        await self.react(panel, "😀")
        await self.react(panel, "❤️", add=False)
        self.assertEqual(self.member.ids, [])
        await self.change(panel, removable=False)
        await self.react(panel, "🎮")
        await self.react(panel, "🎮", add=False)
        self.assertEqual(self.member.ids, [A])

    async def test_direct_messages_can_be_switched_off(self):
        store.set_dm(GID, False)
        await self.react(await self.create("reaction"), "🎮")
        self.assertEqual((self.member.ids, self.member.mail), ([A], []))

    async def test_single_choice_swaps_role_and_reaction(self):
        panel = await self.create("reaction", mode="single")
        await self.react(panel, "🎮")
        await self.react(panel, "⭐")
        self.assertEqual((self.member.ids, self.message(panel).taken), ([C], [("🎮", 2)]))
        # Discord reports the removal the bot did itself.
        self.member.roles.append(self.guild.by_id[A])
        await self.react(panel, "🎮", add=False)
        self.assertEqual(self.member.ids, [A, C])

    async def test_conditions_and_pause(self):
        panel = await self.create("reaction", required_roles=[str(C)], blocked_roles=[str(B)], roles=[{"role_id": str(A), "emoji": "🎮"}])
        await self.react(panel, "🎮")
        self.assertEqual((self.member.ids, self.message(panel).taken), ([], [("🎮", 2)]))
        self.member.roles = [self.guild.by_id[C]]
        await self.react(panel, "🎮")
        self.assertEqual(self.member.ids, [A, C])
        self.member.roles = [self.guild.by_id[C], self.guild.by_id[B]]
        await self.react(panel, "🎮")
        self.assertEqual(self.member.ids, [B, C])
        self.member.roles = [self.guild.by_id[C]]
        await self.change(panel, enabled=False)
        await self.react(panel, "🎮")
        self.assertEqual(self.member.ids, [C])

    async def test_buttons_toggle_and_respect_the_limit(self):
        panel = await self.create(max_roles=2)
        for rid in (A, B):
            await self.click(panel, f"rolepick:{rid}")
        self.assertIn("höchstens 2 Rollen", str((await self.click(panel, f"rolepick:{C}")).to_components()))
        self.assertEqual(self.member.ids, [A, B])
        await self.click(panel, f"rolepick:{A}")
        self.assertEqual(self.member.ids, [B])
        await self.click(panel, f"rolepick:{HIGH}")
        self.assertEqual(self.member.ids, [B], "only roles of the panel")

    async def test_the_public_menu_adds_and_the_private_one_shows_and_removes(self):
        panel = await self.create("menu")
        await self.click(panel, "selfroles_pick", A)
        answer = await self.click(panel, "selfroles_pick", B, HIGH)
        self.assertEqual(self.member.ids, [A, B], "a new pick never takes another role away")
        mine = controls(answer)[0]
        self.assertEqual([option.default for option in mine.options], [True, True, False])
        answer = await self.click(panel, mine.custom_id, C, mine=True)
        self.assertEqual((self.member.ids, self.member.calls), ([C], 3), "three changes are one request")
        self.assertEqual([option.default for option in controls(answer)[0].options], [False, False, True])
        await self.change(panel, removable=False)
        await self.click(panel, mine.custom_id, mine=True)
        self.assertEqual(self.member.ids, [C])

    async def test_refusals_reach_the_member(self):
        panel = await self.create()
        self.member.error = refused(403)
        self.assertIn("Rollen verwalten", str((await self.click(panel, f"rolepick:{A}")).to_components()))
        self.member.error, self.guild.by_id[A].position = None, 99
        self.assertIn("über der Bot-Rolle", str((await self.click(panel, f"rolepick:{A}")).to_components()))
        self.assertIn("nicht mehr aktiv", str((await self.click({"message_id": 5}, "selfroles_pick", A)).to_components()))

    async def test_a_deleted_role_disappears_from_the_message(self):
        panel = await self.create("menu")
        del self.guild.by_id[A]
        self.assertEqual([row["problem"] for row in (await service.overview(self.bot, self.guild))["panels"][0]["roles"]], ["role_missing", None, None])
        await self.change(panel, card={"title": "Neu"})
        self.assertEqual(len(controls(self.message(panel).view)[0].options), 2)


class Former(Base):
    async def old(self):
        with closing(sqlite3.connect(store.DB_PATH)) as db, db:
            for table in ("reaction_roles", "reaction_panels"):
                db.execute(f"DROP TABLE IF EXISTS {table}")
            db.execute("CREATE TABLE reaction_roles (guild_id INTEGER, message_id INTEGER, emoji TEXT, role_id INTEGER)")
            db.executemany("INSERT INTO reaction_roles VALUES (?,?,?,?)", [(GID, 300000000000000001, "🎮", A), (GID, 300000000000000001, "❤️", B), (GID, 300000000000000002, "⭐", C)])
        with closing(sqlite3.connect(store.SELFROLES_DB)) as db, db:
            db.execute("CREATE TABLE selfrole_panels (guild_id INTEGER, message_id INTEGER, role_id INTEGER, label TEXT, emoji TEXT, PRIMARY KEY (guild_id, message_id, role_id))")
            db.executemany("INSERT INTO selfrole_panels VALUES (?,?,?,?,?)", [(GID, 300000000000000003, A, "Spiele", "🎮"), (GID, 300000000000000003, B, "News", "")])
        await self.restart()

    async def test_former_entries_work_at_once_and_only_once(self):
        await self.old()
        self.assertEqual(sorted((panel["kind"], panel["own"], len(panel["roles"])) for panel in store.panels(GID)), [("menu", True, 2), ("reaction", False, 1), ("reaction", False, 2)])
        await self.react({"message_id": 300000000000000001}, "🎮")
        await self.click({"message_id": 300000000000000003}, "selfroles_pick", B)
        self.assertEqual(self.member.ids, [A, B])
        self.assertEqual(self.engine.find(GID, 300000000000000001)["channel_id"], CHANNEL, "the event tells the channel")
        panel = self.engine.find(GID, 300000000000000003)
        await self.engine.delete(self.guild, panel["panel_id"])
        await self.restart()
        self.assertEqual(len(store.panels(GID)), 2)

    async def test_the_channel_is_found_and_a_lost_message_is_named(self):
        await self.old()
        self.other.messages[300000000000000002] = Message(self.other, 300000000000000002)
        await self.engine.locate(self.guild)
        found = {panel["message_id"]: (panel["channel_id"], panel["gone"]) for panel in store.panels(GID)}
        self.assertEqual((found[300000000000000002], found[300000000000000001]), ((OTHER, False), (None, True)))

    async def test_a_lost_foreign_message_becomes_an_own_one(self):
        await self.old()
        panel = self.engine.find(GID, 300000000000000001)
        await self.engine.deleted(GID, [300000000000000001])
        await self.change(panel, channel_id=str(CHANNEL))
        store.located(GID, 300000000000000001, CHANNEL)
        store.lost(GID, [300000000000000001])
        fresh = await self.engine.resend(self.guild, panel["panel_id"])
        self.assertEqual((fresh["own"], self.message(fresh).marks), (True, ["🎮", "❤️"]))

    async def test_another_bot_puts_reactions_on_its_copy(self):
        panel = await self.create("reaction")
        copy = self.channel.messages[77] = Message(self.channel, 77)
        with store.connect() as db:
            db.execute("UPDATE reaction_panels SET message_id=77")
        await self.engine.moved(GID, {panel["message_id"]: 77})
        self.assertEqual(copy.marks, ["🎮", "❤️", "⭐"])


    async def test_a_bot_change_finds_and_moves_the_panel(self):
        from utils import custom_bot_panels as moving
        panel = await self.create("menu")
        home = os.getcwd()
        self.addCleanup(os.chdir, home)
        os.chdir(os.path.dirname(store.DB_PATH))
        os.makedirs("db", exist_ok=True)
        entry = moving._references(GID)[str(panel["message_id"])]
        self.assertEqual((entry["channel"], entry["display"]), (str(CHANNEL), True))
        moving._replace_references(panel["message_id"], 88, entry["places"])
        await self.engine.load(GID)
        self.assertEqual(self.engine.find(GID, 88)["panel_id"], panel["panel_id"])


class Assistant(Base):
    async def test_connected_ai_creates_changes_and_removes(self):
        from fastapi import HTTPException
        from utils import ai_dashboard
        validate = lambda rows: ai_dashboard.validate("reactionroles", {"panels": rows})
        new = {"channel": "kanal-1", "kind": "button", "title": "Spiele", "roles": [{"role": "Rolle 1", "emoji": "🎮", "style": 3}, {"role": str(B)}]}
        validate([new])
        for wrong in ({"kind": "button"}, {**new, "message_link": "x"}, {"panel": "x", "foo": 1}, {**new, "text": "@everyone"}, {"panel": "x", "remove": "ja"}):
            with self.assertRaises(HTTPException):
                validate([wrong])
        rows = await ai_reactionroles.resolve(self.guild, self.owner, [new])
        self.assertEqual((rows[0]["channel"], rows[0]["roles"][0]["role"]), (str(CHANNEL), str(A)))
        await ai_reactionroles.apply(self.bot, self.guild, self.owner, {"panels": rows, "dm_enabled": False})
        saved = await ai_reactionroles.snapshot(self.bot, self.guild)
        self.assertTrue(ai_reactionroles.verified({"panels": rows, "dm_enabled": False}, saved))
        self.assertEqual((saved["panels"][0]["title"], saved["panels"][0]["roles"][0]["style"]), ("Spiele", 3))
        rows = await ai_reactionroles.resolve(self.guild, self.owner, [{"panel": "spiele", "mode": "single"}])
        await ai_reactionroles.apply(self.bot, self.guild, self.owner, {"panels": rows})
        self.assertEqual(store.panels(GID)[0]["mode"], "single")
        self.assertFalse(ai_reactionroles.verified({"panels": [{**rows[0], "mode": "multi"}]}, await ai_reactionroles.snapshot(self.bot, self.guild)))
        self.guild.by_id[C] = Role(C, 1, administrator=True)
        with self.assertRaises(HTTPException):
            await ai_reactionroles.apply(self.bot, self.guild, self.owner, {"panels": [{"panel": rows[0]["panel"], "roles": [{"role": str(C)}]}]})
        gone = [{"panel": rows[0]["panel"], "remove": True}]
        await ai_reactionroles.apply(self.bot, self.guild, self.owner, {"panels": gone})
        self.assertTrue(ai_reactionroles.verified({"panels": gone}, await ai_reactionroles.snapshot(self.bot, self.guild)))

    async def test_messages_are_only_shown_to_people_who_can_read_them(self):
        self.channel.allowed = discord.Permissions(view_channel=True)
        with self.assertRaises(store.PanelError):
            await service.recent_messages(self.guild, self.member, str(CHANNEL))

    def test_links(self):
        self.assertEqual(service.parse_link(self.guild, f" https://discord.com/channels/{GID}/5/6 "), (5, 6))
        for wrong in ("https://discord.com/channels/9/5/6", "https://example.com/channels/1/2/3", "5"):
            with self.assertRaises(store.PanelError):
                service.parse_link(self.guild, wrong)


if __name__ == "__main__":
    unittest.main()
