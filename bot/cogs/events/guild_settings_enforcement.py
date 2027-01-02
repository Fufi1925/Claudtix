"""
Makes the per-guild settings actually do something.

Each setting in utils/guild_settings.py acts in exactly one place:

  mention_prefix_response            core/universitybot.py
  delete_command_messages, _delay    on_command_completion below
  command_cooldown, disabled_commands guild_settings_check (prefix and hybrid
                                     commands), interaction_check (slash only)
  require_reason_moderation,
  protect_admin_roles                moderation_guard, before a command runs
  dm_mod_actions                     utils/moderation_notices.py
  mod_log_channel                    on_moderation_action below
  warn_threshold, warn_action,
  warn_mute_minutes                  escalate, after every warning
  embed_color, compact_embeds,
  show_command_footer                utils/message_style.py
  same_voice_only, dj_role,
  queue_limit                        cogs/commands/music.py
"""

from __future__ import annotations

from datetime import timedelta
import logging
import time

import discord
from discord.ext import commands, tasks

from core import Cog
from utils import guild_locale, guild_settings
from utils.guild_settings import both

LOG = logging.getLogger(__name__)
MODERATION_COMMANDS = {"ban", "kick", "mute", "warn"}

# (guild_id, member_id) -> last command timestamp, for command_cooldown.
_last_command: dict[tuple[int, int], float] = {}


def say(guild_id: int, de: str, en: str) -> str:
    return de if guild_locale.language(guild_id) == "de" else en


class GuildSettingsEnforcement(Cog):
    def __init__(self, client):
        self.client = client

    def cog_unload(self):
        self.role_rules.cancel()

    @tasks.loop(minutes=15)
    async def role_rules(self):
        import logging
        from utils.ai_role_tools import apply_rules
        for guild in self.client.guilds:
            try:
                await apply_rules(guild)
            except Exception:
                logging.getLogger(__name__).exception("Role rule failed for guild %s",guild.id)


    # ── warm the cache ────────────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_ready(self):
        if not self.role_rules.is_running():
            self.role_rules.start()
            from utils.ai_server_plan import test_guild_readiness
            await test_guild_readiness(self.client)
        try:
            await guild_settings.load_all()
        except Exception:
            LOG.exception("Could not preload the server settings")

    @commands.Cog.listener()
    async def on_guild_join(self, guild: discord.Guild):
        from utils import guild_modules
        await guild_modules.initialize_guild(guild.id)
        await guild_settings.load(guild.id)

    # ── after a command ran ───────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_command_completion(self, ctx: commands.Context):
        # A slash command has no message to remove.
        if not ctx.guild or ctx.interaction is not None:
            return
        await guild_settings.load(ctx.guild.id)
        if not guild_settings.get_bool(ctx.guild.id, "delete_command_messages"):
            return
        delay = guild_settings.get_int(ctx.guild.id, "delete_command_delay")
        try:
            await ctx.message.delete(delay=delay or None)
        except discord.HTTPException:
            pass

    # ── moderation log ────────────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_moderation_action(self, event):
        try:
            await self.write_log(event)
        except Exception:
            LOG.exception("Could not write the moderation log")

    async def write_log(self, event) -> bool:
        """One message per confirmed action. The detailed logging module keeps its own channel."""
        from utils.moderation_logging import TITLES

        guild = event.guild
        # Audit events repeat what the bot already reported itself.
        if event.source == "audit" or event.action not in TITLES:
            return False
        await guild_settings.load(guild.id)
        channel = guild.get_channel(guild_settings.get_id(guild.id, "mod_log_channel"))
        if channel is None:
            return False
        logs = self.client.get_cog("Logging")
        if logs is not None:
            target = await logs._log_destination(guild, "member_moderation")
            if target is not None and target[0].id == channel.id:
                return False  # The logging module already writes there.
        moderator = getattr(event.moderator, "mention", None) or (
            f"<@{event.moderator}>" if str(event.moderator or "").isdigit() else str(event.moderator or "CloudTIX"))
        reason = discord.utils.escape_markdown(str(event.reason or ""))[:800] or say(guild.id, "Kein Grund angegeben", "No reason provided")
        from utils import emoji
        from utils.panels import container
        icon, title = TITLES[event.action][0], say(guild.id, *LOG_TITLES[event.action])
        lines = [f"**{say(guild.id, 'Mitglied', 'Member')}:** <@{event.user_id}> (`{event.user_id}`)",
                 f"**{say(guild.id, 'Von', 'By')}:** {moderator}", f"**{say(guild.id, 'Grund', 'Reason')}:** {reason}"]
        if event.until:
            lines.append(f"**{say(guild.id, 'Endet', 'Ends')}:** <t:{int(event.until.timestamp())}:R>")
        if event.count is not None:
            lines.append(f"**{say(guild.id, 'Aktive Verwarnungen', 'Active warnings')}:** {event.count}")
        from utils.message_style import GREY
        view = discord.ui.LayoutView(timeout=None)
        view.add_item(container(discord.ui.TextDisplay(f"### {getattr(emoji, icon, '')} {title}"),
                                discord.ui.TextDisplay("\n".join(lines)), accent_color=GREY))
        await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
        return True


LOG_TITLES = {
    "kick": both("Vom Server entfernt", "Kicked from the server"), "ban": both("Mitglied gebannt", "Member banned"),
    "unban": both("Mitglied entbannt", "Member unbanned"), "timeout": both("Timeout gesetzt", "Timeout applied"),
    "untimeout": both("Timeout aufgehoben", "Timeout removed"), "voice_mute": both("Im Sprachkanal stummgeschaltet", "Muted in voice"),
    "voice_unmute": both("Im Sprachkanal wieder freigegeben", "Unmuted in voice"), "deafen": both("Ton ausgeschaltet", "Deafened in voice"),
    "undeafen": both("Ton wieder eingeschaltet", "Undeafened in voice"), "warn": both("Mitglied verwarnt", "Member warned"),
    "warning_removed": both("Verwarnung gelöscht", "Warning removed"), "warnings_cleared": both("Alle Verwarnungen gelöscht", "All warnings cleared"),
}


async def setup(bot):
    bot.before_invoke(moderation_guard)
    await bot.add_cog(GuildSettingsEnforcement(bot))


# ══════════════════════════════════════════════════════════════════════════
#  Checks before a command
# ══════════════════════════════════════════════════════════════════════════


class SettingsBlocked(commands.CheckFailure):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def _blocked(guild_id: int, name: str, author) -> str | None:
    """The reason why this command may not run now, or None. Starts the waiting time."""
    root = name.split()[0]
    disabled = guild_settings.disabled_commands(guild_id)
    if name in disabled or root in disabled:
        return say(guild_id, f"`{root}` ist auf diesem Server ausgeschaltet.", f"`{root}` is disabled on this server.")
    cooldown = guild_settings.get_int(guild_id, "command_cooldown")
    rights = getattr(author, "guild_permissions", None)
    if cooldown <= 0 or rights and (rights.manage_messages or rights.administrator):
        return None
    now, key = time.monotonic(), (guild_id, author.id)
    waiting = cooldown - (now - _last_command.get(key, -cooldown))
    if waiting > 0:
        seconds = int(waiting) + 1
        return say(guild_id, f"Nicht so schnell. Versuche es in {seconds} s noch einmal.", f"Slow down. Try again in {seconds}s.")
    _last_command[key] = now
    if len(_last_command) > 5000:  # Keep the dict from growing without bound on busy bots.
        for old in [item for item, stamp in _last_command.items() if stamp < now - 300]:
            _last_command.pop(old, None)
    return None


async def guild_settings_check(ctx: commands.Context) -> bool:
    """Runs before every prefix and hybrid command. Registered from core/universitybot.py."""
    from utils.owner_commands import is_owner_actor
    if ctx.guild is None or ctx.command is None or is_owner_actor(ctx.author):
        return True
    await guild_settings.load(ctx.guild.id)
    reason = _blocked(ctx.guild.id, ctx.command.qualified_name.lower(), ctx.author)
    if reason:
        raise SettingsBlocked(reason)
    return True


async def interaction_check(interaction: discord.Interaction) -> bool:
    """The same rules for commands that only exist as slash commands."""
    from discord.ext.commands.hybrid import HybridAppCommand
    command = interaction.command
    if interaction.type is not discord.InteractionType.application_command or not isinstance(command, discord.app_commands.Command) or isinstance(command, HybridAppCommand):
        return True  # Hybrid commands pass guild_settings_check.
    await guild_settings.load(interaction.guild_id)
    reason = _blocked(interaction.guild_id, command.qualified_name.lower(), interaction.user)
    if reason:
        await interaction.response.send_message(reason, ephemeral=True)
    return not reason


async def moderation_guard(ctx: commands.Context) -> None:
    """Reason and staff protection. Runs after the arguments are known, unlike a check."""
    if ctx.guild is None or ctx.command is None or ctx.command.qualified_name.lower() not in MODERATION_COMMANDS:
        return
    gid = ctx.guild.id
    await guild_settings.load(gid)
    if guild_settings.get_bool(gid, "require_reason_moderation") and "reason" in ctx.command.clean_params and not str(ctx.kwargs.get("reason") or "").strip():
        raise SettingsBlocked(say(gid, "Auf diesem Server braucht jede Strafe einen Grund. Schreibe ihn hinter den Befehl.",
                                   "This server requires a reason for every punishment. Add it after the command."))
    from utils.owner_commands import is_owner_actor
    target = next((value for value in (*ctx.args, *ctx.kwargs.values()) if isinstance(value, (discord.Member, discord.User))), None)
    member = ctx.guild.get_member(target.id) if target is not None else None
    if not is_owner_actor(ctx.author) and guild_settings.protected(ctx.guild, member, ctx.author.id):
        raise SettingsBlocked(say(gid, "Administratoren sind auf diesem Server geschützt.", "Administrators are protected on this server."))


# ══════════════════════════════════════════════════════════════════════════
#  Warnings
# ══════════════════════════════════════════════════════════════════════════


async def escalate(bot, guild, member, count: int) -> str | None:
    """Punish a member who reached the limit. Returns one sentence about the result, or None."""
    if guild is None or member is None:
        return None
    await guild_settings.load(guild.id)
    limit, action = guild_settings.get_int(guild.id, "warn_threshold"), guild_settings.get(guild.id, "warn_action")
    if limit <= 0 or action == "none" or count < limit:
        return None
    me = guild.me
    right = {"mute": "moderate_members", "kick": "kick_members", "ban": "ban_members"}[action]
    if (member.id == guild.owner_id or guild_settings.protected(guild, member, None) or action == "mute" and member.guild_permissions.administrator
            or not getattr(me.guild_permissions, right) or me.top_role <= member.top_role):
        return say(guild.id, "Die Grenze für Verwarnungen ist erreicht, CloudTIX darf dieses Mitglied aber nicht bestrafen.",
                    "The warning limit is reached, but CloudTIX may not punish this member.")
    reason = say(guild.id, f"Automatisch nach {count} Verwarnungen", f"Automatic after {count} warnings")
    from utils.moderation_notices import notice_context
    try:
        with notice_context(reason=reason, moderator="CloudTIX"):
            if action == "mute":
                await member.timeout(timedelta(minutes=guild_settings.get_int(guild.id, "warn_mute_minutes")), reason=reason)
            elif action == "kick":
                await member.kick(reason=reason)
            else:
                await member.ban(reason=reason, delete_message_seconds=0)
    except discord.HTTPException:
        LOG.info("Warning escalation refused by Discord (guild=%s, action=%s)", guild.id, action)
        return say(guild.id, "Die Grenze für Verwarnungen ist erreicht, Discord hat die Strafe aber abgelehnt.",
                    "The warning limit is reached, but Discord refused the punishment.")
    return {"mute": say(guild.id, "Grenze erreicht: Timeout gesetzt.", "Limit reached: timeout applied."),
            "kick": say(guild.id, "Grenze erreicht: vom Server entfernt.", "Limit reached: kicked from the server."),
            "ban": say(guild.id, "Grenze erreicht: gebannt.", "Limit reached: banned.")}[action]
