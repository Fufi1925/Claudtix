"""Role panels at work. Dashboard, commands and connected AIs use these functions.

* Only roles of the panel are ever touched, whatever an interaction claims.
* Reactions, buttons and menus end in the same change with the same rules.
* A menu in a channel only adds. What somebody has is shown and changed in a
  private menu, because Discord cannot preselect it in a public one.
"""
from __future__ import annotations

import asyncio
import logging
import re
from typing import Any, Iterable

import discord

from utils import boost_service, community_cards as cards, guild_locale, panel_emojis, reaction_role_store as store
from utils.panels import StatusCard
from utils.vanity_service import PROBLEMS as ROLE_PROBLEMS, role_problem

log = logging.getLogger(__name__)
# The first menus of the server setup carry this ID. It has to stay.
MENU_ID, BUTTON_ID, MINE_ID = "selfroles_pick", "rolepick:", "rolemine:"
NO_MENTIONS = discord.AllowedMentions.none()
REASON = "CloudTIX · Rollen-Panel"
TOKENS = ("{panel.roles}", "{server.name}", "{server.member_count}")
TEXT = {
    "de": {"title": "Rollen auswählen", "reaction": "Reagiere mit dem passenden Emoji, um eine Rolle zu bekommen.\n\n{panel.roles}",
           "button": "Klicke auf eine Rolle, um sie zu bekommen.", "menu": "Wähle im Menü aus, welche Rollen du haben möchtest.", "placeholder": "Rolle auswählen"},
    "en": {"title": "Choose your roles", "reaction": "React with the matching emoji to get a role.\n\n{panel.roles}",
           "button": "Click a role to get it.", "menu": "Choose the roles you want from the menu.", "placeholder": "Choose a role"},
}
PROBLEMS = {**ROLE_PROBLEMS,
            "channel_missing": ("Der Kanal wurde gelöscht.", "The channel was deleted."),
            "channel_hidden": ("Der Bot sieht den Kanal nicht.", "The bot cannot see the channel."),
            "channel_silent": ("Der Bot darf in diesem Kanal nicht schreiben.", "The bot cannot write in this channel."),
            "no_reactions": ("Dem Bot fehlt „Reaktionen hinzufügen“ oder „Nachrichtenverlauf anzeigen“.", "The bot needs “Add Reactions” and “Read Message History”."),
            "message_gone": ("Die Nachricht wurde gelöscht.", "The message was deleted."),
            "foreign": ("Diese Nachricht gehört einem anderen Bot. Sende das Panel neu.", "This message belongs to another bot. Send the panel again."),
            "discord": ("Discord hat die Nachricht abgelehnt. Prüfe Text, Bilder und Emojis.", "Discord refused the message. Check text, pictures and emojis.")}


def refuse(code: str) -> store.PanelError:
    return store.PanelError(*PROBLEMS[code], code)


def defaults(guild_id: int, kind: str) -> dict[str, str]:
    words = TEXT[guild_locale.language(guild_id)]
    return {"title": words["title"], "message": words[kind]}


def channel_problem(guild, channel_id, kind: str) -> str | None:
    channel = guild.get_channel_or_thread(int(channel_id)) if channel_id else None
    if channel is None or not hasattr(channel, "send"):
        return "channel_missing"
    allowed = channel.permissions_for(guild.me)
    if not allowed.view_channel:
        return "channel_hidden"
    return "no_reactions" if kind == "reaction" and not (allowed.add_reactions and allowed.read_message_history) else None


def usable(value: str) -> str:
    """The emoji under the ID of the bot that runs here. Custom bots have their own."""
    return panel_emojis.replace_custom(value) if value else value


# ── The message ─────────────────────────────────────────────────────


def options(guild, panel) -> list[tuple[dict, Any]]:
    """Entries whose role still exists."""
    return [(row, role) for row in panel["roles"] if (role := guild.get_role(int(row["role_id"])))]


def choices(panel, count: int) -> int:
    return 1 if panel["mode"] == "single" else min(panel["max_roles"] or count, count)


def select(guild, panel, custom_id: str, held: Iterable[int] | None = None) -> discord.ui.Select:
    rows = options(guild, panel)
    return discord.ui.Select(
        custom_id=custom_id, min_values=0, max_values=choices(panel, len(rows)), placeholder=TEXT[guild_locale.language(guild.id)]["placeholder"],
        options=[discord.SelectOption(label=(row["label"] or role.name)[:100], value=str(role.id), description=row["description"] or None,
                                      emoji=usable(row["emoji"]) or None, default=held is not None and role.id in held) for row, role in rows])


def build(guild, panel) -> discord.ui.LayoutView:
    rows = options(guild, panel)
    if not rows:
        raise store.PanelError("Keine der Rollen gibt es noch. Wähle neue.", "None of the roles exist any more. Choose new ones.", "no_roles")
    listing = "\n".join(f"{usable(row['emoji'])} {role.mention}".strip() + (f" · {row['description']}" if row["description"] else "") for row, role in rows)
    values = {"{panel.roles}": listing, "{server.name}": discord.utils.escape_markdown(guild.name), "{server.member_count}": str(guild.member_count or 0),
              "{server.icon}": str(guild.icon.url) if guild.icon else ""}
    card = {**cards.CARD, **panel["card"]}
    for key in ("title", "message", "footer"):
        card[key] = usable(card[key])
    view, _ = cards.build(card, defaults(guild.id, panel["kind"]), values, None, None)
    if panel["kind"] == "reaction":
        return view
    home = view.children[-1] if card["embed"] else view
    if panel["kind"] == "menu":
        home.add_item(discord.ui.ActionRow(select(guild, panel, MENU_ID)))
        return view
    buttons = [discord.ui.Button(label=(row["label"] or role.name)[:80], emoji=usable(row["emoji"]) or None, style=discord.ButtonStyle(row["style"]),
                                 custom_id=f"{BUTTON_ID}{role.id}") for row, role in rows]
    for start in range(0, len(buttons), 5):
        home.add_item(discord.ui.ActionRow(*buttons[start:start + 5]))
    return view


class Engine:
    """Panels in memory, every pick and everything that touches a panel message."""

    def __init__(self, bot):
        self.bot = bot
        self.panels: dict[int, dict[int, dict[str, Any]]] = {}
        self.cleared: set[tuple[int, int, str]] = set()      # Reactions taken off by the bot itself.
        self.members: dict[tuple[int, int], asyncio.Lock] = {}
        self.posting: dict[int, asyncio.Lock] = {}
        self.searching: set[int] = set()

    async def load(self, guild_id: int | None = None) -> None:
        fresh = await asyncio.to_thread(store.snapshot, guild_id)
        if guild_id is None:
            self.panels = fresh
        else:
            self.panels[guild_id] = fresh.get(guild_id, {})

    def find(self, guild_id, message_id) -> dict[str, Any] | None:
        return self.panels.get(guild_id, {}).get(message_id)

    @staticmethod
    def _row(panel, emoji) -> dict | None:
        key = store.emoji_key(usable(str(emoji)))
        return next((row for row in panel["roles"] if store.emoji_key(usable(row["emoji"])) == key), None)

    def _tr(self, guild, text: tuple[str, str]) -> str:
        return text[guild_locale.language(guild.id) == "en"]

    # ── one pick ────────────────────────────────────────────────────

    def gate(self, member, panel) -> tuple[str, str] | None:
        """Why this member may not use the panel."""
        held = {str(role.id) for role in member.roles}
        names = lambda ids: " ".join(f"<@&{role_id}>" for role_id in ids if member.guild.get_role(int(role_id)))
        if not panel["enabled"]:
            return "Dieses Panel macht gerade Pause.", "This panel is paused right now."
        if panel["required_roles"] and not held & set(panel["required_roles"]):
            wanted = names(panel["required_roles"])
            return f"Dafür brauchst du zuerst eine dieser Rollen: {wanted}", f"You need one of these roles first: {wanted}"
        if held & set(panel["blocked_roles"]):
            found = names(role_id for role_id in panel["blocked_roles"] if role_id in held)
            return f"Mit dieser Rolle geht das nicht: {found}", f"This is not possible with this role: {found}"
        return None

    async def change(self, member, panel, add: Iterable[int] = (), remove: Iterable[int] = ()) -> dict[str, Any]:
        """Bring the roles of one member in line. Returns what Discord really did."""
        guild, lock = member.guild, self.members.setdefault((member.guild.id, member.id), asyncio.Lock())
        result = {"added": [], "removed": [], "problem": None}
        try:
            async with lock:
                member = guild.get_member(member.id) or member
                offered = [int(row["role_id"]) for row in panel["roles"]]
                held = [role.id for role in member.roles if role.id in offered]
                add = [role_id for role_id in dict.fromkeys(add) if role_id in offered and role_id not in held]
                remove = {role_id for role_id in remove if role_id in held}
                if panel["mode"] == "single" and add:
                    add, remove = add[:1], set(held)
                left = len(set(held) - remove) + len(add)
                if add and panel["mode"] == "multi" and panel["max_roles"] and left > panel["max_roles"]:
                    limit = panel["max_roles"]
                    result["problem"] = ((f"Du kannst hier höchstens {limit} {'Rolle' if limit == 1 else 'Rollen'} haben. Gib zuerst eine ab.",
                                          f"You can have up to {limit} {'role' if limit == 1 else 'roles'} here. Give one up first."))
                    return result
                for role_id in [*add, *remove]:
                    problem = role_problem(guild, guild.get_role(role_id))
                    if problem and role_id in add:
                        result["problem"] = PROBLEMS[problem]
                        return result
                    if problem:
                        remove.discard(role_id)
                gained, lost = [guild.get_role(role_id) for role_id in add], [guild.get_role(role_id) for role_id in remove]
                if not gained and not lost:
                    return result
                try:
                    if len(gained) + len(lost) > 2:
                        # One request instead of up to fifty.
                        await member.edit(roles=[role for role in member.roles if role not in lost and not role.is_default()] + gained, reason=REASON)
                    else:
                        for role in gained:
                            await member.add_roles(role, reason=REASON)
                        for role in lost:
                            await member.remove_roles(role, reason=REASON)
                except discord.Forbidden:
                    result["problem"] = PROBLEMS["no_manage_roles"]
                    return result
                except (discord.HTTPException, OSError, asyncio.TimeoutError):
                    result["problem"] = ("Discord hat gerade nicht geantwortet. Versuche es gleich noch einmal.", "Discord did not respond. Try again in a moment.")
                    return result
                result["added"], result["removed"] = gained, lost
                return result
        finally:
            if not lock.locked() and not lock._waiters:
                self.members.pop((guild.id, member.id), None)

    # ── reactions ───────────────────────────────────────────────────

    async def reacted(self, payload) -> None:
        panel, member = self.find(payload.guild_id, payload.message_id), payload.member
        if panel is None or panel["kind"] != "reaction" or member is None or member.bot:
            return
        if panel["channel_id"] != payload.channel_id:
            await self._located(panel, payload.channel_id)
        row = self._row(panel, payload.emoji)
        if row is None:
            return
        problem = self.gate(member, panel)
        outcome = {"added": [], "removed": [], "problem": problem} if problem else await self.change(member, panel, add=[int(row["role_id"])])
        if outcome["problem"]:
            await self._take_off(panel, member, [row])
        elif outcome["removed"]:
            gone = {str(role.id) for role in outcome["removed"]}
            await self._take_off(panel, member, [other for other in panel["roles"] if other["role_id"] in gone])
        if (outcome["problem"] or outcome["added"]) and await asyncio.to_thread(store.dm_enabled, member.guild.id):
            await self._write_to(member, outcome)

    async def unreacted(self, payload) -> None:
        panel = self.find(payload.guild_id, payload.message_id)
        if panel is None or panel["kind"] != "reaction" or not panel["enabled"] or not panel["removable"] or payload.user_id == self.bot.user.id:
            return
        row = self._row(panel, payload.emoji)
        if row is None or (payload.message_id, payload.user_id, store.emoji_key(usable(row["emoji"]))) in self.cleared:
            return
        guild = self.bot.get_guild(payload.guild_id)
        member = guild.get_member(payload.user_id) if guild else None
        if member and not member.bot:
            await self.change(member, panel, remove=[int(row["role_id"])])

    async def _take_off(self, panel, member, rows) -> None:
        """Needs Manage Messages. Without it the reaction just stays."""
        channel = member.guild.get_channel_or_thread(panel["channel_id"] or 0)
        if channel is None or not channel.permissions_for(member.guild.me).manage_messages:
            return
        message = channel.get_partial_message(panel["message_id"])
        for row in rows:
            emoji = usable(row["emoji"])
            mark = (panel["message_id"], member.id, store.emoji_key(emoji))
            self.cleared.add(mark)
            asyncio.get_running_loop().call_later(15, self.cleared.discard, mark)
            try:
                await message.remove_reaction(emoji, member)
            except discord.HTTPException:
                pass

    async def _write_to(self, member, outcome) -> None:
        guild = member.guild
        view = StatusCard(guild.name, self._summary(guild, outcome, private=True), tone="warning" if outcome["problem"] else "success")
        view._cloudtix_guild_id = guild.id
        try:
            await member.send(view=view, allowed_mentions=NO_MENTIONS)
        except discord.HTTPException:
            pass  # Closed direct messages are a choice, not an error.

    def _summary(self, guild, outcome, *, private=False) -> str:
        if outcome["problem"]:
            return self._tr(guild, outcome["problem"])
        # Role mentions have no name outside the server.
        names = lambda roles: ", ".join(f"**{discord.utils.escape_markdown(role.name)}**" if private else role.mention for role in roles)
        lines = []
        if outcome["added"]:
            lines.append(self._tr(guild, (f"Du hast jetzt {names(outcome['added'])}.", f"You now have {names(outcome['added'])}.")))
        if outcome["removed"]:
            lines.append(self._tr(guild, (f"Entfernt: {names(outcome['removed'])}.", f"Removed: {names(outcome['removed'])}.")))
        return "\n".join(lines) or self._tr(guild, ("Es hat sich nichts geändert.", "Nothing changed."))

    # ── buttons and menus ───────────────────────────────────────────

    async def clicked(self, interaction) -> None:
        data, guild, member = interaction.data or {}, interaction.guild, interaction.user
        custom_id = str(data.get("custom_id") or "")
        if guild is None or interaction.message is None or not (custom_id == MENU_ID or custom_id.startswith((BUTTON_ID, MINE_ID))):
            return
        mine = custom_id.startswith(MINE_ID)
        if mine:
            panel = next((panel for panel in self.panels.get(guild.id, {}).values() if panel["panel_id"] == custom_id.removeprefix(MINE_ID)), None)
        else:
            panel = self.find(guild.id, interaction.message.id)
        # Three seconds are all Discord gives. Roles may take longer.
        await interaction.response.defer(ephemeral=True, thinking=not mine)
        if panel is None:
            return await self._answer(interaction, mine, StatusCard(
                self._tr(guild, ("Panel nicht mehr aktiv", "Panel no longer active")),
                self._tr(guild, ("Bitte das Team, das Panel neu zu senden.", "Ask the team to send the panel again.")), tone="warning"))
        if not mine and panel["channel_id"] != interaction.message.channel.id:
            await self._located(panel, interaction.message.channel.id)
        member = guild.get_member(member.id) or member
        offered = {int(row["role_id"]) for row in panel["roles"]}
        held = {role.id for role in member.roles} & offered
        picked = {int(value) for value in data.get("values") or () if str(value).isdigit()} & offered
        problem = self.gate(member, panel)
        if problem:
            outcome = {"added": [], "removed": [], "problem": problem}
        elif custom_id.startswith(BUTTON_ID):
            role_id = int(custom_id.removeprefix(BUTTON_ID)) if custom_id.removeprefix(BUTTON_ID).isdigit() else 0
            if role_id in held and not panel["removable"]:
                outcome = {"added": [], "removed": [], "problem": ("Diese Rolle behältst du. Nur das Team kann sie entfernen.", "You keep this role. Only the team can remove it.")}
            else:
                outcome = await self.change(member, panel, **({"remove": [role_id]} if role_id in held else {"add": [role_id]}))
        elif mine:
            outcome = await self.change(member, panel, add=picked - held, remove=held - picked if panel["removable"] else ())
        else:
            outcome = await self.change(member, panel, add=picked - held)
        title = ("Das ging nicht", "That did not work") if outcome["problem"] else ("Deine Rollen", "Your roles")
        view = StatusCard(self._tr(guild, title), self._summary(guild, outcome), tone="warning" if outcome["problem"] else "success")
        if panel["kind"] == "menu" and not problem and panel["removable"] and options(guild, panel):
            now = held - {role.id for role in outcome["removed"]} | {role.id for role in outcome["added"]}
            hint = self._tr(guild, ("-# Hier änderst du deine Auswahl. Abwählen nimmt die Rolle wieder weg.", "-# Change your selection here. Deselecting takes the role away."))
            view.children[0].add_item(discord.ui.TextDisplay(hint)).add_item(discord.ui.ActionRow(self._own_menu(guild, panel, now)))
        await self._answer(interaction, mine, view)

    def _own_menu(self, guild, panel, held: set[int]) -> discord.ui.Select:
        menu = select(guild, panel, f"{MINE_ID}{panel['panel_id']}", held)
        # Somebody may hold more than the limit from before it existed.
        menu.max_values = max(menu.max_values, sum(option.default for option in menu.options))
        return menu

    @staticmethod
    async def _answer(interaction, mine: bool, view) -> None:
        try:
            if mine:
                await interaction.edit_original_response(view=view, allowed_mentions=NO_MENTIONS)
            else:
                await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=NO_MENTIONS)
        except discord.HTTPException as failure:
            log.warning("Role panel answer failed in server %s (%s)", interaction.guild_id, type(failure).__name__)

    # ── where the message is ────────────────────────────────────────

    async def _located(self, panel, channel_id: int) -> None:
        panel["channel_id"], panel["gone"] = channel_id, False
        await asyncio.to_thread(store.located, panel["guild_id"], panel["message_id"], channel_id)

    async def deleted(self, guild_id: int, message_ids: Iterable[int]) -> None:
        known = [message_id for message_id in message_ids if self.find(guild_id, message_id)]
        if known:
            for message_id in known:
                self.panels[guild_id][message_id]["gone"] = True
            await asyncio.to_thread(store.lost, guild_id, known)

    async def locate(self, guild) -> None:
        """Former entries never stored a channel. Each message is searched once."""
        if guild.id in self.searching:
            return
        self.searching.add(guild.id)
        try:
            for panel in [panel for panel in self.panels.get(guild.id, {}).values() if not panel["channel_id"] and not panel["gone"]]:
                message_id, certain = panel["message_id"], True
                for channel in guild.text_channels:
                    allowed = channel.permissions_for(guild.me)
                    if channel.last_message_id and channel.last_message_id < message_id or channel.id > message_id:
                        continue  # Snowflakes grow with time: the message cannot be here.
                    if not (allowed.view_channel and allowed.read_message_history):
                        certain = False
                        continue
                    try:
                        await channel.fetch_message(message_id)
                        await self._located(panel, channel.id)
                        break
                    except discord.NotFound:
                        continue
                    except (discord.HTTPException, OSError, asyncio.TimeoutError):
                        certain = False
                else:
                    if certain:
                        await self.deleted(guild.id, [message_id])
        finally:
            self.searching.discard(guild.id)

    async def moved(self, guild_id: int, mapping: dict[int, int]) -> None:
        """Another bot of this installation took over and posted copies. Reactions do not come along."""
        await self.load(guild_id)
        for message_id in mapping.values():
            panel, guild = self.find(guild_id, message_id), self.bot.get_guild(guild_id)
            if panel and guild and panel["kind"] == "reaction":
                try:
                    channel = guild.get_channel_or_thread(panel["channel_id"])
                    await self._react(channel.get_partial_message(message_id), panel["roles"])
                except (store.PanelError, discord.HTTPException, AttributeError) as failure:
                    log.warning("Reactions missing after a bot change in server %s (%s)", guild_id, type(failure).__name__)

    # ── posting ─────────────────────────────────────────────────────

    async def _react(self, message, rows) -> None:
        for row in rows:
            try:
                await message.add_reaction(usable(row["emoji"]))
            except discord.Forbidden:
                raise refuse("no_reactions") from None
            except discord.NotFound as error:
                if error.code == 10008:
                    raise refuse("message_gone") from None
                raise self._bad_emoji(row) from None
            except discord.HTTPException as error:
                if error.code == 30010:
                    raise store.PanelError("Auf dieser Nachricht sind schon 20 verschiedene Reaktionen.", "This message already has 20 different reactions.", "too_many") from None
                raise self._bad_emoji(row) from None

    @staticmethod
    def _bad_emoji(row) -> store.PanelError:
        return store.PanelError(f"{row['emoji']} kann der Bot nicht verwenden. Server-Emojis gehen nur von Servern, auf denen er ist.",
                                f"The bot cannot use {row['emoji']}. Server emojis only work from servers it is on.", "emoji")

    async def _unreact(self, message, rows) -> None:
        for row in rows:
            emoji = usable(row["emoji"])
            try:
                await message.clear_reaction(emoji)
            except discord.Forbidden:
                try:
                    await message.remove_reaction(emoji, self.bot.user)
                except discord.HTTPException:
                    pass
            except discord.HTTPException:
                pass

    async def _post(self, guild, panel) -> Any:
        """Send the panel message with its reactions, or nothing at all."""
        problem = channel_problem(guild, panel["channel_id"], panel["kind"])
        if problem:
            raise refuse(problem)
        channel = guild.get_channel_or_thread(int(panel["channel_id"]))
        allowed = channel.permissions_for(guild.me)
        if not (allowed.send_messages_in_threads if isinstance(channel, discord.Thread) else allowed.send_messages):
            raise refuse("channel_silent")
        from utils import dm_i18n, message_style
        view = build(guild, panel)
        try:
            with message_style.own_design():
                message = await channel.send(view=dm_i18n.preserve(view), allowed_mentions=NO_MENTIONS)
        except discord.Forbidden:
            raise refuse("channel_silent") from None
        except discord.HTTPException:
            raise refuse("discord") from None
        if panel["kind"] == "reaction":
            try:
                await self._react(message, panel["roles"])
            except store.PanelError:
                await self._discard(message)
                raise
        return message

    @staticmethod
    async def _discard(message) -> None:
        try:
            await message.delete()
        except discord.HTTPException:
            pass

    async def _edit(self, guild, before, panel) -> bool:
        """Change the posted message. False: it no longer exists."""
        channel = guild.get_channel_or_thread(panel["channel_id"] or 0)
        if channel is None:
            return False
        message = channel.get_partial_message(panel["message_id"])
        old = before["roles"] if before["kind"] == "reaction" else []
        new = panel["roles"] if panel["kind"] == "reaction" else []
        keys = lambda rows: {store.emoji_key(row["emoji"]) for row in rows}
        try:
            # New emojis first: a wrong one stops the change before members see half of it.
            await self._react(message, [row for row in new if store.emoji_key(row["emoji"]) not in keys(old)])
            if panel["own"] and any(before[key] != panel[key] for key in ("kind", "roles", "card", "mode", "max_roles")):
                from utils import dm_i18n, message_style
                with message_style.own_design():
                    await message.edit(content=None, embeds=[], attachments=[], view=dm_i18n.preserve(build(guild, panel)), allowed_mentions=NO_MENTIONS)
        except store.PanelError as error:
            if error.code == "message_gone":
                return False
            raise
        except discord.NotFound:
            return False
        except discord.Forbidden as error:
            raise refuse("foreign" if error.code == 50005 else "channel_silent") from None
        except discord.HTTPException:
            raise refuse("discord") from None
        await self._unreact(message, [row for row in old if store.emoji_key(row["emoji"]) not in keys(new)])
        return True

    async def save(self, guild, actor, patch: dict[str, Any], panel_id: str | None = None) -> dict[str, Any]:
        """Create or change one panel, in Discord and in the store."""
        async with self.posting.setdefault(guild.id, asyncio.Lock()):
            before = await asyncio.to_thread(store.get, guild.id, panel_id) if panel_id else None
            panel = store.merge(before, patch)
            known = {row["role_id"] for row in before["roles"]} if before else set()
            for row in panel["roles"]:
                if row["role_id"] not in known:
                    role = guild.get_role(int(row["role_id"]))
                    problem = role_problem(guild, role) or boost_service.grant_problem(guild, actor, role)
                    if problem:
                        name = f"@{role.name}: " if role else ""
                        raise store.PanelError(name + PROBLEMS[problem][0], name + PROBLEMS[problem][1], problem)
            target = int(patch["channel_id"]) if str(patch.get("channel_id") or "").isdigit() else None
            posted = None
            if before is None:
                message_id = int(patch["message_id"]) if str(patch.get("message_id") or "").isdigit() else None
                if target is None:
                    raise store.PanelError("Wähle einen Kanal.", "Choose a channel.", "channel_missing")
                if not panel["own"] and message_id is None:
                    raise store.PanelError("Wähle eine Nachricht.", "Choose a message.", "message_missing")
                await asyncio.to_thread(store.room, guild.id, None if panel["own"] else message_id)
                panel["channel_id"] = target
                if panel["own"]:
                    posted = await self._post(guild, panel)
                    panel["message_id"] = posted.id
                else:
                    panel["message_id"] = message_id
                    await self._attach(guild, panel)
            elif panel["own"] and target and target != before["channel_id"]:
                panel["channel_id"] = target
                posted = await self._post(guild, panel)
                panel |= {"message_id": posted.id, "gone": False}
            elif not before["gone"] and any(before[key] != panel[key] for key in ("kind", "roles", "card", "mode", "max_roles")):
                panel["gone"] = not await self._edit(guild, before, panel)
            try:
                saved = await asyncio.to_thread(store.save, guild.id, panel)
            except Exception:
                if posted:
                    await self._discard(posted)
                raise
            if before and posted:
                await self._remove_message(guild, before)
            await self.load(guild.id)
            return saved

    async def _attach(self, guild, panel) -> None:
        problem = channel_problem(guild, panel["channel_id"], "reaction")
        if problem:
            raise refuse(problem)
        message = guild.get_channel_or_thread(panel["channel_id"]).get_partial_message(panel["message_id"])
        try:
            await self._react(message, panel["roles"])
        except store.PanelError as error:
            if error.code != "message_gone":
                await self._unreact_own(message, panel["roles"])
            raise

    async def _unreact_own(self, message, rows) -> None:
        """Only the bot's own marks. Reactions of members on a foreign message stay."""
        for row in rows:
            try:
                await message.remove_reaction(usable(row["emoji"]), self.bot.user)
            except discord.HTTPException:
                pass

    async def _remove_message(self, guild, panel) -> None:
        channel = guild.get_channel_or_thread(panel["channel_id"] or 0)
        if channel is None or panel["gone"]:
            return
        message = channel.get_partial_message(panel["message_id"])
        if panel["own"]:
            await self._discard(message)
        else:
            await self._unreact_own(message, panel["roles"])

    async def resend(self, guild, panel_id: str) -> dict[str, Any]:
        """A fresh message for a panel whose message was deleted or belongs to another bot."""
        async with self.posting.setdefault(guild.id, asyncio.Lock()):
            before = await asyncio.to_thread(store.get, guild.id, panel_id)
            if not before["own"]:
                if before["gone"]:
                    # The foreign message is lost. CloudTIX writes its own from now on.
                    panel = {**before, "own": True}
                else:
                    raise store.PanelError("Diese Nachricht hat CloudTIX nicht geschrieben.", "CloudTIX did not write this message.", "foreign")
            else:
                panel = dict(before)
            if not panel["channel_id"]:
                raise refuse("channel_missing")
            posted = await self._post(guild, panel)
            saved = await asyncio.to_thread(store.save, guild.id, {**panel, "message_id": posted.id, "gone": False})
            if before["own"]:
                await self._remove_message(guild, before)
            await self.load(guild.id)
            return saved

    async def delete(self, guild, panel_id: str) -> None:
        async with self.posting.setdefault(guild.id, asyncio.Lock()):
            panel = await asyncio.to_thread(store.get, guild.id, panel_id)
            await asyncio.to_thread(store.delete, guild.id, panel_id)
            await self.load(guild.id)
            await self._remove_message(guild, panel)

    async def check(self, guild) -> dict[str, int]:
        """Look at every message in Discord and put missing reactions back."""
        await self.locate(guild)
        result = {"checked": 0, "repaired": 0, "gone": 0}
        for panel in list(self.panels.get(guild.id, {}).values()):
            result["checked"] += 1
            channel = guild.get_channel_or_thread(panel["channel_id"] or 0)
            if channel is None:
                result["gone"] += panel["gone"]
                continue
            try:
                message = await channel.fetch_message(panel["message_id"])
            except discord.NotFound:
                await self.deleted(guild.id, [panel["message_id"]])
                result["gone"] += 1
                continue
            except discord.HTTPException:
                continue
            if panel["gone"]:
                await self._located(panel, channel.id)
            if panel["kind"] == "reaction":
                there = {store.emoji_key(reaction.emoji) for reaction in message.reactions if reaction.me}
                missing = [row for row, _ in options(guild, panel) if store.emoji_key(usable(row["emoji"])) not in there]
                for row in missing:
                    try:
                        await self._react(message, [row])
                        result["repaired"] += 1
                    except store.PanelError:
                        pass
        return result


# ── For dashboard, commands and connected AIs ───────────────────────


def engine(bot) -> Engine:
    worker = getattr(bot.get_cog("ReactionRoles"), "engine", None)
    if worker is None:
        raise store.PanelError("Der Bot startet gerade. Versuche es gleich noch einmal.", "The bot is starting. Try again in a moment.", "starting")
    return worker


LINK = re.compile(r"(?:https?://)?(?:\w+\.)?discord(?:app)?\.com/channels/(\d+)/(\d+)/(\d+)/?")


def parse_link(guild, text: str) -> tuple[int, int]:
    match = LINK.fullmatch(str(text).strip())
    if not match or int(match[1]) != guild.id:
        raise store.PanelError("Das ist kein Nachrichtenlink von diesem Server.", "This is not a message link from this server.", "link")
    return int(match[2]), int(match[3])


def _excerpt(message) -> str:
    def texts(items):
        for item in items:
            content = getattr(item, "content", None)
            if isinstance(content, str):
                yield content
            yield from texts(getattr(item, "children", ()) or ())
    parts = [message.clean_content, *(f"{embed.title or ''} {embed.description or ''}" for embed in message.embeds), *texts(message.components)]
    text = re.sub(r"<a?:(\w+):\d+>", r":\1:", " ".join(part for part in parts if part))
    return " ".join(re.sub(r"[*_`#>~|]+|-#", " ", text).split())[:160]


async def recent_messages(guild, member, channel_id) -> list[dict[str, Any]]:
    """Messages to choose from. Only channels the person could read in Discord as well."""
    channel = guild.get_channel_or_thread(int(channel_id)) if str(channel_id or "").isdigit() else None
    if channel is None or not hasattr(channel, "history"):
        raise refuse("channel_missing")
    for who in filter(None, (guild.me, member)):
        allowed = channel.permissions_for(who)
        if not (allowed.view_channel and allowed.read_message_history):
            raise refuse("channel_hidden") if who is guild.me else store.PanelError("Du darfst diesen Kanal nicht lesen.", "You cannot read this channel.", "hidden")
    try:
        return [{"id": str(message.id), "author": message.author.display_name, "text": _excerpt(message), "at": int(message.created_at.timestamp())}
                async for message in channel.history(limit=20) if message.type in (discord.MessageType.default, discord.MessageType.reply)]
    except discord.HTTPException:
        raise refuse("channel_hidden") from None


def problems(guild, panel) -> list[str]:
    """Codes for everything that stops this panel, worst first."""
    if panel["gone"]:
        return ["message_gone"]
    found = []
    if panel["channel_id"]:
        problem = channel_problem(guild, panel["channel_id"], panel["kind"])
        if problem:
            found.append(problem)
    return found


async def overview(bot, guild) -> dict[str, Any]:
    """Everything the dashboard and connected AIs show. Only measured values."""
    worker = engine(bot)
    if guild.id not in worker.panels:
        await worker.load(guild.id)
    rows, dm = await asyncio.gather(asyncio.to_thread(store.panels, guild.id), asyncio.to_thread(store.dm_enabled, guild.id))
    if any(not panel["channel_id"] and not panel["gone"] for panel in rows) and guild.id not in worker.searching:
        task = asyncio.create_task(worker.locate(guild), name=f"role-panels-locate-{guild.id}")
        task.add_done_callback(lambda done: done.cancelled() or done.exception() and log.warning("Panel search failed in server %s", guild.id))
    result = []
    for panel in rows:
        entries = []
        for row in panel["roles"]:
            role = guild.get_role(int(row["role_id"]))
            entries.append({**row, "name": role.name if role else None, "colour": role.color.value if role else None, "problem": role_problem(guild, role),
                            "members": len(role.members) if role else 0})
        channel = guild.get_channel_or_thread(panel["channel_id"]) if panel["channel_id"] else None
        result.append({**{key: panel[key] for key in ("kind", "own", "enabled", "name", "card", *store.RULES)}, "id": panel["panel_id"],
                       "channel_id": str(panel["channel_id"]) if panel["channel_id"] else None, "channel_name": channel.name if channel else None,
                       "message_id": str(panel["message_id"]) if panel["message_id"] else None, "roles": entries, "problems": problems(guild, panel),
                       "url": f"https://discord.com/channels/{guild.id}/{panel['channel_id']}/{panel['message_id']}" if panel["channel_id"] and not panel["gone"] else None})
    return {"version": 2, "guild_id": str(guild.id), "server": guild.name, "dm_enabled": dm, "panels": result, "searching": guild.id in worker.searching,
            "defaults": {kind: defaults(guild.id, kind) for kind in store.KINDS}, "tokens": list(TOKENS), "max_panels": store.MAX_PANELS, "limits": store.LIMITS,
            "can_manage": bool(guild.me and guild.me.guild_permissions.manage_roles), "bot_role": guild.me.top_role.name if guild.me else None}

