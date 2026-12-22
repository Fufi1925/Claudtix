# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
# ║   github   ──  https://github.com/UniversityBot                        ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

import discord
from discord.ext import commands
from discord import ui, SelectOption
from discord.ui import LayoutView, TextDisplay, Separator, ActionRow
import aiosqlite
from typing import Dict, List, Optional
from utils.cv2 import build_container
from utils import voice_store as store
from utils import emoji as icons


def room_icon(key):
    # Only use application emojis verified for this bot.
    return icons.EMOJIS.get(f"v2c_{key}") or None


def room_title(key, title):
    icon = room_icon(key)
    return f"### {icon + ' ' if icon else ''}{title}"


class RoomNotice(LayoutView):
    def __init__(self, key, title, detail, picker=None):
        super().__init__(timeout=180)
        card = build_container(TextDisplay(room_title(key, title)), TextDisplay(detail))
        if picker is not None:
            if isinstance(picker, ui.Select):
                for option in picker.options:
                    option.emoji = room_icon(key)
            card.add_item(Separator(visible=False))
            card.add_item(ActionRow(picker))
        self.add_item(card)

    async def on_error(self, interaction, error, item):
        await room_error(interaction, error)


async def reply(interaction, key, title, detail, picker=None):
    send = interaction.followup.send if interaction.response.is_done() else interaction.response.send_message
    await send(view=RoomNotice(key, title, detail, picker), ephemeral=True,
               allowed_mentions=discord.AllowedMentions.none())


async def no_room(interaction):
    await reply(interaction, "room", "You need a room first",
                "Join the voice lobby to create a room. Only its owner can use this control.")


async def room_error(interaction, error):
    print(f"V2C action failed: {error}")
    if isinstance(error, discord.Forbidden):
        detail = "Ask a server admin to check my permissions for this channel."
    elif isinstance(error, discord.NotFound):
        detail = "The room or member is no longer available. Open the panel again."
    else:
        detail = "Check your room and try again. If this continues, contact a server admin."
    await reply(interaction, "error", "Couldn’t complete this action", detail)


class JoinToCreate(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.private_channels: Dict[int, Dict] = {}
        self.category_name = "J2C"
        self.setup_data: Dict[int, Dict] = {}
        self.db_path = store.J2C_DB
        self.blocked_users: Dict[int, List[int]] = {}  # {vc_id: [user_ids]}
        self.creating_vc = set()

    async def refresh(self, guild_id=None):
        """Re-read the setup after the dashboard changed it."""
        if guild_id is None:
            await self.load_data()
        else:
            async with aiosqlite.connect(self.db_path) as db:
                self.apply_settings(guild_id, await store.j2c_get(db, guild_id))
        return True

    def apply_settings(self, guild_id, settings):
        if settings.get("join_channel_id"):
            self.setup_data[guild_id] = settings.copy()
        else:
            self.setup_data.pop(guild_id, None)

    async def init_db(self):
        async with aiosqlite.connect(self.db_path) as db:
            await store.j2c_ensure(db)
            await db.commit()

    async def load_data(self):
        async with aiosqlite.connect(self.db_path) as db:
            # The schema is owned by the shared store. Without this a
            # database written before the extra columns existed makes
            # the SELECT below raise "no such column: name_template" --
            # and since the caller swallows it, the cache stays empty
            # and Join to Create silently does nothing at all.
            await store.j2c_ensure(db)

            # Rebuilt from scratch rather than merged into. Assigning
            # into the old dict never removed anything, so a guild that
            # switched Join to Create off stayed in the cache and kept
            # creating channels until the next restart.
            setups = {}
            channels = {}
            blocked = {}

            # Load guild setups
            async with db.execute(
                "SELECT guild_id, join_channel_id, control_channel_id, "
                "control_message_id, category_id, name_template, "
                "default_limit, default_locked FROM guild_setup"
            ) as cursor:
                async for row in cursor:
                    guild_id = row[0]
                    setups[guild_id] = {
                        "join_channel_id": row[1],
                        "control_channel_id": row[2],
                        "control_message_id": row[3],
                        "category_id": row[4],
                        "name_template": row[5] or "{user}'s VC",
                        "default_limit": row[6] if row[6] is not None else 2,
                        "default_locked": bool(row[7]),
                    }

            # Load private channels
            async with db.execute("SELECT * FROM private_channels") as cursor:
                async for row in cursor:
                    vc_id, guild_id, owner_id, member_limit, region, is_locked, has_waiting_room, has_thread = row
                    channels[vc_id] = {
                        "owner": owner_id,
                        "limit": member_limit,
                        "region": region,
                        "is_locked": bool(is_locked),
                        "has_waiting_room": bool(has_waiting_room),
                        "has_thread": bool(has_thread),
                        "guild_id": guild_id
                    }

            # Load blocked users
            async with db.execute("SELECT * FROM blocked_users") as cursor:
                async for row in cursor:
                    vc_id, user_id = row
                    blocked.setdefault(vc_id, []).append(user_id)

        # Swapped in at the end, so a failure part-way through leaves
        # the previous state rather than half of the new one.
        self.setup_data = setups
        self.private_channels = channels
        self.blocked_users = blocked

    async def save_guild_setup(self, guild_id: int, data: Dict):
        async with aiosqlite.connect(self.db_path) as db:
            await store.j2c_save(db, guild_id, data)

    async def save_private_channel(self, vc_id: int, guild_id: int, data: Dict):
        try:
            if vc_id not in self.private_channels:
                self.private_channels[vc_id] = data
            
            async with aiosqlite.connect(self.db_path) as db:
                await db.execute("""
                    INSERT OR REPLACE INTO private_channels 
                    (vc_id, guild_id, owner_id, member_limit, region, is_locked, has_waiting_room, has_thread)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    vc_id, guild_id, 
                    data["owner"], 
                    data.get("limit", 2),
                    data.get("region", ""),
                    data.get("is_locked", False),
                    data.get("has_waiting_room", False),
                    data.get("has_thread", False)
                ))
                await db.commit()
        except Exception as e:
            print(f"Error saving private channel: {e}")

    async def delete_private_channel(self, vc_id: int):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("DELETE FROM private_channels WHERE vc_id = ?", (vc_id,))
            await db.execute("DELETE FROM blocked_users WHERE vc_id = ?", (vc_id,))
            await db.commit()

    async def delete_guild_setup(self, guild_id: int):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("DELETE FROM guild_setup WHERE guild_id = ?", (guild_id,))
            await db.execute("DELETE FROM private_channels WHERE guild_id = ?", (guild_id,))
            await db.execute("DELETE FROM blocked_users WHERE vc_id IN (SELECT vc_id FROM private_channels WHERE guild_id = ?)", (guild_id,))
            await db.commit()

    async def block_user(self, vc_id: int, user_id: int):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("INSERT OR IGNORE INTO blocked_users (vc_id, user_id) VALUES (?, ?)", (vc_id, user_id))
            await db.commit()
        if vc_id not in self.blocked_users:
            self.blocked_users[vc_id] = []
        if user_id not in self.blocked_users[vc_id]:
            self.blocked_users[vc_id].append(user_id)

    async def unblock_user(self, vc_id: int, user_id: int):
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("DELETE FROM blocked_users WHERE vc_id = ? AND user_id = ?", (vc_id, user_id))
            await db.commit()
        if vc_id in self.blocked_users and user_id in self.blocked_users[vc_id]:
            self.blocked_users[vc_id].remove(user_id)

    @commands.Cog.listener()
    async def on_ready(self):
        await self.init_db()
        await self.load_data()
        for guild_id, data in list(self.setup_data.items()):
            guild = self.bot.get_guild(guild_id)
            if guild and data.get("control_channel_id"):
                try:
                    if data.get("control_message_id"):
                        message = await self.publish_panel(guild, data)
                        if message.id != data["control_message_id"]:
                            data["control_message_id"] = message.id
                            await self.save_guild_setup(guild_id, data)
                except Exception as e:
                    print(f"Error in J2C on_ready: {e}")
                    continue

    @commands.command(name='j2csetup')
    @commands.has_permissions(administrator=True)
    async def setup_private_channels(self, ctx):
        if ctx.guild.id in self.setup_data:
            await ctx.send(view=RoomNotice("error", "Already configured", "Use the dashboard to edit your voice lobby."))
            return
            
        category = discord.utils.get(ctx.guild.categories, name=self.category_name)
        if not category:
            category = await ctx.guild.create_category(self.category_name)
        
        join_channel = await ctx.guild.create_voice_channel(
            "➕ Join to Create",
            category=category,
            reason="J2C System Setup"
        )
        
        control_channel = await ctx.guild.create_text_channel(
            "ctrl-panel",
            category=category,
            reason="J2C System Setup"
        )
        
        control_message = await self.publish_panel(ctx.guild, {"control_channel_id": control_channel.id, "join_channel_id": join_channel.id})
        
        self.setup_data[ctx.guild.id] = {
            "join_channel_id": join_channel.id,
            "control_channel_id": control_channel.id,
            "control_message_id": control_message.id
        }
        await self.save_guild_setup(ctx.guild.id, self.setup_data[ctx.guild.id])
        
        await ctx.send(view=RoomNotice("ok", "Voice lobby ready", f"Join {join_channel.mention} and manage your room in {control_channel.mention}."))

    @commands.command(name='j2creset')
    @commands.has_permissions(administrator=True)
    async def reset_private_channels(self, ctx):
        if ctx.guild.id not in self.setup_data:
            await ctx.send(view=RoomNotice("error", "No voice lobby", "Set up a lobby before resetting it."))
            return
            
        category = discord.utils.get(ctx.guild.categories, name=self.category_name)
        if category:
            for channel in category.channels:
                try:
                    await channel.delete(reason="J2C System Reset")
                except:
                    continue
        
        if category:
            try:
                await category.delete(reason="J2C System Reset")
            except:
                pass
        
        vc_ids = [vc_id for vc_id, data in self.private_channels.items() 
                 if data.get("guild_id") == ctx.guild.id]
        for vc_id in vc_ids:
            del self.private_channels[vc_id]
        
        del self.setup_data[ctx.guild.id]
        await self.delete_guild_setup(ctx.guild.id)
        
        await ctx.send(view=RoomNotice("ok", "Voice lobby reset", "This server no longer creates rooms automatically."))

    @commands.Cog.listener()
    async def on_voice_state_update(self, member, before, after):
        if member.guild.id not in self.setup_data or before.channel == after.channel:
            return
            
        guild_data = self.setup_data[member.guild.id]
        
        # User joined the join channel
        if after.channel and after.channel.id == guild_data["join_channel_id"] and not member.bot:
            if member.id in self.creating_vc:
                return
            self.creating_vc.add(member.id)
            try:
                category_id = guild_data.get("category_id")
                category = None
                if category_id:
                    try:
                        category = member.guild.get_channel(int(category_id))
                    except:
                        pass
                
                # Fallback 1: Use the parent category of the join channel
                if not category and after.channel.category:
                    category = after.channel.category
                    
                # Fallback 2: J2C category by name
                if not category:
                    category = discord.utils.get(member.guild.categories, name=self.category_name)
                    
                template = guild_data.get("name_template") or "{user}'s VC"
                try:
                    default_limit = int(guild_data.get("default_limit", 2))
                except (TypeError, ValueError):
                    default_limit = 2
                locked = bool(guild_data.get("default_locked"))

                name = store.j2c_channel_name(
                    template,
                    user_name=member.name,
                    display_name=member.display_name,
                    count=len(self.private_channels) + 1,
                )

                overwrites = {}
                if locked:
                    overwrites = {
                        member.guild.default_role: discord.PermissionOverwrite(
                            connect=False
                        ),
                        member: discord.PermissionOverwrite(
                            connect=True
                        ),
                    }

                try:
                    vc = await member.guild.create_voice_channel(
                        name,
                        category=category,
                        reason="Private VC Creation",
                        user_limit=default_limit,
                        overwrites=overwrites,
                    )
                except discord.Forbidden:
                    # Without "Manage Channels" nothing can be created;
                    # the old code let this bubble up and the member was
                    # left sitting in the lobby with no explanation.
                    print(f"j2c: missing Manage Channels in {member.guild.id}")
                    return
                except discord.HTTPException as exc:
                    # 50035 = the category is full (50 channels) or the
                    # server hit its 500 channel cap.
                    print(f"j2c: could not create the channel: {exc}")
                    return

                try:
                    if getattr(getattr(member, "voice", after), "channel", None) != after.channel:
                        await vc.delete(reason="J2C: creator left the lobby")
                        return
                    await member.move_to(vc)
                except (discord.Forbidden, discord.HTTPException):
                    # They hung up between joining and the channel being
                    # ready; an empty channel would linger forever.
                    try:
                        await vc.delete(reason="J2C: creator already gone")
                    except discord.HTTPException:
                        pass
                    return

                self.private_channels[vc.id] = {
                    "owner": member.id,
                    "limit": default_limit,
                    "region": "",
                    "is_locked": locked,
                    "has_waiting_room": False,
                    "has_thread": False,
                    "guild_id": member.guild.id
                }
                await self.save_private_channel(vc.id, member.guild.id, self.private_channels[vc.id])
                await self.update_control_panel(member.guild)
            finally:
                self.creating_vc.discard(member.id)
            
        # A blocked member walking into a private channel. The old code
        # only looked at `before.channel`, so the check ran when someone
        # *left* -- blocking somebody never actually kept them out.
        if after.channel and after.channel.id in self.private_channels:
            blocked = self.blocked_users.get(after.channel.id) or []
            if member.id in blocked:
                owner_id = self.private_channels[after.channel.id].get("owner")
                if member.id != owner_id:
                    try:
                        await member.move_to(None, reason="J2C: blocked")
                    except (discord.Forbidden, discord.HTTPException):
                        pass
                    return

        # User left a private channel
        if before.channel and before.channel.id in self.private_channels:
                
            # Check if channel is empty
            if len(before.channel.members) == 0:
                try:
                    await before.channel.delete()
                except:
                    pass
                
                if before.channel.id in self.private_channels:
                    del self.private_channels[before.channel.id]
                    await self.delete_private_channel(before.channel.id)
                
                await self.update_control_panel(member.guild)

    async def publish_panel(self, guild, settings, *, replace_missing=True):
        channel = guild.get_channel(settings["control_channel_id"])
        if not channel:
            raise ValueError("Panel channel unavailable")
        message_id = settings.get("control_message_id")
        view = ControlPanelView(self, guild, settings)
        for attempt in range(2):
            try:
                if message_id:
                    try:
                        return await channel.get_partial_message(message_id).edit(
                            view=view, embed=None, content=None, allowed_mentions=discord.AllowedMentions.none()
                        )
                    except discord.NotFound as exc:
                        if exc.code != 10008 or not replace_missing:
                            raise
                        message_id = None
                message = await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
                return message
            except discord.HTTPException as exc:
                if attempt or exc.code != 50035 or "emoji" not in str(exc).lower():
                    raise
                # Custom emoji can disappear between deployment and sending.
                for item in view.walk_children():
                    if isinstance(item, ui.Button):
                        item.emoji = None

    async def update_control_panel(self, guild):
        settings = self.setup_data.get(guild.id, {})
        if not settings.get("control_channel_id") or not settings.get("control_message_id"):
            return
        try:
            await self.publish_panel(guild, settings, replace_missing=False)
        except (discord.HTTPException, ValueError) as exc:
            print(f"J2C panel refresh failed in {guild.id}: {exc}")

class ControlPanelView(LayoutView):
    def __init__(self, cog, guild, settings=None):
        super().__init__(timeout=None)
        self.cog = cog
        lobby = (settings or {}).get("join_channel_id")
        destination = f"<#{lobby}>" if lobby else "the voice lobby"
        rooms = [cid for cid, data in cog.private_channels.items()
                 if data["guild_id"] == guild.id and guild.get_channel(cid)]
        count = len(rooms)
        container = build_container(
            TextDisplay(room_title("room", "Voice to Create")),
            TextDisplay(f"Join {destination} to create a room. It closes when the last person leaves."),
            TextDisplay(f"-# {count} active room{'s' if count != 1 else ''}"),
        )
        groups = (
            ("Room", (
                ("limit", "Limit", self.set_limit), ("privacy", "Privacy", self.toggle_privacy),
                ("region", "Region", self.set_region))),
            ("Members", (
                ("invite", "Invite", self.invite_user), ("thread", "Thread", self.create_thread),
                ("kick", "Remove", self.kick_user))),
            ("Access", (
                ("untrust", "Revoke", self.untrust), ("block", "Block", self.block),
                ("unblock", "Unblock", self.unblock))),
            ("Ownership", (
                ("claim", "Claim", self.claim), ("transfer", "Transfer", self.transfer),
                ("delete", "Delete", self.delete_vc))),
        )
        for heading, actions in groups:
            container.add_item(Separator(visible=heading in ("Room", "Ownership")))
            container.add_item(TextDisplay(f"**{heading}**"))
            row = ActionRow()
            for key, label, callback in actions:
                button = ui.Button(label=label, style=discord.ButtonStyle.secondary,
                                   custom_id=f"j2c:{key}", emoji=room_icon(key))
                button.callback = callback
                row.add_item(button)
            container.add_item(row)
        self.add_item(container)

    async def on_error(self, interaction, error, item):
        await room_error(interaction, error)

    async def get_owned_vc(self, interaction: discord.Interaction) -> Optional[discord.VoiceChannel]:
        current = getattr(getattr(interaction.user, "voice", None), "channel", None)
        if current and self.cog.private_channels.get(current.id, {}).get("owner") == interaction.user.id:
            return current
        for vc_id, data in self.cog.private_channels.items():
            if data["owner"] == interaction.user.id and data["guild_id"] == interaction.guild.id:
                vc = interaction.guild.get_channel(vc_id)
                if vc:
                    return vc
        return None
    
    async def set_limit(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        modal = SetLimitModal(vc)
        await interaction.response.send_modal(modal)
    
    async def toggle_privacy(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        is_locked = not self.cog.private_channels[vc.id]["is_locked"]
        if is_locked:
            owner_access = vc.overwrites_for(interaction.user)
            owner_access.connect = True
            await vc.set_permissions(interaction.user, overwrite=owner_access)
        perms = vc.overwrites_for(interaction.guild.default_role)
        perms.connect = False if is_locked else None
        await vc.set_permissions(interaction.guild.default_role, overwrite=None if perms.is_empty() else perms)
        self.cog.private_channels[vc.id]["is_locked"] = is_locked
        await self.cog.save_private_channel(vc.id, interaction.guild.id, self.cog.private_channels[vc.id])
        await reply(interaction, "privacy", "Room locked" if is_locked else "Room unlocked", "Only members with access can join." if is_locked else "Server permissions now decide who can join.")
        await self.cog.update_control_panel(interaction.guild)

    
    async def create_thread(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        has_thread = not self.cog.private_channels[vc.id]["has_thread"]
        if has_thread:
            thread = await interaction.channel.create_thread(name=f"{vc.name} Discussion"[:100], auto_archive_duration=60)
            await thread.add_user(interaction.user)
        self.cog.private_channels[vc.id]["has_thread"] = has_thread
        await self.cog.save_private_channel(vc.id, interaction.guild.id, self.cog.private_channels[vc.id])
        if has_thread:
            await reply(interaction, "thread", "Discussion ready", f"Open {thread.mention} to chat with your room.")
        else:
            await reply(interaction, "thread", "Thread link cleared", "You can create a new discussion. The previous thread still exists.")
        await self.cog.update_control_panel(interaction.guild)
    
    async def untrust(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        options = [SelectOption(label=m.display_name, value=str(m.id))
                   for m, perms in vc.overwrites.items()
                   if isinstance(m, discord.Member) and not m.bot and m != interaction.user and perms.connect is True]
        if not options:
            await reply(interaction, "access", "No individual access", "Members currently join through server permissions.")
            return
        dropdown = UserSelectDropdown(options, "Choose members", self.untrust_selected)
        await reply(interaction, "untrust", "Revoke access", f"Choose whose personal access to {vc.mention} to remove. Server permissions still apply.", dropdown)

    async def untrust_selected(self, interaction, selected):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            return await no_room(interaction)
        for user_id in selected:
            member = interaction.guild.get_member(int(user_id))
            if member and member != interaction.user:
                perms = vc.overwrites_for(member)
                if perms.connect is True:
                    perms.connect = None
                    await vc.set_permissions(member, overwrite=None if perms.is_empty() else perms)
        await reply(interaction, "ok", "Access updated", "Personal access was removed for the selected members.")
    
    async def invite_user(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        options = []
        for member in interaction.guild.members:
            if (member not in vc.members and not member.bot and member != interaction.user):
                options.append(SelectOption(label=member.name, value=str(member.id)))
        if not options:
            await reply(interaction, "invite", "Nobody to invite", "All available members are already in your room.")
            return
        dropdown = UserSelectDropdown(options, "Select members to invite", self.invite_selected)
        await reply(interaction, "invite", "Invite members", f"Choose who can join {vc.mention}. They’ll receive a private invitation.", dropdown)
    
    async def invite_selected(self, interaction: discord.Interaction, selected: List[str]):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            return await no_room(interaction)
        sent = 0
        for user_id in selected:
            member = interaction.guild.get_member(int(user_id))
            if member:
                if member.id in self.cog.blocked_users.get(vc.id, []):
                    continue
                perms = vc.overwrites_for(member)
                perms.connect = True
                await vc.set_permissions(member, overwrite=perms)
                try:
                    await member.send(view=RoomNotice("invite", "You’re invited",
                        f"{interaction.user.mention} invited you to {vc.mention}. Join while the room is open."),
                        allowed_mentions=discord.AllowedMentions.none())
                    sent += 1
                except discord.HTTPException:
                    pass
        await reply(interaction, "invite", "Invitations", f"Delivered **{sent} of {len(selected)}** invitations. Blocked members and closed DMs can prevent delivery.")
    
    async def kick_user(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        options = []
        for member in vc.members:
            if member.id != interaction.user.id:
                options.append(SelectOption(label=member.name, value=str(member.id)))
        if not options:
            await reply(interaction, "kick", "No guests here", "You’re the only person in your room.")
            return
        dropdown = UserSelectDropdown(options, "Select members to kick", self.kick_selected)
        await reply(interaction, "kick", "Remove members", f"Choose who to disconnect from {vc.mention}. They can join again.", dropdown)
    
    async def kick_selected(self, interaction: discord.Interaction, selected: List[str]):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            return await no_room(interaction)
        removed = 0
        for user_id in selected:
            member = interaction.guild.get_member(int(user_id))
            if member and member in vc.members:
                await member.move_to(None)
                removed += 1
        await reply(interaction, "ok", "Room updated", f"Disconnected **{removed}** of the selected members.")
    
    async def set_region(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        regions = [
            SelectOption(label="Automatic", value="auto"), SelectOption(label="US West", value="us-west"),
            SelectOption(label="US East", value="us-east"), SelectOption(label="Europe", value="europe"),
            SelectOption(label="Singapore", value="singapore"), SelectOption(label="Japan", value="japan"),
            SelectOption(label="Brazil", value="brazil"), SelectOption(label="Australia", value="australia")
        ]
        dropdown = RegionSelectDropdown(regions, vc)
        await reply(interaction, "region", "Voice region", f"Choose a region for {vc.mention}, or let Discord decide automatically.", dropdown)
    
    async def unblock(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        if vc.id not in self.cog.blocked_users or not self.cog.blocked_users[vc.id]:
            await reply(interaction, "unblock", "Nobody is blocked", "Your block list is empty.")
            return
        options = []
        for user_id in self.cog.blocked_users[vc.id]:
            member = interaction.guild.get_member(user_id)
            if member:
                options.append(SelectOption(label=member.name, value=str(user_id)))
        if not options:
            await reply(interaction, "unblock", "No matching members", "The blocked members have left this server.")
            return
        dropdown = UserSelectDropdown(options, "Select users to unblock", self.unblock_selected)
        await reply(interaction, "unblock", "Unblock members", "Selected members can rejoin if their permissions allow it.", dropdown)
    
    async def unblock_selected(self, interaction: discord.Interaction, selected: List[str]):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            return await no_room(interaction)
        for user_id in selected:
            await self.cog.unblock_user(vc.id, int(user_id))
        await reply(interaction, "ok", "Block list updated", f"The selected members are no longer blocked from {vc.mention}.")
        await self.cog.update_control_panel(interaction.guild)
    
    async def claim(self, interaction: discord.Interaction):
        available_vcs = []
        for vc_id, data in self.cog.private_channels.items():
            if data["guild_id"] == interaction.guild.id:
                vc = interaction.guild.get_channel(vc_id)
                if vc:
                    owner = interaction.guild.get_member(data["owner"])
                    if interaction.user in vc.members and (not owner or owner not in vc.members):
                        available_vcs.append((vc, data))
        if not available_vcs:
            await reply(interaction, "claim", "No room to claim", "Join a room whose owner has left before claiming it.")
            return
        options = []
        for vc, data in available_vcs:
            owner_mention = f"<{data['owner']}>" if data['owner'] else "Unknown"
            options.append(SelectOption(label=f"{vc.name} (prev: {owner_mention})"[:100], value=str(vc.id)))
        dropdown = VCSelectDropdown(options, "Select VC to claim", self.claim_selected)
        await reply(interaction, "claim", "Claim a room", "Choose a room you’re in to take over its controls.", dropdown)
    
    async def claim_selected(self, interaction: discord.Interaction, selected: List[str]):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc_id = int(selected[0])
        vc = interaction.guild.get_channel(vc_id)
        data = self.cog.private_channels.get(vc_id)
        if not vc or not data or interaction.user not in vc.members or any(m.id == data["owner"] for m in vc.members):
            await reply(interaction, "error", "Room unavailable", "The owner returned or you left the room.")
            return
        self.cog.private_channels[vc.id]["owner"] = interaction.user.id
        await self.cog.save_private_channel(vc.id, interaction.guild.id, self.cog.private_channels[vc.id])
        await reply(interaction, "claim", "You own this room", f"You can now manage {vc.mention} from the panel.")
        await self.cog.update_control_panel(interaction.guild)
    
    async def transfer(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        options = []
        for member in vc.members:
            if member.id != interaction.user.id and not member.bot:
                options.append(SelectOption(label=member.name, value=str(member.id)))
        if not options:
            await reply(interaction, "transfer", "No eligible members", "Someone else needs to join your room first.")
            return
        dropdown = UserSelectDropdown(options, "Choose a new owner", self.transfer_selected)
        dropdown.max_values = 1
        await reply(interaction, "transfer", "Transfer ownership", f"Choose one member to manage {vc.mention}. You’ll give up your controls.", dropdown)
    
    async def transfer_selected(self, interaction: discord.Interaction, selected: List[str]):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            return await no_room(interaction)
        new_owner_id = int(selected[0])
        new_owner = interaction.guild.get_member(new_owner_id)
        if not new_owner or new_owner not in vc.members or new_owner.bot:
            await reply(interaction, "error", "Member unavailable", "Choose a member who is still in your room.")
            return
        self.cog.private_channels[vc.id]["owner"] = new_owner_id
        await self.cog.save_private_channel(vc.id, interaction.guild.id, self.cog.private_channels[vc.id])
        await reply(interaction, "transfer", "Ownership transferred", f"{new_owner.mention} now manages {vc.mention}.")
        await self.cog.update_control_panel(interaction.guild)
    
    async def delete_vc(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        confirm = ui.Button(label="Delete room", emoji=room_icon("delete"), style=discord.ButtonStyle.secondary)

        async def delete_confirmed(click):
            if not owns_room(click, vc):
                return await no_room(click)
            await click.response.defer()
            await vc.delete(reason="V2C: deletion confirmed by room owner")
            await click.edit_original_response(view=RoomNotice("ok", "Room deleted",
                "Join the lobby when you need another room."))
            await self.remove_room(click.guild, vc)

        confirm.callback = delete_confirmed
        await reply(interaction, "delete", "Delete this room?",
                    f"Everyone in {vc.mention} will be disconnected. This can’t be undone.", confirm)

    async def remove_room(self, guild, vc):
        if vc.id in self.cog.private_channels:
            del self.cog.private_channels[vc.id]
            await self.cog.delete_private_channel(vc.id)
        await self.cog.update_control_panel(guild)
    
    async def block(self, interaction: discord.Interaction):
        vc = await self.get_owned_vc(interaction)
        if not vc:
            await no_room(interaction)
            return
        options = []
        for member in interaction.guild.members:
            if (member not in vc.members and not member.bot and member != interaction.user):
                options.append(SelectOption(label=member.name, value=str(member.id)))
        if not options:
            await reply(interaction, "block", "Nobody available", "Only members outside your room can be blocked.")
            return
        dropdown = UserSelectDropdown(options, "Select members to block", self.block_selected)
        await reply(interaction, "block", "Block members", f"Selected members will be disconnected if they join {vc.mention}.", dropdown)
    
    async def block_selected(self, interaction: discord.Interaction, selected: List[str]):
        await interaction.response.defer(ephemeral=True, thinking=True)
        vc = await self.get_owned_vc(interaction)
        if not vc:
            return await no_room(interaction)
        for user_id in selected:
            await self.cog.block_user(vc.id, int(user_id))
        await reply(interaction, "block", "Block list updated", f"The selected members can no longer stay in {vc.mention}.")
        await self.cog.update_control_panel(interaction.guild)


class UserSelectDropdown(ui.Select):
    """
    A member picker that respects Discord's limits.

    Every caller built this from the full member list. Discord rejects a
    select menu with more than 25 options with a 400, so on any server
    above 25 members the BLOCK, INVITE, KICK, UNBLOCK and TRANSFER
    buttons simply failed -- the more successful the server, the more
    reliably broken. Capping here fixes all six call sites at once.
    """

    def __init__(self, options: List[SelectOption], placeholder: str, callback):
        total = len(options)
        options = options[:store.MAX_SELECT_OPTIONS]

        if total > store.MAX_SELECT_OPTIONS:
            placeholder = f"{placeholder} (first {len(options)} of {total})"
        # Discord also caps the placeholder itself at 100 characters.
        placeholder = placeholder[:100]

        super().__init__(
            placeholder=placeholder,
            options=options,
            min_values=1,
            # max_values must never exceed the number of options, and a
            # zero-option menu is rejected outright.
            max_values=max(1, len(options)),
        )
        self.callback_func = callback

    async def callback(self, interaction: discord.Interaction):
        await self.callback_func(interaction, self.values)

def owns_room(interaction, vc):
    cog = interaction.client.get_cog("JoinToCreate")
    return bool(cog and cog.private_channels.get(vc.id, {}).get("owner") == interaction.user.id)


class RegionSelectDropdown(ui.Select):
    def __init__(self, options: List[SelectOption], vc: discord.VoiceChannel):
        super().__init__(placeholder="Select a region", options=options)
        self.vc = vc
    async def callback(self, interaction: discord.Interaction):
        if not owns_room(interaction, self.vc):
            return await no_room(interaction)
        region = self.values[0]
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            await self.vc.edit(rtc_region=region if region != "auto" else None)
            await reply(interaction, "region", "Voice region updated", f"{self.vc.mention} now uses **{self.values[0]}**.")
        except discord.HTTPException as exc:
            await room_error(interaction, exc)

class VCSelectDropdown(ui.Select):
    def __init__(self, options: List[SelectOption], placeholder: str, callback):
        super().__init__(placeholder=placeholder, options=options, min_values=1, max_values=1)
        self.callback_func = callback
    async def callback(self, interaction: discord.Interaction):
        await self.callback_func(interaction, self.values)

class SetLimitModal(ui.Modal, title="Room capacity"):
    def __init__(self, vc: discord.VoiceChannel):
        super().__init__()
        self.vc = vc
        self.limit = ui.TextInput(
            label="People allowed · 0 removes the limit",
            placeholder="Enter a number between 0 and 99",
            default=str(vc.user_limit) if vc.user_limit else "0",
            max_length=2
        )
        self.add_item(self.limit)
    
    async def on_submit(self, interaction: discord.Interaction):
        if not owns_room(interaction, self.vc):
            return await no_room(interaction)
        try:
            limit = int(self.limit.value)
            if limit < 0 or limit > 99:
                raise ValueError
        except ValueError:
            return await reply(interaction, "error", "Enter a valid limit", "Choose 1–99 people or enter 0 for no limit.")
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            await self.vc.edit(user_limit=limit)
            cog = interaction.client.get_cog("JoinToCreate")
            if cog and self.vc.id in cog.private_channels:
                cog.private_channels[self.vc.id]["limit"] = limit
                await cog.save_private_channel(self.vc.id, interaction.guild.id, cog.private_channels[self.vc.id])
            await reply(interaction, "limit", "Room capacity updated", f"{self.vc.mention} · **{limit or 'Unlimited'}**")
            await cog.update_control_panel(interaction.guild)
        except discord.HTTPException as exc:
            await room_error(interaction, exc)

    async def on_error(self, interaction, error):
        await room_error(interaction, error)

async def setup(bot):
    await bot.add_cog(JoinToCreate(bot))
