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
import os
from core import Cog, universitybot, Context
import games as games
from utils.Tools import *
from utils.cv2 import CV2
from games import button_games as btn
import random
import asyncio
import logging



class Games(Cog):
    """CloudTIX Bot Games"""

    def __init__(self, client: universitybot):
        self.client = client

    async def cog_before_invoke(self,ctx):
        # Acknowledge slash commands before loading fonts, rendering images,
        # opening DMs, or waiting for any player input.
        if ctx.interaction and not ctx.interaction.response.is_done():await ctx.defer()

    async def cog_check(self,ctx):
        permissions=ctx.channel.permissions_for(ctx.me)
        required=['view_channel','send_messages']
        if getattr(ctx.command,'name','') in {'wordle','battleship'}:required.append('attach_files')
        missing=[name for name in required if not getattr(permissions,name,False)]
        if missing:raise commands.BotMissingPermissions(missing)
        await self.cog_before_invoke(ctx)
        return True

    async def cog_command_error(self,ctx,error):
        from utils import guild_locale
        de=guild_locale.language(getattr(getattr(ctx,'guild',None),'id',None))=='de'
        if isinstance(error,commands.CommandOnCooldown):
            text=f"Bitte warte {error.retry_after:.1f} Sekunden." if de else f"Please wait {error.retry_after:.1f} seconds."
        elif isinstance(error,commands.MaxConcurrencyReached):
            text='Es laufen bereits Spiele. Bitte beende ein Spiel oder versuche es gleich erneut.' if de else 'There are already games running. Finish a game or try again shortly.'
        elif isinstance(error,commands.BotMissingPermissions):
            text='Dem Bot fehlen Kanalrechte für dieses Spiel. Bitte Kanal sehen, Nachrichten senden und bei Bildspielen Dateien anhängen erlauben.' if de else 'The bot lacks channel permissions. Allow View Channel, Send Messages and Attach Files for image games.'
        elif isinstance(error,(commands.BadArgument,commands.MissingRequiredArgument)):
            text='Bitte wähle einen gültigen Mitspieler dieses Servers.' if de else 'Choose a valid opponent from this server.'
        elif isinstance(error,commands.CheckFailure):
            if not ctx.interaction:return
            text='Dieses Spiel ist hier für dich nicht verfügbar.' if de else 'This game is not available to you here.'
        else:
            original=getattr(error,'original',error)
            logging.getLogger(__name__).warning('Minigame %s failed: %s',getattr(ctx.command,'name','unknown'),type(original).__name__)
            text='Das Spiel konnte nicht gestartet werden. Prüfe die Kanalrechte und bei Schiffe versenken die geöffneten DMs beider Spieler.' if de else 'Could not start the game. Check channel permissions and, for battleship, that both players allow DMs.'
        try:
            if ctx.interaction:
                if ctx.interaction.response.is_done():await ctx.interaction.followup.send(text,ephemeral=True)
                else:await ctx.interaction.response.send_message(text,ephemeral=True)
            else:await ctx.send(text)
        except discord.HTTPException:pass


    @commands.hybrid_command(name="chess",
                             help="Play Chess with a user.",
                             usage="Chess <user>")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(5, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _chess(self, ctx: Context, player: discord.Member):
        if player == ctx.author:
            await ctx.send(view=CV2("❌ Error", "You Cannot play game with yourself!"))
        elif player.bot:
            await ctx.send(view=CV2("❌ Error", "You cannot play with bots!"))
        else:
            game = btn.BetaChess(white=ctx.author, black=player)
            await game.start(ctx)


    @commands.hybrid_command(name="rps",
                             help="Play Rock Paper Scissor with bot/user.",
                             aliases=["rockpaperscissors"],
                             usage="Rockpaperscissors")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(5, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _rps(self, ctx: Context, player: discord.Member = None):
        if player is not None and player.bot:player=None
        game = btn.BetaRockPaperScissors(player)
        await game.start(ctx, timeout=120)

    @commands.hybrid_command(name="tic-tac-toe",
                             help="play tic-tac-toe game with a user.",
                             aliases=["ttt", "tictactoe"],
                             usage="Ticktactoe <member>")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(5, per=commands.BucketType.user, wait=False)
    @commands.guild_only()
    async def _ttt(self, ctx: Context, player: discord.Member):
        if player == ctx.author:
            await ctx.send(view=CV2("❌ Error", "You cannot play game with yourself!"))
        elif player.bot:
            await ctx.send(view=CV2("❌ Error", "You cannot play with bots!"))
        else:
            game = btn.BetaTictactoe(cross=ctx.author, circle=player)
            await game.start(ctx, timeout=30)

    @commands.hybrid_command(name="wordle",
                             help="Wordle Game | Play with bot.",
                             usage="Wordle")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(3, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _wordle(self, ctx: Context):
        game = btn.BetaWordle()
        await game.start(ctx, timeout=120)

    # Solo games are prefix-only: they crowd the slash menu without
    # being reachable any faster there. !2048 still works.
    @commands.command(name="2048",
                      help="Play 2048 game with bot.",
                      aliases=["twenty48"],
                      usage="2048")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(3, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _2048(self, ctx: Context):
        game = btn.BetaTwenty48()
        await game.start(ctx, win_at=2048)

    @commands.hybrid_command(name="memory-game",
                             help="How strong is your memory?",
                             aliases=["memory"],
                             usage="memory-game")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(3, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _memory(self, ctx: Context):
        game = btn.MemoryGame()
        await game.start(ctx)

    # Prefix-only, see the note on 2048.
    @commands.command(name="number-slider",
                      help="slide numbers with bot",
                      aliases=["slider"],
                      usage="slider")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(3, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _number_slider(self, ctx: Context):
        game = btn.NumberSlider()
        await game.start(ctx)

    @commands.hybrid_command(name="battleship",
                             help="Play battleship game with your friend.",
                             aliases=["battle-ship"],
                             usage="battleship <user>")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(3, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _battle(self, ctx: Context, player: discord.Member):
        if player==ctx.author or player.bot:
            await ctx.send(view=CV2("❌ Error","Choose another human player."))
            return
        game = btn.BetaBattleShip(player1=ctx.author, player2=player)
        await game.start(ctx,timeout=180)

    @commands.group(name="country-guesser",
                    help="Guess name of the country by flag.",
                    aliases=["guess", "guesser", "countryguesser"],
                    usage="country-guesser")
    @commands.guild_only()
    async def _country_guesser(self, ctx: Context):
        if ctx.invoked_subcommand is None:
            await ctx.send_help("country-guesser")

    @_country_guesser.command(name="start",
                              help="Starts the country guesser game. It's a 100 Seconds Game so suggested to play in a SPECIFIC CHANNEL.")
    async def _start_country_guesser(self, ctx: Context):
        game = games.CountryGuesser(is_flags=True, hints=2)
        await game.start(ctx)

    """@_country_guesser.command(name="end",
                              help="Ends the country guesser game.")
    async def _end_country_guesser(self, ctx: Context):
        await self.country_guesser_game.end_game_manually(ctx)"""

    @commands.hybrid_command(name="connectfour",
                             help="Play Connect Four game with user.",
                             aliases=["c4", "connect-four", "connect4"],
                             usage="connectfour <user>")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(1, per=commands.BucketType.user, wait=False)
    @commands.guild_only()
    async def _connectfour(self, ctx: Context, player: discord.Member):
        if player == ctx.author:
            await ctx.send(view=CV2("❌ Error", "You cannot play against yourself!"))
        elif player.bot:
            await ctx.send(view=CV2("❌ Error", "You cannot play with bots!"))
        else:
            game = btn.BetaConnectFour(red=ctx.author, blue=player)
            await game.start(ctx, timeout=300)



    # Prefix-only, see the note on 2048.
    @commands.command(name="lights-out",
                      help="Play Lights Show game with bot.",
                      aliases=["lightsout"],
                      usage="Lights-out")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    @commands.max_concurrency(3, per=commands.BucketType.default, wait=False)
    @commands.guild_only()
    async def _lights_show(self, ctx: Context):
        game = btn.LightsOut()
        await game.start(ctx)
