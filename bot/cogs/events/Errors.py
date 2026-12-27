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
import traceback
from discord.ext import commands
from core import universitybot, Cog, Context
from utils.Tools import get_ignore_data
from utils import command_errors
from utils import support_operations

class Errors(Cog):
  def __init__(self, client: universitybot):
    self.client = client

  @commands.Cog.listener()
  async def on_command_error(self, ctx: Context, error):
    if ctx.command is None:
      return
    

    if isinstance(error, commands.CommandNotFound):
      return

    if isinstance(error, commands.MissingRequiredArgument):
      await ctx.send_help(ctx.command)
      ctx.command.reset_cooldown(ctx)
      return

    # NoPrivateMessage, MissingPermissions, BotMissingPermissions, NotOwner and
    # MissingRole are all subclasses of CheckFailure. They have their own
    # branches further down, so they must not be captured here. The ignore list
    # is also per guild: in a DM ctx.guild is None and reading ctx.guild.id
    # raised AttributeError inside the error handler itself.
    if (
      isinstance(error, commands.CheckFailure)
      and not isinstance(error, (
        commands.NoPrivateMessage,
        commands.MissingPermissions,
        commands.BotMissingPermissions,
        commands.MissingRole,
        commands.MissingAnyRole,
        commands.NotOwner,
      ))
      and ctx.guild is not None
    ):
      data = await get_ignore_data(ctx.guild.id)
      ch = data["channel"]
      iuser = data["user"]
      cmd = data["command"]
      buser = data["bypassuser"]

      if str(ctx.author.id) in buser:
        return

      if str(ctx.channel.id) in ch:
        return await command_errors.reply(ctx, error, reason=("Commands are disabled in this channel.", "In diesem Kanal sind Befehle deaktiviert."))
      if str(ctx.author.id) in iuser or ctx.command.name in cmd or any(alias in cmd for alias in ctx.command.aliases):
        return await command_errors.reply(ctx, error)

    if isinstance(error, (commands.TooManyArguments, commands.BadArgument)) and not isinstance(
        error, (commands.RoleNotFound, commands.ChannelNotFound, commands.MemberNotFound)):
      await ctx.send_help(ctx.command)
      ctx.command.reset_cooldown(ctx)
      return

    if isinstance(error, (commands.NoPrivateMessage, commands.CommandOnCooldown,
                          commands.MaxConcurrencyReached, commands.MissingPermissions,
                          commands.BotMissingPermissions, commands.MissingRole,
                          commands.MissingAnyRole, commands.NotOwner, commands.UserInputError)):
      if isinstance(error, (commands.MaxConcurrencyReached, commands.MissingPermissions, commands.UserInputError)):
        ctx.command.reset_cooldown(ctx)
      return await command_errors.reply(ctx, error)

    if isinstance(error, commands.CheckFailure):
      # Generic checks are intentional denials, not application faults. This
      # also covers DM-only/global checks that do not have a specialised type.
      return

    # Everything below is a real fault, not a user mistake. Previously the
    # function just ended here: the user saw nothing happen and the log stayed
    # empty, so a broken command was invisible until someone reported it.
    await self._report_unexpected(ctx, error)

  async def _report_unexpected(self, ctx: Context, error) -> None:
    """
    Last line of defence for errors that are nobody's fault but ours.

    Writes a full stack trace to the log so the problem is visible in
    The host, and tells the user the command failed instead of leaving
    them staring at nothing.
    """
    # CommandInvokeError wraps the exception the command actually raised.
    # The wrapper says nothing useful, so unwrap it for the trace.
    original = getattr(error, "original", error)

    where = ctx.command.qualified_name if ctx.command else "unknown command"
    guild = f"{ctx.guild.id}" if ctx.guild else "DM"
    print(f"[ERROR] Unhandled error in '{where}' (guild {guild}, user {ctx.author.id}): "
          f"{type(original).__name__}: {original}")
    trace = "".join(
      traceback.format_exception(type(original), original, original.__traceback__)
    )
    print(trace.rstrip())

    # The support-server error centre deduplicates the fingerprint and updates
    # one report instead of posting the same stack trace repeatedly.
    try:
      await support_operations.report_error(
        self.client, f"prefix:{where}", original,
        guild_id=ctx.guild.id if ctx.guild else None,
        user_id=ctx.author.id, trace=trace,
      )
    except Exception as report_error:
      print(f"[ERROR-CENTRE] Could not persist report: {report_error}")

    # Never let the reporting itself break the handler: the channel may be
    # gone, or we may lack permission to talk in it.
    try:
      await command_errors.reply(ctx, error)
    except discord.HTTPException:
      pass

