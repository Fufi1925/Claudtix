"""Trusted people: they may change Anti-Nuke and are never stopped by it."""
import asyncio

import discord
from discord.ext import commands

from cogs.commands.anti_wl import change
from utils import antinuke_service as service, antinuke_store as store
from utils.protection_commands import confirm, refuse, say, setup_command


class Extraowner(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.hybrid_command(name="extraowner", aliases=["owner"], help="Manages the trusted people of Anti-Nuke", with_app_command=False)
    @setup_command(administrator=False)
    async def extraowner(self, ctx, option: str = None, user: discord.Member = None):
        if not service.is_owner(ctx.guild, ctx.author):
            await refuse(ctx, store.AntinukeError(*service.OWNER_ONLY))
            return
        trusted, wanted = (await asyncio.to_thread(store.load, ctx.guild.id))["trusted"], str(option or "view").lower()
        if wanted in ("set", "add") and user is not None and not user.bot:
            if user.id in trusted:
                await say(ctx, "info", ("Schon eingetragen", "Already added"), (f"{user.mention} ist bereits Vertrauensperson.", f"{user.mention} is already a trusted person."))
            elif await confirm(ctx, ("Vertrauensperson festlegen?", "Add a trusted person?"),
                               (f"{user.mention} darf Anti-Nuke ändern oder ausschalten und wird nie gestoppt. Wird das Konto gehackt, hält nichts es auf.", f"{user.mention} may change or turn off Anti-Nuke and is never stopped. If the account is hijacked, nothing stops it."), ("Festlegen", "Add")):
                if await change(self, ctx, {"trusted": [*trusted, user.id]}):
                    await say(ctx, "done", ("Vertrauensperson gespeichert", "Trusted person saved"), (user.mention, user.mention), page="antinuke")
        elif wanted in ("reset", "remove"):
            left = [item for item in trusted if user is not None and item != user.id]
            if left == trusted or not trusted:
                await say(ctx, "info", ("Keine Vertrauensperson gefunden", "No trusted person found"))
            elif await change(self, ctx, {"trusted": left}):
                await say(ctx, "done", ("Vertrauenspersonen aktualisiert", "Trusted people updated"), page="antinuke")
        elif wanted in ("view", "list"):
            people = "\n".join(f"<@{item}>" for item in trusted)
            usage = (f"Hinzufügen: `{ctx.prefix}extraowner set @Person`\nEntfernen: `{ctx.prefix}extraowner reset @Person`", f"Add: `{ctx.prefix}extraowner set @person`\nRemove: `{ctx.prefix}extraowner reset @person`")
            await say(ctx, "member_verified", ("Vertrauenspersonen", "Trusted people"), ((people or "Noch niemand.") + "\n\n" + usage[0], (people or "Nobody yet.") + "\n\n" + usage[1]), page="antinuke")
        else:
            await say(ctx, "info", ("Person fehlt", "Person missing"), (f"Nenne ein Mitglied: `{ctx.prefix}extraowner set @Person`. Bots sind nicht möglich.", f"Name a member: `{ctx.prefix}extraowner set @person`. Bots are not possible."))
