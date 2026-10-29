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

import discord
from utils.emoji import ARROWRED
from discord.ui import LayoutView, TextDisplay, Separator, Container
from discord.ext import commands
from utils import message_counts
from utils.config import *


class MessagesView(LayoutView):
    def __init__(self, member, total, today_count, daily_average, author):
        super().__init__(timeout=None)

        self.add_item(
            Container(
                TextDisplay(f"**Messages Stats for {member.display_name}**"),
                Separator(visible=True),
                TextDisplay(
                    f"**User**: {member.mention}\n\n"
                    f"**Daily Messages**: {daily_average}\n"
                    f"**Today Messages**: {today_count}\n"
                    f"**Total Messages**: {total}\n\n"
                    f"**{ARROWRED}Upgrade Your Experience With [{BRAND_NAME} Noprefix](https://discord.gg/F3TedBAVZT)**"
                ),
            )
        )


class Messages(commands.Cog):
    def __init__(self, client):
        self.client = client

    @commands.Cog.listener()
    async def on_message(self, message):
        if message.author.bot or not message.guild:
            return

        try:
            await message_counts.increment(message.guild.id, message.author.id)
        except Exception as error:
            from database.resilience import unavailable, report_unavailable
            if unavailable(error):
                # Never retry an ambiguous commit: it could double the count.
                report_unavailable()
                return
            raise

    @commands.command(name="messages", aliases=["msg"])
    async def messages(self, ctx, member: discord.Member = None):
        member = member or ctx.author
        total, today_count, daily_average = await message_counts.summary(ctx.guild.id, member.id)

        view = MessagesView(member, total, today_count, daily_average, ctx.author)
        await ctx.send(view=view)


async def setup(client):
    await client.add_cog(Messages(client))
