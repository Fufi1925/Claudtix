import asyncio
import logging
import time

from discord.ext import commands, tasks

from utils import verification_guard as guard
from utils import verification_security as web_security

LOG = logging.getLogger(__name__)


class VerificationMembershipGuard(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.pause_until = 0
        self.last_security_cleanup = 0

    async def cog_load(self):
        self.check_memberships.start()

    def cog_unload(self):
        self.check_memberships.cancel()

    @tasks.loop(seconds=15)
    async def check_memberships(self):
        # Cleanup is independent of Discord rate-limit pauses in the guard.
        if time.time() - self.last_security_cleanup >= 60:
            try:
                await web_security.cleanup()
                self.last_security_cleanup = time.time()
            except Exception:
                LOG.exception("Temporäre Web-Verifizierung konnte nicht bereinigt werden")
        if time.time() < self.pause_until:
            return
        try:
            for user_id in await guard.due_users():
                try:
                    await guard.check_user(self.bot, user_id)
                except guard.RetryLater as error:
                    self.pause_until = time.time() + error.seconds
                    break
                await asyncio.sleep(.25)
        except Exception:
            LOG.exception("Verifizierungs-Nachprüfung fehlgeschlagen")

    @check_memberships.before_loop
    async def before_check(self):
        await self.bot.wait_until_ready()

    @commands.Cog.listener()
    async def on_member_join(self, member):
        await guard.on_join(self.bot, member)
        if not member.bot:
            # Rejoining a protected source must not restore a prior blocked
            # verification via cached roles from other automatic modules.
            pending = await guard.pending_roles(member)
            if pending:
                await guard.revoke(self.bot, member.guild.id, member.id, "requires_verify")

    @commands.Cog.listener()
    async def on_member_update(self, before, after):
        if before.roles == after.roles or after.bot:
            return
        pending = await guard.pending_roles(after)
        if pending.intersection(str(role.id) for role in after.roles):
            await guard.revoke(self.bot, after.guild.id, after.id, "requires_verify")
