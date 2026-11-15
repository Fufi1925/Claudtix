# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiMemberUpdate(commands.Cog):
    ALERT_ACTION = "member_update"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    async def is_blacklisted_guild(self, guild_id):
        async with aiosqlite.connect('db/block.db') as block_db:
            cursor = await block_db.execute("SELECT 1 FROM guild_blacklist WHERE guild_id = ?", (str(guild_id),))
            return await cursor.fetchone() is not None

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'memup', target_id=target_id)
        if not guild.me.guild_permissions.ban_members:
            await nuke_alert.handle_blind(self.bot, guild, self.ALERT_ACTION)
            return None
        try:
            async for entry in guild.audit_logs(action=action, limit=1):
                if entry.target.id == target_id:
                    now = datetime.datetime.now(pytz.utc)
                    created_at = entry.created_at
                    difference = (now - created_at).total_seconds() * 1000
                    if difference < 3600000:
                        return entry
        except Exception:
            pass
        return None

    def can_fetch_audit(self, guild_id, event_name, max_requests=5, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    @commands.Cog.listener()
    async def on_member_update(self, before, after):
        guild = before.guild

        if await self.is_blacklisted_guild(guild.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()
            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "memup"):
                return
            threshold = await nuke_thresholds.get(guild.id, "memup")

        if not threshold["advanced"] and not self.can_fetch_audit(guild.id, 'member_update'):
            return

        log_entry = await self.fetch_audit_logs(guild, discord.AuditLogAction.member_role_update, after.id, advanced=threshold["advanced"])
        if log_entry is None:
            return

        executor = log_entry.user
        if nuke_guard.should_skip(guild, executor, self.bot.user.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", 
                                  (guild.id, executor.id)) as cursor:
                extra_owner_status = await cursor.fetchone()
            if extra_owner_status:
                return

            async with db.execute("SELECT memup FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", 
                                  (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()
            if whitelist_status and whitelist_status[0]:
                return

        try:
            new_role = next(role for role in after.roles if role not in before.roles)
        except StopIteration:
            return

        # ── Sonderfall: jemand hebt sich SELBST auf Administrator ────
        # Vom Nutzer genau so bestellt, und die Regel ist enger als
        # sie zuerst klingt:
        #   * Wer **schon** Administrator hat, darf alles. Da wird
        #     nichts angefasst -- er koennte sich die Rechte ohnehin
        #     jederzeit selbst geben, ein Eingriff waere Theater.
        #   * Wer **keinen** Administrator hat und sich selbst eine
        #     Rolle **mit** Administrator gibt: zehn Minuten Timeout,
        #     Rolle weg, Eintrag im Log-Kanal. **Keine DM an den
        #     Inhaber** -- ausdruecklich so gewollt.
        #   * Gibt er sich selbst eine Rolle mit anderen Rechten
        #     (bannen, kicken, Kanaele): **gar nichts**. Das ist die
        #     ausdrueckliche Ansage „nie nie reagiren".
        # Der Unterschied zur Fremdvergabe weiter unten: dort greift
        # der Anti-Nuke bei jedem gefaehrlichen Recht. Hier geht es um
        # die eigene Person, und da zaehlt allein der Sprung auf
        # Administrator.
        if executor.id == after.id:
            if not new_role.permissions.administrator:
                # Selbstvergabe ohne Administrator: nicht unsere Sache.
                return

            # Hatte er den Administrator schon vorher -- ueber eine
            # andere Rolle? Dann ist nichts dazugekommen, was er nicht
            # ohnehin haette.
            hatte_admin = any(
                rolle.permissions.administrator
                for rolle in before.roles
            )
            if hatte_admin:
                return

            await self.handle_self_escalation(after, new_role)
            return

        if any([
            new_role.permissions.ban_members,
            new_role.permissions.administrator,
            new_role.permissions.manage_guild,
            new_role.permissions.manage_channels,
            new_role.permissions.manage_roles,
            new_role.permissions.mention_everyone,
            new_role.permissions.manage_webhooks
        ]):
            if not nuke_thresholds.reached(guild.id, "memup", executor.id, settings=threshold, event_id=getattr(log_entry, "id", None), created_at=getattr(log_entry, "created_at", None)):
                return

            await self.take_action_and_revert(after, executor, new_role)
            await asyncio.sleep(3)

    async def handle_self_escalation(self, member, new_role):
        """Jemand hat sich selbst auf Administrator gehoben.

        Zehn Minuten Timeout, Rolle wieder weg, ein Satz in den
        Log-Kanal. Kein Bann: der Fall ist ein anderer als ein Nuke --
        hier versucht meist ein Moderator, seine eigenen Rechte
        auszuweiten. Das gehoert gestoppt und protokolliert, nicht mit
        dem groessten Hammer beantwortet.

        Reihenfolge: **erst die Rolle weg, dann der Timeout.** Ein
        Timeout hindert niemanden daran, Administrator zu sein -- die
        Rechte wirken weiter. Andersherum waere die gefaehrliche Rolle
        zehn Minuten laenger aktiv.
        """
        guild = member.guild
        grund = "Selbst Administrator-Rolle vergeben"

        rolle_weg = False
        try:
            await member.remove_roles(new_role, reason=grund)
            rolle_weg = True
        except (discord.Forbidden, discord.HTTPException):
            pass

        getimeoutet = False
        try:
            await member.timeout(
                datetime.timedelta(minutes=10), reason=grund
            )
            getimeoutet = True
        except (discord.Forbidden, discord.HTTPException):
            pass

        await nuke_alert.report_self_escalation(
            self.bot, guild, member, new_role,
            role_removed=rolle_weg, timed_out=getimeoutet,
        )

    async def take_action_and_revert(self, member, executor, new_role):
        guild = member.guild
        retries = 3
        reason = "Member Role Update with Dangerous Permissions | Unwhitelisted User"
        repaired = False
        while retries > 0:
            try:
                await member.remove_roles(new_role, reason=reason)
                # The dangerous role is off them: the attack is undone
                # regardless of what the ban does.
                repaired = True
                await member.guild.ban(executor, reason=reason)
                await nuke_alert.handle_stopped(
                    self.bot, guild, "member_update", executor=executor,
                    clean=False,
                )
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "member_update", executor=executor,
                    repaired=repaired,
                )
                return
            except discord.HTTPException as e:
                if e.status == 429:
                    retry_after = e.response.headers.get('Retry-After')
                    if retry_after:
                        await asyncio.sleep(float(retry_after))
                        retries -= 1
                else:
                    return
            except discord.errors.RateLimited as e:
                await asyncio.sleep(e.retry_after)
                retries -= 1
            except Exception:
                return
        return
