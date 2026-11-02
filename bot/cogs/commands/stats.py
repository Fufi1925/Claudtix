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

import asyncio
import discord
from utils.emoji import CODEBASE, LOADING, SYSTEM, THUNDER, universitybot_CODE, universitybot_COMMAND, universitybot_GLOBAL, universitybot_OWNER, universitybot_SEARCH
import psutil
import sys
import os
import time
import datetime
from discord.ui import LayoutView, TextDisplay, Separator, Container, ActionRow, Select
from discord.ext import commands
from utils.Tools import *
from utils.config import *


def create_stats_content(stats_data, selected):
    content_map = {
        "Quick Overview": (
            f"**{THUNDER} Quick Overview**\n\n"
            f"**Servers**: {stats_data['guilds']}\n"
            f"**Users**: {stats_data['users']}\n"
            f"**Uptime**: {stats_data['uptime']}\n\n"
            f"_Use the dropdown to view more stats._"
        ),
        "System Info": (
            f"**{SYSTEM} Hardware**\n"
            f"Cpu Usage: **{stats_data['cpu']}%**\n"
            f"Bot RAM: **{stats_data['ram_mib']:.1f} MiB**\n"
            f"CPU threads available: **{stats_data['cpu_threads']}**\n\n"
            f"**{universitybot_CODE} Software**\n"
            f"Python: **{sys.version_info.major}.{sys.version_info.minor}**\n"
            f"Discord.py: **{discord.__version__}**"
        ),
        "General Info": (
            f"**Uptime**: `{stats_data['uptime']}`\n\n"
            f"**{universitybot_GLOBAL} Server Stats**\n"
            f"Guilds: **{stats_data['guilds']}**\n"
            f"Users: **{stats_data['users']}**\n\n"
            f"**{universitybot_COMMAND} Commands Stats**\n"
            f"Public prefix commands (including subcommands): **{stats_data['all_cmds']}**\n"
            f"Callable slash commands: **{stats_data['slash_cmds']}**"
        ),
        "Team Info": (
            f"**{BRAND_NAME} Team**\n"
            f"[Meet the team]({stats_data['website']}/team)\n"
            f"[Documentation]({stats_data['website']}/docs)\n"
            f"[System status]({stats_data['website']}/status)"
        ),
    }
    return content_map.get(selected, "")


class StatsView(LayoutView):
    def __init__(self, ctx, stats_data):
        super().__init__(timeout=300)
        self.ctx = ctx
        self.stats_data = stats_data

        self.select = Select(
            placeholder=f"{BRAND_NAME} Statistics",
            options=[
                discord.SelectOption(
                    label="Quick Overview",
                    emoji=THUNDER,
                    description="Quick stats overview",
                ),
                discord.SelectOption(
                    label="System Info",
                    emoji=SYSTEM,
                    description="System usage",
                ),
                discord.SelectOption(
                    label="General Info",
                    emoji=universitybot_GLOBAL,
                    description="General info",
                ),
                discord.SelectOption(
                    label="Team Info",
                    emoji=CODEBASE,
                    description="Bot team",
                ),
            ],
        )
        self.select.callback = self.on_select

        self.add_item(
            Container(
                TextDisplay(f"**{BRAND_NAME} Stats Panel**"),
                Separator(visible=True),
                TextDisplay(create_stats_content(stats_data, "Quick Overview")),
                ActionRow(self.select),
            )
        )

    async def on_select(self, interaction: discord.Interaction):
        if interaction.user.id != self.ctx.author.id:
            await interaction.response.send_message(
                "Only the command invoker can use this menu.", ephemeral=True
            )
            return

        selected_value = interaction.data.get("values", ["Quick Overview"])[0]

        new_container = Container(
            TextDisplay(f"**{BRAND_NAME} Stats Panel**"),
            Separator(visible=True),
            TextDisplay(create_stats_content(self.stats_data, selected_value)),
            ActionRow(self.select),
        )

        self.clear_items()
        self.add_item(new_container)

        await interaction.response.edit_message(view=self)


class StatsLoadingView(LayoutView):
    def __init__(self):
        super().__init__(timeout=None)
        self.add_item(
            Container(
                TextDisplay(
                    f"{LOADING} **Generating {BRAND_NAME} Statistics...**"
                )
            )
        )


class Stats(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self._process = psutil.Process()
        self._process.cpu_percent(interval=None)
    @commands.hybrid_command(
        name="stats",
        aliases=["botstats", "statistics", "botinfo"],
        help="Shows the bot's information.",
    )
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 7, commands.BucketType.user)
    async def stats(self, ctx):
        loading_view = StatsLoadingView()
        loading_msg = await ctx.reply(view=loading_view)

        from utils.command_catalog import command_counts
        from utils.links import dashboard_url
        counts = command_counts(self.bot)
        process = self._process
        stats_data = {
            "guilds": len(self.bot.guilds),
            "users": sum(g.member_count or 0 for g in self.bot.guilds),
            "uptime": str(datetime.timedelta(seconds=max(0, int(time.time() - process.create_time())))),
            "cpu": process.cpu_percent(interval=None),
            "ram_mib": process.memory_info().rss / (1024 * 1024),
            "cpu_threads": len(process.cpu_affinity()) if hasattr(process, "cpu_affinity") else (os.cpu_count() or 1),
            "all_cmds": counts["prefix"], "slash_cmds": counts["slash"],
            "website": dashboard_url(),
        }

        main_view = StatsView(ctx, stats_data)
        await loading_msg.edit(view=main_view)


async def setup(bot):
    await bot.add_cog(Stats(bot))
