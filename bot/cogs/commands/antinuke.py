"""``antinuke`` in the chat. Everything it changes goes through utils/antinuke_service.py."""
import asyncio

from discord.ext import commands

from utils import antinuke_service as service, antinuke_store as store
from utils.protection_commands import confirm, refuse, say, setup_command, words

RESPONSES = {"ban": ("Bannen", "Ban"), "kick": ("Kicken", "Kick"), "strip": ("Teamrollen entziehen", "Remove team roles"), "observe": ("Nur melden", "Only report")}


class Antinuke(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.hybrid_command(name="antinuke", aliases=["antiwizz", "anti"], help="Turns Anti-Nuke on or off and shows its state")
    @setup_command(seconds=4)
    async def antinuke(self, ctx, option: str = None):
        guild, wanted = ctx.guild, str(option or "").lower()
        settings = await asyncio.to_thread(store.load, guild.id)
        if wanted in ("", "status"):
            areas = sum(area["enabled"] for area in settings["areas"].values())
            problems = [item for item in service.issues(self.bot, guild, settings) if item["level"] != "info"]
            await say(ctx, "anti_nuke", ("Anti-Nuke ist an", "Anti-Nuke is on") if settings["enabled"] else ("Anti-Nuke ist aus", "Anti-Nuke is off"),
                      ("Stoppt Personen und Bots, die den Server zerstören, und stellt Kanäle und Rollen wieder her.", "Stops people and bots that destroy the server, and restores channels and roles."),
                      [("shield", words(ctx, "Schutzbereiche", "Protected areas"), f"{areas} / {len(store.AREAS)}"), ("sword", words(ctx, "Maßnahme", "Action"), words(ctx, *RESPONSES[settings["response"]])),
                       ("member", words(ctx, "Ausnahmen", "Exceptions"), str(len(settings["exceptions"]) + len(settings["trusted"]))),
                       ("warning", words(ctx, "Hinweis", "Note"), words(ctx, problems[0]["de"], problems[0]["en"]) if problems else "")], page="antinuke")
            return
        if wanted not in ("enable", "on", "an", "disable", "off", "aus"):
            await say(ctx, "info", ("Unbekannte Auswahl", "Unknown option"), (f"Verwende `{ctx.prefix}antinuke enable` oder `{ctx.prefix}antinuke disable`.", f"Use `{ctx.prefix}antinuke enable` or `{ctx.prefix}antinuke disable`."))
            return
        on = wanted in ("enable", "on", "an")
        if settings["enabled"] == on:
            await say(ctx, "info", ("Anti-Nuke ist schon an", "Anti-Nuke is already on") if on else ("Anti-Nuke ist schon aus", "Anti-Nuke is already off"), page="antinuke")
            return
        if not on and not await confirm(ctx, ("Anti-Nuke ausschalten?", "Turn Anti-Nuke off?"), ("Ein gehacktes Teamkonto könnte den Server dann ungehindert zerstören. Deine Einstellungen bleiben gespeichert.", "A hijacked team account could then destroy the server unhindered. Your settings stay saved."), ("Ausschalten", "Turn off")):
            return
        try:
            await service.update(self.bot, guild, ctx.author, {"enabled": on})
        except store.AntinukeError as error:
            await refuse(ctx, error)
            return
        if on:
            problems = [words(ctx, item["de"], item["en"]) for item in service.issues(self.bot, guild, await asyncio.to_thread(store.load, guild.id)) if item["level"] == "error"]
            await say(ctx, "warning" if problems else "shield_check", ("Anti-Nuke ist an", "Anti-Nuke is on"),
                      ("\n".join(problems), "\n".join(problems)) if problems else ("Ab jetzt wird gestoppt, wer den Server zerstören will.", "From now on, whoever tries to destroy the server is stopped."), page="antinuke")
        else:
            await say(ctx, "unprotected", ("Anti-Nuke ist aus", "Anti-Nuke is off"), ("Deine Einstellungen bleiben gespeichert.", "Your settings stay saved."), page="antinuke")
