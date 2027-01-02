"""``automod`` in the chat. Everything it changes goes through utils/automod_service.py."""
import asyncio

import discord
from discord.ext import commands

from utils import automod_service as service, automod_store as store
from utils.automod_engine import RESULTS
from utils.protection_commands import ask, button, confirm, refuse, say, select, setup_command, words

ACTIONS = {**RESULTS, "log": ("Nur protokollieren", "Only log"), "delete": ("Löschen", "Delete"), "warn": ("Verwarnen", "Warn"), "kick": ("Kicken", "Kick"), "ban": ("Bannen", "Ban")}


def rule_name(ctx, key: str) -> str:
    return words(ctx, store.RULES[key]["de"], store.RULES[key]["en"])


class Automod(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    async def change(self, ctx, patch) -> bool:
        try:
            await service.update(self.bot, ctx.guild, ctx.author, patch)
            return True
        except store.AutomodError as error:
            await refuse(ctx, error)
            return False

    async def settings(self, ctx) -> dict:
        return await asyncio.to_thread(store.load, ctx.guild.id)

    @commands.hybrid_group(name="automod", invoke_without_command=True, with_app_command=False, help="Shows what AutoMod does")
    @setup_command()
    async def automod(self, ctx):
        await self.show(ctx)

    async def show(self, ctx) -> None:
        settings = await self.settings(ctx)
        lines = [f"**{rule_name(ctx, key)}** · {words(ctx, *ACTIONS[rule['punishment']])}" + (f" ({rule['duration']} min)" if rule["punishment"] == "mute" else "")
                 for key, rule in settings["rules"].items() if rule["enabled"]]
        lines += [f"**{discord.utils.escape_markdown(rule['name'])}** · {words(ctx, *ACTIONS[rule['punishment']])}" for rule in settings["words"] if rule["enabled"]]
        if settings["explicit"]:
            lines.append(words(ctx, "**Anstößige Wörter** · Discord blockiert die Nachricht", "**Explicit words** · Discord blocks the message"))
        text = "\n".join(lines)
        problems = service.issues(self.bot, ctx.guild, settings)
        await say(ctx, "automod", ("AutoMod ist an", "AutoMod is on") if settings["enabled"] else ("AutoMod ist aus", "AutoMod is off"), (text or "Keine Regel ist aktiv.", text or "No rule is active."),
                  [("channel", words(ctx, "Protokoll", "Log"), f"<#{settings['log_channel']}>" if settings["log_channel"] else words(ctx, "Kein Kanal", "No channel")),
                   ("warning", words(ctx, "Hinweis", "Note"), words(ctx, problems[0]["de"], problems[0]["en"]) if problems else "")], page="automod")

    @automod.command(name="config", aliases=["settings", "show", "view"], help="Shows the AutoMod settings")
    @setup_command()
    async def config(self, ctx):
        await self.show(ctx)

    @automod.command(name="enable", help="Turns AutoMod on")
    @setup_command()
    async def enable(self, ctx):
        settings = await self.settings(ctx)
        if settings["enabled"]:
            await say(ctx, "info", ("AutoMod ist schon an", "AutoMod is already on"), page="automod")
            return
        active = {key for key, rule in settings["rules"].items() if rule["enabled"]} or {key for key, spec in store.RULES.items() if spec["recommended"]}
        chosen = await ask(ctx, "automod", ("Was soll AutoMod verhindern?", "What should AutoMod prevent?"), ("Die Empfehlung ist ausgewählt.", "The recommendation is selected."),
                           lambda menu: [select(menu, words(ctx, "Regeln auswählen", "Choose rules"), [discord.SelectOption(label=rule_name(ctx, key), description=words(ctx, spec["de_text"], spec["en_text"])[:100], value=key, default=key in active) for key, spec in store.RULES.items()], most=len(store.RULES)),
                                         [button(menu, words(ctx, "Auswahl übernehmen", "Use the selection"), sorted(active), discord.ButtonStyle.primary), button(menu, words(ctx, "Abbrechen", "Cancel"), False)]])
        if chosen and await self.change(ctx, {"enabled": True, "rules": {key: {"enabled": key in chosen} for key in store.RULES}}):
            await self.show(ctx)

    @automod.command(name="disable", help="Turns AutoMod off and keeps its settings")
    @setup_command()
    async def disable(self, ctx):
        if not (await self.settings(ctx))["enabled"]:
            await say(ctx, "info", ("AutoMod ist schon aus", "AutoMod is already off"), page="automod")
        elif await confirm(ctx, ("AutoMod ausschalten?", "Turn AutoMod off?"), ("Nachrichten werden dann nicht mehr geprüft. Deine Regeln bleiben gespeichert.", "Messages are then no longer checked. Your rules stay saved."), ("Ausschalten", "Turn off")):
            if await self.change(ctx, {"enabled": False}):
                await say(ctx, "done", ("AutoMod ist aus", "AutoMod is off"), ("Deine Regeln bleiben gespeichert.", "Your rules stay saved."), page="automod")

    @automod.command(name="punishment", aliases=["punish"], help="Chooses what happens when a rule is broken")
    @setup_command()
    async def punishment(self, ctx):
        rules = await ask(ctx, "automod", ("Welche Regeln?", "Which rules?"), ("Danach wählst du die Maßnahme.", "You choose the action next."),
                          lambda menu: [select(menu, words(ctx, "Regeln auswählen", "Choose rules"), [discord.SelectOption(label=rule_name(ctx, key), value=key) for key in store.RULES], most=len(store.RULES))])
        if not rules:
            return
        action = await ask(ctx, "sword", ("Was soll passieren?", "What should happen?"), (", ".join(rule_name(ctx, key) for key in rules),) * 2,
                           lambda menu: [select(menu, words(ctx, "Maßnahme auswählen", "Choose an action"), [discord.SelectOption(label=words(ctx, *ACTIONS[key]), value=key) for key in store.ACTIONS])])
        if action and await self.change(ctx, {"rules": {key: {"punishment": action[0]} for key in rules}}):
            await self.show(ctx)

    @automod.command(name="logging", help="Chooses the channel for AutoMod reports")
    @setup_command()
    async def logging(self, ctx, channel: discord.TextChannel):
        if await self.change(ctx, {"log_channel": str(channel.id)}):
            await say(ctx, "done", ("Protokollkanal gespeichert", "Log channel saved"), (channel.mention, channel.mention), page="automod")

    async def _exception(self, ctx, kind: str, item, add: bool) -> None:
        known = (await self.settings(ctx))[kind]
        if (item.id in known) == add:
            await say(ctx, "info", ("Schon ausgenommen", "Already exempt") if add else ("Nicht ausgenommen", "Not exempt"), (item.mention, item.mention))
        elif await self.change(ctx, {kind: [str(entry) for entry in ([*known, item.id] if add else [entry for entry in known if entry != item.id])]}):
            await say(ctx, "done", ("Ausnahme gespeichert", "Exception saved") if add else ("Ausnahme entfernt", "Exception removed"), (item.mention, item.mention), page="automod")

    @automod.group(name="ignore", aliases=["exempt", "whitelist", "wl"], invoke_without_command=True, help="Shows roles and channels AutoMod ignores")
    @setup_command()
    async def ignore(self, ctx):
        await self.show_ignored(ctx)

    async def show_ignored(self, ctx) -> None:
        settings = await self.settings(ctx)
        lines = [f"<@&{item}>" for item in settings["ignored_roles"]] + [f"<#{item}>" for item in settings["ignored_channels"]]
        await say(ctx, "filter", ("Ausnahmen von AutoMod", "AutoMod exceptions"), ("\n".join(lines) or "Es gibt keine Ausnahmen.", "\n".join(lines) or "There are no exceptions."), page="automod")

    @ignore.command(name="show", aliases=["view", "list", "config"], help="Shows roles and channels AutoMod ignores")
    @setup_command()
    async def ignore_show(self, ctx):
        await self.show_ignored(ctx)

    @ignore.command(name="channel", help="Lets AutoMod ignore a channel")
    @setup_command()
    async def ignore_channel(self, ctx, channel: discord.abc.GuildChannel):
        await self._exception(ctx, "ignored_channels", channel, True)

    @ignore.command(name="role", help="Lets AutoMod ignore a role")
    @setup_command()
    async def ignore_role(self, ctx, role: discord.Role):
        await self._exception(ctx, "ignored_roles", role, True)

    @ignore.command(name="reset", help="Removes all AutoMod exceptions")
    @setup_command()
    async def ignore_reset(self, ctx):
        if await confirm(ctx, ("Alle Ausnahmen entfernen?", "Remove all exceptions?"), ("AutoMod gilt danach in allen Kanälen und für alle Rollen ohne Teamrechte.", "AutoMod then applies in all channels and to all roles without team permissions."), ("Entfernen", "Remove")):
            if await self.change(ctx, {"ignored_roles": [], "ignored_channels": []}):
                await say(ctx, "done", ("Ausnahmen entfernt", "Exceptions removed"), page="automod")

    @automod.group(name="unignore", aliases=["unwhitelist", "unwl"], invoke_without_command=True, help="Ends an AutoMod exception")
    @setup_command()
    async def unignore(self, ctx):
        await self.show_ignored(ctx)

    @unignore.command(name="channel", help="Lets AutoMod check a channel again")
    @setup_command()
    async def unignore_channel(self, ctx, channel: discord.abc.GuildChannel):
        await self._exception(ctx, "ignored_channels", channel, False)

    @unignore.command(name="role", help="Lets AutoMod check a role again")
    @setup_command()
    async def unignore_role(self, ctx, role: discord.Role):
        await self._exception(ctx, "ignored_roles", role, False)

    @commands.Cog.listener()
    async def on_guild_remove(self, guild):
        await asyncio.to_thread(store.remove_guild, guild.id)
