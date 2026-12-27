# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   website  ──  https://cloudtix.vercel.app                              ║
# ║   github   ──  https://github.com/Fufi1925/Claudtix                    ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

import discord
from utils.emoji import SYSTEM

from discord.ext import commands

class _J2C(commands.Cog):

    def __init__(self, bot):

        self.bot = bot

    """Join To Create"""

    def help_custom(self):

              emoji = SYSTEM

              label = "J2C"

              description = "Show you Commands of J2C"

              return emoji, label, description


    async def __J2C__(self, ctx: commands.Context):

        """`>j2csetup`, `>j2creset`"""