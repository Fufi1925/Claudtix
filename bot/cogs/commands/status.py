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
from utils.emoji import DND, ICON_BROWSER, IDLE, LOADING_ALT1, MOBILE, OFFLINE, ONLINE, PC
from discord.ext import commands
from utils.Tools import *
from utils.panels import from_embed

class Status(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.command(name="status", help="Show CloudTIX service status, or a server member's presence: status [member].")
    @commands.guild_only()
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def status(self, ctx, user: discord.Member = None):
        if user is None:
            import math
            import wavelink
            from utils.links import dashboard_url
            latency = self.bot.latency
            ping = f"{latency * 1000:.0f} ms" if math.isfinite(latency) else "Not measured yet"
            nodes = list(wavelink.Pool.nodes.values())
            connected = sum(node.status == wavelink.NodeStatus.CONNECTED for node in nodes)
            embed = discord.Embed(title="CloudTIX · System status", color=0xFFFFFF,
                description=f"Discord: **{'Connected' if self.bot.is_ready() else 'Connecting'}**\nGateway latency: **{ping}**\nMusic nodes: **{connected}/{len(nodes)} connected**\n\n[Website, API and uptime history]({dashboard_url()}/status)\n\nUse `{ctx.prefix}status @member` to view a member's presence.")
            await ctx.send(view=from_embed(embed))
            return

        # The converter resolves only this server's member. Never inspect the
        # first unrelated mutual guild or label unavailable presence as offline.
        member = ctx.guild.get_member(user.id)
        if member is None:
            await ctx.send("That member is not available on this server.")
            return
        embed = discord.Embed(title=f"{member.display_name}'s Status", color=0xFFFFFF)
        embed.set_thumbnail(url=member.display_avatar.url)
        if not getattr(self.bot.intents, "presences", False):
            embed.description = "Presence information is unavailable."
        else:
            labels = {"online": f"{ONLINE} Online", "idle": f"{IDLE} Idle", "dnd": f"{DND} Do Not Disturb", "offline": f"{OFFLINE} Offline / invisible"}
            embed.add_field(name="Status", value=labels.get(str(member.status), "Unknown"))
            embed.add_field(name="Platform", value=self.get_platform(member))
            custom = self.get_custom_status(member)
            if custom: embed.add_field(name="Custom status", value=custom[:1024], inline=False)
            activity = self.get_activity_text(member.activities)
            if activity: embed.add_field(name="Activity", value=activity[:1024], inline=False)
            for item in member.activities:
                if isinstance(item, discord.Spotify):
                    # Discord provides artwork directly; no shared disk files,
                    # missing template/font or concurrent image overwrite.
                    embed.set_image(url=str(item.album_cover_url))
                    break
        embed.set_footer(text=f"Requested by {ctx.author.display_name}", icon_url=ctx.author.display_avatar.url)
        await ctx.send(view=from_embed(embed))

    def get_platform(self, member):
        if member.desktop_status != discord.Status.offline:
            return f"{PC}  Desktop"
        elif member.mobile_status != discord.Status.offline:
            return f"{MOBILE} Mobile"
        elif member.web_status != discord.Status.offline:
            return f"{ICON_BROWSER} Browser"
        return "Unknown"

    def get_custom_status(self, member):
        for activity in member.activities:
            if isinstance(activity, discord.CustomActivity):
                status_text = activity.name or ""
                if activity.name == "Custom Status":
                    status_text = "‎"
                status_emoji = str(activity.emoji) if activity.emoji else ""

                if status_emoji and not status_text:
                    return status_emoji
                elif status_emoji and status_text:
                    return f"{status_emoji} {status_text}"
                elif status_text:
                    return status_text
        return None

    def get_activity_text(self, activities):
        activity_list = []
        for activity in activities:
            if isinstance(activity, discord.Game):
                activity_list.append(f"Playing {activity.name}")
            elif isinstance(activity, discord.Streaming):
                activity_list.append(f"Streaming {activity.name} on **[Twitch]({activity.url})**")
            elif isinstance(activity, discord.Spotify):
                activity_list.append(f"**[Listening to Spotify](https://open.spotify.com/track/{activity.track_id})**")
            elif isinstance(activity, discord.Activity):
                activity_list.append(f"{activity.type.name.capitalize()} {activity.name}")
        return "\n".join(activity_list) if activity_list else None

