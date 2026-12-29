"""Private Roblox profile confirmation and role-gated Discord review."""
from utils.emoji import SUCCESS
import asyncio
from collections import defaultdict
from hashlib import sha256
import logging
import time

import discord
from discord.ext import commands, tasks

from utils import discord_control_store as store, guild_modules, rp_parser
from utils.custom_bots import owns
from utils.nickname_service import icon, lookup, notice, safe, tr

LOG = logging.getLogger(__name__)
NONE = discord.AllowedMentions.none()
MAX_SOURCE_AGE = 600


def username(message):
    value = message.content.strip().removeprefix("@")
    return value if rp_parser.USERNAME.fullmatch(value) and not message.attachments else None


def source_hash(message):
    return sha256(message.content.encode()).hexdigest()


def recent(message):
    return (discord.utils.utcnow() - message.created_at).total_seconds() < MAX_SOURCE_AGE


def button(label, emoji, style=discord.ButtonStyle.secondary, **kwargs):
    return discord.ui.Button(label=label, emoji=emoji, style=style, **kwargs)


def container(*items):
    box = discord.ui.Container(accent_colour=discord.Colour(0x909090))
    for item in items:
        box.add_item(item)
    return box


def card(*items):
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(container(*items))
    return view


def heading(text):
    return discord.ui.TextDisplay(f"## {icon('discord', '▪️')} {safe(text)}")


def profile_content(profile):
    text = discord.ui.TextDisplay(
        f"{icon('profile', '👤')} [@{safe(profile['name'])}]"
        f"(https://www.roblox.com/users/{int(profile['id'])}/profile)"
    )
    if profile.get("avatar"):
        return discord.ui.Section(text, accessory=discord.ui.Thumbnail(profile["avatar"], description="Roblox avatar"))
    return text


def sticky_view(gid, config):
    title = config["sticky_title"] or tr(gid, "Discord Kontrolle", "Discord Check")
    text = config["sticky_text"] or tr(
        gid, "Schreib deinen Roblox-@Benutzernamen in diesen Kanal. Bestätige das Profil per DM oder mit dem Button.",
        "Post your Roblox @username in this channel. Confirm the profile by DM or with the button.",
    )
    item = OpenPreview(button(tr(gid, "Profil privat öffnen", "Open profile privately"), icon("profile", "👤"),
                              custom_id=f"discord-control:open:{gid}"))
    return card(heading(title), discord.ui.TextDisplay(safe(text)), discord.ui.ActionRow(item))


def review_view(source, profile, config):
    gid = source.guild.id
    title = config["review_title"] or tr(gid, "Neue Discord-Kontrolle", "New Discord check")
    text = config["review_text"] or tr(gid, "Ein Teammitglied prüft die Anfrage.", "A team member will review this request.")
    roles = " ".join(f"<@&{rid}>" for rid in config["team_role_ids"])
    row = discord.ui.ActionRow()
    for action, label, style, emoji in (
        ("accept", tr(gid, "Annehmen", "Approve"), discord.ButtonStyle.success, icon("check", "✅")),
        ("reject", tr(gid, "Ablehnen", "Decline"), discord.ButtonStyle.danger, icon("cross", "❌")),
    ):
        row.add_item(ReviewAction(button(label, emoji, style, custom_id=f"discord-control:{action}:{source.id}")))
    return card(heading(title), discord.ui.TextDisplay(f"{source.author.mention} · {roles}"),
                profile_content(profile), discord.ui.TextDisplay(safe(text)), row)


async def feedback(interaction, gid, de, en):
    sender = interaction.followup.send if interaction.response.is_done() else interaction.response.send_message
    await sender(view=notice(gid, de, en), ephemeral=True, allowed_mentions=NONE)


class ProfilePreview(discord.ui.LayoutView):
    def __init__(self, feature, source, profile, confirmation_hash):
        super().__init__(timeout=180)
        self.feature, self.source, self.profile = feature, source, profile
        self.confirmation_hash = confirmation_hash
        gid = source.guild.id
        self.busy = False
        yes = button(tr(gid, "Ja, das bin ich", "Yes, that’s me"), icon("check", "✅"), discord.ButtonStyle.success)
        no = button(tr(gid, "Nein, abbrechen", "No, cancel"), icon("cross", "❌"))
        yes.callback, no.callback = self.confirm, self.cancel
        self.add_item(container(
            heading(tr(gid, "Bist du das?", "Is this you?")), profile_content(profile),
            discord.ui.TextDisplay(tr(gid,
                "Bei Ja wird dein verlinktes Roblox-Profil mit Avatar im Kanal veröffentlicht. Das Team wird zur Prüfung benachrichtigt.",
                "Choose Yes to post your Roblox profile link and avatar in the channel and notify the review team.")),
            discord.ui.ActionRow(yes, no),
        ))

    async def interaction_check(self, interaction):
        return interaction.user.id == self.source.author.id and not self.busy

    async def confirm(self, interaction):
        if self.busy:
            return
        self.busy = True
        gid = self.source.guild.id
        try:
            await interaction.response.defer()
            posted = await self.feature.submit(self.source, self.profile, self.confirmation_hash)
            await interaction.edit_original_response(view=notice(
                gid,
                "Zur Teamprüfung gesendet." if posted else "Diese Eingabe ist abgelaufen oder wurde bereits eingereicht.",
                "Sent to the review team." if posted else "This entry has expired or was already submitted.",
            ), allowed_mentions=NONE)
            self.stop()
        except discord.HTTPException:
            await feedback(interaction, gid, "Discord konnte die Anfrage nicht senden. Bitte versuche es erneut.",
                           "Discord could not send the request. Please try again.")
        finally:
            self.busy = False

    async def cancel(self, interaction):
        self.busy = True
        self.stop()
        await interaction.response.edit_message(view=notice(self.source.guild.id, "Abgebrochen.", "Cancelled."),
                                                allowed_mentions=NONE)


class OpenPreview(discord.ui.DynamicItem[discord.ui.Button], template=r"discord-control:open:(?P<guild>[0-9]{17,20})"):
    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(item)

    async def callback(self, interaction):
        feature = interaction.client.get_cog("DiscordControl")
        if feature:
            await feature.open_preview(interaction)


class ReviewAction(discord.ui.DynamicItem[discord.ui.Button], template=r"discord-control:(accept|reject):[0-9]{17,20}"):
    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(item)

    async def callback(self, interaction):
        feature = interaction.client.get_cog("DiscordControl")
        if feature:
            _, action, source_id = self.item.custom_id.split(":")
            await feature.decide(interaction, action, int(source_id))


class DiscordControl(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.channels = {}
        self.dirty = set()
        self.sticky_retry = {}
        self.locks = defaultdict(asyncio.Lock)
        self.cooldowns = {}
        self.preview_cooldowns = {}
        self.next_sync = 0

    async def cog_load(self):
        self.bot.add_dynamic_items(OpenPreview, ReviewAction)
        self.maintain.start()

    def cog_unload(self):
        self.maintain.cancel()
        self.bot.remove_dynamic_items(OpenPreview, ReviewAction)

    def owned(self, guild_id):
        return owns(guild_id, getattr(self.bot.user, "id", None))

    async def active(self, channel):
        gid = channel.guild.id
        if not self.owned(gid) or not guild_modules.is_enabled(gid, "discord-control"):
            return None
        config, _, _ = await store.settings(gid)
        return config if config["enabled"] and config["channel_id"] == str(channel.id) else None

    async def configure(self, guild, config):
        async with self.locks[guild.id]:
            await store.save(guild.id, config)
            self.set_channel(guild.id, config)
            self.dirty.add(guild.id)
            try:
                await self.refresh_sticky(guild)
            except discord.HTTPException:
                self.sticky_retry[guild.id] = time.monotonic() + 60
                return False
            self.sticky_retry.pop(guild.id, None)
            self.dirty.discard(guild.id)
            return True

    def set_channel(self, gid, config):
        if config["enabled"] and config["channel_id"]:
            self.channels[gid] = int(config["channel_id"])
        else:
            self.channels.pop(gid, None)

    async def refresh_sticky(self, guild):
        config, old_channel_id, old_message_id = await store.settings(guild.id)
        active = config["enabled"] and guild_modules.is_enabled(guild.id, "discord-control")
        target = guild.get_channel(int(config["channel_id"])) if active and config["channel_id"] else None
        old_channel = guild.get_channel(int(old_channel_id)) if old_channel_id else None
        replacement = await target.send(view=sticky_view(guild.id, config), allowed_mentions=NONE) if target else None
        try:
            if old_channel and old_message_id:
                try:
                    await old_channel.get_partial_message(int(old_message_id)).delete()
                except discord.NotFound:
                    pass
            await store.set_sticky(guild.id, target.id if target else None, replacement.id if replacement else None)
        except Exception:
            if replacement:
                try:
                    await replacement.delete()
                except discord.HTTPException:
                    LOG.warning("Could not remove a replacement Discord Check sticky message")
            raise

    @tasks.loop(seconds=8)
    async def maintain(self):
        if time.monotonic() >= self.next_sync:
            try:
                configs = await store.configured()
                self.channels.clear()
                for gid, (config, sticky_channel, sticky_message) in configs.items():
                    if self.owned(gid):
                        self.set_channel(gid, config)
                        active = config["enabled"] and guild_modules.is_enabled(gid, "discord-control")
                        if (active and (not self.next_sync or not sticky_message or config["channel_id"] != sticky_channel)
                                or not active and sticky_message):
                            self.dirty.add(gid)
                await store.expire()
                self.next_sync = time.monotonic() + 60
            except Exception:
                LOG.warning("Could not refresh Discord Check configuration", exc_info=True)
        now = time.monotonic()
        ready = [gid for gid in self.dirty if self.sticky_retry.get(gid, 0) <= now]
        for gid in ready[:20]:
            guild = self.bot.get_guild(gid)
            self.dirty.discard(gid)
            if not guild or not self.owned(gid):
                self.sticky_retry.pop(gid, None)
                continue
            try:
                async with self.locks[gid]:
                    await self.refresh_sticky(guild)
            except Exception:
                LOG.warning("Could not publish Discord Check sticky message", exc_info=True)
                self.sticky_retry[gid] = time.monotonic() + 60
                self.dirty.add(gid)
            else:
                self.sticky_retry.pop(gid, None)

    @maintain.before_loop
    async def before_maintain(self):
        await self.bot.wait_until_ready()

    def limit(self, uid, gid, *, button_preview=False):
        now = time.monotonic()
        cooldowns = self.preview_cooldowns if button_preview else self.cooldowns
        if len(cooldowns) >= 4096:
            for entry, until in list(cooldowns.items()):
                if until <= now:
                    del cooldowns[entry]
        key = (gid, uid)
        if len(cooldowns) >= 4096 or cooldowns.get(key, 0) > now:
            return False
        cooldowns[key] = now + 12
        return True

    @commands.Cog.listener()
    async def on_message(self, message):
        if not message.guild or self.channels.get(message.guild.id) != message.channel.id:
            return
        gid = message.guild.id
        if not guild_modules.is_enabled(gid, "discord-control"):
            return
        if message.author.id == self.bot.user.id and any(
            getattr(item, "custom_id", None) == f"discord-control:open:{gid}"
            for box in message.components for row in getattr(box, "children", ())
            for item in getattr(row, "children", ())
        ):
            return
        self.dirty.add(gid)
        name = username(message)
        if message.author.bot or not name or not self.limit(message.author.id, gid):
            return
        if not await self.active(message.channel):
            return
        try:
            profile = await lookup(name)
            view = ProfilePreview(self, message, profile, source_hash(message))
        except (TimeoutError, ValueError):
            view = notice(gid, "Das Roblox-Profil konnte gerade nicht geladen werden. Prüfe deinen @Benutzernamen.",
                          "The Roblox profile could not be loaded. Check your @username and try again.")
        try:
            await message.author.send(view=view, allowed_mentions=NONE)
        except discord.HTTPException:
            # Members can use the sticky button for a private channel interaction.
            return

    @commands.Cog.listener()
    async def on_raw_message_delete(self, payload):
        gid = payload.guild_id
        if not gid or self.channels.get(gid) != payload.channel_id:
            return
        async with self.locks[gid]:
            _, _, panel_id = await store.settings(gid)
            if panel_id == str(payload.message_id):
                self.dirty.add(gid)

    async def open_preview(self, interaction):
        gid = interaction.guild_id
        await interaction.response.defer(ephemeral=True, thinking=True)
        if not self.limit(interaction.user.id, gid, button_preview=True):
            await feedback(interaction, gid, "Bitte warte kurz vor der nächsten Vorschau.",
                           "Please wait a moment before opening another preview.")
            return
        try:
            if not isinstance(interaction.channel, discord.TextChannel) or not await self.active(interaction.channel):
                raise ValueError
            _, _, panel_id = await store.settings(gid)
            if not interaction.message or str(interaction.message.id) != panel_id:
                # The sticky can move as this interaction arrives.
                if not interaction.message or interaction.message.author.id != self.bot.user.id:
                    raise ValueError
            async for source in interaction.channel.history(limit=50):
                name = username(source)
                if source.author.id == interaction.user.id and recent(source) and name:
                    profile = await lookup(name)
                    await interaction.followup.send(view=ProfilePreview(self, source, profile, source_hash(source)),
                                                    ephemeral=True, allowed_mentions=NONE)
                    return
        except (discord.HTTPException, TimeoutError, ValueError):
            pass
        await feedback(interaction, gid, "Kein Profil geöffnet. Schreib deinen Roblox-@Benutzernamen in den Kanal und versuche es erneut.",
                       "No profile opened. Post your Roblox @username in the channel and try again.")

    async def submit(self, source, profile, expected_hash):
        guild = source.guild
        async with self.locks[guild.id]:
            config = await self.active(source.channel)
            if not config or not recent(source) or await store.review(guild.id, source.id):
                return False
            try:
                original = await source.channel.fetch_message(source.id)
            except discord.NotFound:
                return False
            if source_hash(original) != expected_hash or original.author.id != source.author.id:
                return False
            role_ids = config["team_role_ids"]
            if not role_ids or not all(guild.get_role(int(rid)) for rid in role_ids):
                return False
            mentions = discord.AllowedMentions(users=[source.author],
                roles=[discord.Object(id=int(rid)) for rid in role_ids], everyone=False, replied_user=False)
            posted = await original.reply(view=review_view(original, profile, config), allowed_mentions=mentions)
            try:
                await store.record(guild.id, source.id, source.channel.id, posted.id, expected_hash)
            except Exception:
                await posted.delete()
                raise
            self.dirty.add(guild.id)
            return True

    async def decide(self, interaction, action, source_id):
        await interaction.response.defer(ephemeral=True, thinking=True)
        guild = interaction.guild
        if not guild or not isinstance(interaction.channel, discord.TextChannel):
            return
        try:
            async with self.locks[guild.id]:
                config = await self.active(interaction.channel)
                if not config or not isinstance(interaction.user, discord.Member) or not any(
                    str(role.id) in config["team_role_ids"] for role in interaction.user.roles
                ):
                    await feedback(interaction, guild.id, "Für diese Prüfung brauchst du eine Teamrolle.",
                                   "You need a review role to decide this request.")
                    return
                review = await store.review(guild.id, source_id)
                if not review or review["closed"] or review["expires_at"] <= time.time() or not interaction.message or (
                    review["channel_id"], review["card_id"]
                ) != (str(interaction.channel.id), str(interaction.message.id)):
                    await feedback(interaction, guild.id, "Diese Prüfung ist geschlossen.", "This review is closed.")
                    return
                original = await interaction.channel.fetch_message(source_id)
                if original.author.id == interaction.user.id:
                    await feedback(interaction, guild.id, "Deine eigene Eingabe muss ein anderes Teammitglied prüfen.",
                                   "Another team member must review your entry.")
                    return
                if source_hash(original) != review["content_hash"]:
                    await feedback(interaction, guild.id, "Die Eingabe wurde bearbeitet. Bitte lass eine neue Nachricht einreichen.",
                                   "The entry was edited. Ask the member to submit a new message.")
                    return
                if action == "accept":
                    emoji_id = config["reaction_emoji_id"]
                    emoji = guild.get_emoji(int(emoji_id)) if emoji_id else None
                    await original.add_reaction(emoji or SUCCESS)
                    try:
                        await interaction.message.delete()
                    except discord.NotFound:
                        pass
                    await store.close(guild.id, source_id)
                else:
                    await interaction.message.edit(view=card(
                        heading(tr(guild.id, "Discord-Kontrolle abgelehnt", "Discord check declined")),
                        discord.ui.TextDisplay(original.author.mention),
                    ), allowed_mentions=NONE)
                    await store.close(guild.id, source_id)
            await feedback(interaction, guild.id, "Entscheidung gespeichert.", "Decision saved.")
        except discord.HTTPException:
            await feedback(interaction, guild.id, "Discord konnte die Entscheidung nicht abschließen.",
                           "Discord could not complete the decision.")
