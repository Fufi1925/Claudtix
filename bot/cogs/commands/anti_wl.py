"""Exceptions from Anti-Nuke in the chat."""
import asyncio

import discord
from discord.ext import commands

from utils import antinuke_service as service, antinuke_store as store
from utils.protection_commands import ask, button, confirm, refuse, say, select, setup_command, words


def area_names(ctx, keys) -> str:
    keys = set(keys)
    if len(keys) == len(store.AREAS):
        return words(ctx, "Alles", "Everything")
    return ", ".join(words(ctx, *store.AREAS[key][:2]) for key in store.AREAS if key in keys)


async def change(cog, ctx, patch) -> bool:
    try:
        await service.update(cog.bot, ctx.guild, ctx.author, patch)
        return True
    except store.AntinukeError as error:
        await refuse(ctx, error)
        return False


class Whitelist(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.hybrid_command(name="whitelist", aliases=["wl"], help="Lets a member do certain things without Anti-Nuke stepping in", with_app_command=False)
    @setup_command()
    async def whitelist(self, ctx, member: discord.Member = None):
        if member is None:
            await say(ctx, "info", ("Ausnahme hinzufügen", "Add an exception"), (f"Nenne die Person: `{ctx.prefix}whitelist @Person`", f"Name the person: `{ctx.prefix}whitelist @person`"), page="antinuke")
            return
        settings = await asyncio.to_thread(store.load, ctx.guild.id)
        if not service.may_weaken(ctx.guild, ctx.author, settings):
            await refuse(ctx, store.AntinukeError(*service.NOT_ALLOWED))
            return
        held = settings["exceptions"].get(member.id, set())
        chosen = await ask(ctx, "anti_nuke", ("Was darf diese Person?", "What may this person do?"),
                           (f"{member.mention} wird bei diesen Aktionen nicht gestoppt. Gib nur frei, was wirklich gebraucht wird.", f"{member.mention} is not stopped for these actions. Only allow what is really needed."),
                           lambda menu: [select(menu, words(ctx, "Aktionen auswählen", "Choose actions"), [discord.SelectOption(label=words(ctx, *area[:2]), value=key, default=key in held) for key, area in store.AREAS.items()], most=len(store.AREAS)),
                                         [button(menu, words(ctx, "Abbrechen", "Cancel"), False)]])
        if chosen and await change(self, ctx, {"exceptions": {str(member.id): chosen}}):
            await say(ctx, "done", ("Ausnahme gespeichert", "Exception saved"), (f"{member.mention} darf: {area_names(ctx, chosen)}", f"{member.mention} may: {area_names(ctx, chosen)}"), page="antinuke")

    @commands.hybrid_command(name="whitelisted", aliases=["wlist"], help="Shows everybody Anti-Nuke makes an exception for", with_app_command=False)
    @setup_command()
    async def whitelisted(self, ctx):
        settings = await asyncio.to_thread(store.load, ctx.guild.id)
        lines = [f"<@{user_id}> · {words(ctx, 'Vertrauensperson', 'Trusted person')}" for user_id in settings["trusted"]]
        lines += [f"<@{user_id}> · {area_names(ctx, allowed) or words(ctx, 'Nichts', 'Nothing')}" for user_id, allowed in settings["exceptions"].items()]
        text = "\n".join(lines[:25]) + (words(ctx, f"\nund {len(lines) - 25} weitere", f"\nand {len(lines) - 25} more") if len(lines) > 25 else "")
        await say(ctx, "member_list", ("Ausnahmen von Anti-Nuke", "Anti-Nuke exceptions"), (text or "Es gibt keine Ausnahmen.", text or "There are no exceptions."), page="antinuke")

    @commands.hybrid_command(name="whitelistreset", aliases=["wlreset"], help="Removes every exception from Anti-Nuke", with_app_command=False)
    @setup_command(seconds=10)
    async def whitelistreset(self, ctx):
        settings = await asyncio.to_thread(store.load, ctx.guild.id)
        count = len(settings["exceptions"])
        if not count:
            await say(ctx, "info", ("Es gibt keine Ausnahmen", "There are no exceptions"))
            return
        if await confirm(ctx, ("Alle Ausnahmen entfernen?", "Remove all exceptions?"), (f"{count} Einträge werden gelöscht. Anti-Nuke gilt danach auch für diese Personen und Bots.", f"{count} entries are deleted. Anti-Nuke then also applies to these people and bots."), ("Entfernen", "Remove")):
            if await change(self, ctx, {"exceptions": {str(user_id): None for user_id in settings["exceptions"]}}):
                await say(ctx, "done", ("Ausnahmen entfernt", "Exceptions removed"), page="antinuke")
