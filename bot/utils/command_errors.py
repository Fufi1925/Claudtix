"""Public error copy: only known safe values, never exception strings."""
import math
from utils.advertising_banner import PUBLIC_URL
import discord
from discord import app_commands as slash
from discord.ext import commands
from utils import emoji, guild_locale, links


def card(error, guild_id=None, *, reason=None):
    de = guild_locale.language(guild_id) == "de"
    def text(en, german):
        return german if de else en

    original = getattr(error, "original", error)
    if reason:
        detail = text(*reason)
    elif isinstance(original, (commands.CommandOnCooldown, slash.CommandOnCooldown)):
        seconds = max(1, math.ceil(original.retry_after))
        detail = text(f"Try again in {seconds} s.", f"Versuche es in {seconds} Sekunden erneut.")
    elif isinstance(original, (commands.BotMissingPermissions, slash.BotMissingPermissions,
                               commands.MissingPermissions, slash.MissingPermissions)):
        perms = ", ".join(p.replace("_", " ").title() for p in original.missing_permissions)
        if isinstance(original, (commands.BotMissingPermissions, slash.BotMissingPermissions)):
            detail = text("CloudTIX needs these permissions", "CloudTIX benötigt diese Berechtigungen")
        else:
            detail = text("Permissions required", "Dir fehlen diese Berechtigungen")
        detail += f"\n**{perms}**"
    elif isinstance(original, (commands.RoleNotFound, commands.MemberNotFound, commands.ChannelNotFound)):
        kind = (text("role", "Rolle") if isinstance(original, commands.RoleNotFound) else
                text("channel", "Kanal") if isinstance(original, commands.ChannelNotFound)
                else text("member", "Mitglied"))
        value = str(original.argument)
        suffix = f" (`{value}`)" if value.isascii() and value.isdigit() and len(value) <= 20 else ""
        detail = text(f"I couldn't find that {kind}{suffix}. Check the ID and try again.",
                      f"{kind}{suffix} nicht gefunden. Prüfe die ID und versuche es erneut.")
    elif isinstance(original, (commands.NoPrivateMessage, slash.NoPrivateMessage)):
        detail = text("Use this command on a server instead of in a DM.", "Nutze den Befehl auf einem Server. In DMs ist er nicht verfügbar.")
    elif isinstance(original, commands.MaxConcurrencyReached):
        detail = text("This command is still running. Wait for it to finish.", "Dieser Befehl läuft noch. Warte, bis er abgeschlossen ist.")
    elif isinstance(original, (commands.CheckFailure, slash.CheckFailure)):
        detail = text("You don’t have access to this command here.", "Du darfst diesen Befehl hier nicht verwenden.")
    elif isinstance(original, (commands.UserInputError, slash.TransformerError)):
        detail = text("Check the required arguments and their format.", "Prüfe die erforderlichen Angaben und ihr Format.")
    else:
        detail = text("I couldn’t complete the command. Try again shortly.",
                      "Ich konnte den Befehl nicht abschließen. Versuche es gleich noch einmal.")
    icon = emoji.EMOJIS.get("help_error") or "!"
    title = text("Something went wrong", "Es ist ein Fehler aufgetreten")
    docs = links.dashboard_url() + "/docs"
    support = links.support_url() or "https://discord.gg/F3TedBAVZT"
    help_text = text(f"**Need help?**\nCheck the [documentation]({docs}) or ask on our [support server]({support}).",
                     f"**Brauchst du Hilfe?**\nSchau in die [Dokumentation]({docs}) oder frag auf unserem [Supportserver]({support}).")
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(discord.ui.Container(
        discord.ui.TextDisplay(f"## {icon} {title}\n{detail}"),
        discord.ui.TextDisplay(help_text),
        discord.ui.Separator(), discord.ui.MediaGallery(discord.MediaGalleryItem(PUBLIC_URL, description="CloudTIX")),
        accent_colour=discord.Colour(0xC7C7CC)))
    return view


async def reply(ctx, error, **kwargs):
    view = card(error, getattr(ctx.guild, "id", None), **kwargs)
    await ctx.reply(view=view, mention_author=False, allowed_mentions=discord.AllowedMentions.none())


async def respond(interaction, error):
    if interaction.is_expired():
        return
    opts = dict(view=card(error, interaction.guild_id), ephemeral=True,
                allowed_mentions=discord.AllowedMentions.none())
    if not interaction.response.is_done():
        await interaction.response.send_message(**opts)
    elif interaction.response.type == discord.InteractionResponseType.deferred_channel_message:
        await interaction.followup.send(**opts)
