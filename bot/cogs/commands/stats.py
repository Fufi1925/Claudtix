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

import os
import sys
import time
import psutil
import discord
from discord.ext import commands
from discord.ui import LayoutView, TextDisplay, Separator, Container, ActionRow, Select
from utils.Tools import blacklist_check, ignore_check
from utils.config import BRAND_NAME
from utils import emoji, guild_locale, links
from utils.command_catalog import command_counts
from api.metrics import latency_milliseconds

PAGES = {
    "Quick Overview": ("Overview", "Übersicht", "statistics"),
    "System Info": ("System", "System", "developer"),
    "General Info": ("Commands", "Befehle", "book"),
    "Team Info": ("Team & support", "Team & Hilfe", "staff"),
}


def create_stats_content(d, selected):
    de = d["de"]
    def line(en, german, value):
        return f"**{german if de else en}**  `{value}`"
    def count(value):
        return f"{value:,}".replace(",", "." if de else ",")
    uptime = ("Gestartet" if de else "Started") + f" <t:{d['started']}:R>"
    if selected == "Quick Overview":
        return "\n".join((
            line("Servers", "Server", count(d["guilds"])),
            line("Memberships", "Mitgliedschaften", count(d["users"])),
            line("Discord Gateway", "Discord Gateway", d["gateway"]),
            "", uptime))
    if selected == "System Info":
        return "\n".join((
            line("Bot CPU", "Bot-CPU", f"{d['cpu']:.1f} %"),
            line("Memory", "Arbeitsspeicher", f"{d['ram_mib']:.1f} MiB"),
            line("CPU threads", "CPU-Threads", d["cpu_threads"]),
            "", f"Python {sys.version.split()[0]} · discord.py {discord.__version__}", uptime))
    if selected == "General Info":
        return "\n".join((
            line("Prefix", "Präfix", d["all_cmds"]),
            line("Slash", "Slash", d["slash_cmds"]), "",
            "Öffentliche Befehle inklusive Unterbefehlen." if de else "Public commands including subcommands.",
            f"[{'Alle Befehle' if de else 'All commands'}]({d['website']}/commands)"))
    docs = "Dokumentation" if de else "Documentation"
    return (f"[Team]({d['website']}/team)  ·  [{docs}]({d['website']}/docs)\n"
            f"[Status]({d['website']}/status)  ·  [Support]({links.support_url() or 'https://discord.gg/F3TedBAVZT'})")


class StatsView(LayoutView):
    def __init__(self, ctx, snapshot, page="Quick Overview"):
        super().__init__(timeout=300)
        self.ctx = ctx
        self.snapshot = snapshot
        self.stats_data = snapshot()
        self.de = self.stats_data["de"]
        self.select = Select(
            placeholder="Ansicht wählen" if self.de else "Choose a view",
            options=[discord.SelectOption(label=labels[int(self.de)], value=key,
                     emoji=emoji.EMOJIS.get("help_" + labels[2]) or None, default=page == key)
                     for key, labels in PAGES.items()])
        self.select.callback = self.on_select
        name = PAGES[page][int(self.de)]
        icon = emoji.EMOJIS.get("help_" + PAGES[page][2], "")
        refresh = discord.ui.Button(label="Aktualisieren" if self.de else "Refresh",
                                    emoji=emoji.EMOJIS.get("help_repeat") or None)
        refresh.callback = self.refresh_page
        self.page = page
        self.add_item(Container(
            TextDisplay(f"## {icon} {BRAND_NAME} · {name}"),
            Separator(), TextDisplay(create_stats_content(self.stats_data, page)),
            TextDisplay(f"-# {'Stand' if self.de else 'Updated'} <t:{int(time.time())}:R>"),
            ActionRow(self.select), ActionRow(refresh)))

    async def show(self, interaction, page):
        if interaction.user.id != self.ctx.author.id:
            return await interaction.response.send_message(
                "Öffne dein eigenes Menü mit `/stats`." if self.de else "Open your own menu with `/stats`.",
                ephemeral=True)
        await interaction.response.edit_message(view=StatsView(self.ctx, self.snapshot, page))

    async def on_select(self, interaction):
        await self.show(interaction, interaction.data["values"][0])

    async def refresh_page(self, interaction):
        await self.show(interaction, self.page)


class Stats(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self._process = psutil.Process()
        self._process.cpu_percent(interval=None)

    def snapshot(self, de):
        process = self._process
        counts = command_counts(self.bot)
        latency = latency_milliseconds(self.bot.latency, precision=0)
        try:
            threads = len(process.cpu_affinity())
        except (AttributeError, NotImplementedError, psutil.Error, OSError):
            threads = os.cpu_count() or 1
        return {
            "de": de, "started": int(process.create_time()),
            "gateway": f"{int(latency)} ms" if latency is not None else "—",
            "guilds": len(self.bot.guilds),
            "users": sum(g.member_count or 0 for g in self.bot.guilds),
            "cpu": process.cpu_percent(interval=None),
            "ram_mib": process.memory_info().rss / (1024 * 1024),
            "cpu_threads": threads,
            "all_cmds": counts["prefix"], "slash_cmds": counts["slash"],
            "website": links.dashboard_url(),
        }

    @commands.hybrid_command(name="stats", aliases=["botstats", "statistics", "botinfo"],
                             help="Explore bot usage, uptime, system resources and commands.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 7, commands.BucketType.user)
    async def stats(self, ctx):
        de = guild_locale.language(getattr(ctx.guild, "id", None)) == "de"
        await ctx.reply(view=StatsView(ctx, lambda: self.snapshot(de)), mention_author=False)


async def setup(bot):
    await bot.add_cog(Stats(bot))
