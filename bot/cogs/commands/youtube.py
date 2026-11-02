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
from discord.ext import commands
import urllib.parse
import urllib.request
import re

class Youtube(commands.Cog):
    def __init__(self, bot):
        self.bot = bot


    @commands.command(name="yt", aliases=["youtube"], help="Open YouTube search for a title or artist: yt <query>.")
    async def search_youtube(self, ctx, *, search_query):
        # The official search page remains useful even when scraping or music
        # playback is blocked by YouTube on the hosting server.
        url = "https://www.youtube.com/results?" + urllib.parse.urlencode({"search_query": search_query})
        from utils.panels import Panel
        await ctx.send(view=Panel("YouTube search", "Open the search results on YouTube.",
            buttons=[discord.ui.Button(label="Search on YouTube", url=url)]))
