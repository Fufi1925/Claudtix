"""Public role-statistics panels, updated in place once per hour."""
import asyncio
import logging
import time
import discord
from discord import app_commands
from discord.ext import commands,tasks
from utils import team_stats as service,guild_locale,guild_modules,feature_gates

LOG=logging.getLogger(__name__)


class TeamStats(commands.Cog):
    def __init__(self,bot):
        self.bot=bot;self.locks={};self.slots=asyncio.Semaphore(3)

    async def cog_load(self):self.refresh.start()
    def cog_unload(self):self.refresh.cancel()

    def owns(self,gid):
        from utils.custom_bots import owns
        return owns(gid,getattr(self.bot.user,'id',None))

    def lock(self,gid,cid,rid):return self.locks.setdefault((gid,cid,rid),asyncio.Lock())

    @app_commands.command(name='team-stats',description='Post hourly team-role statistics / Stündliche Team-Statistik')
    @app_commands.guild_only()
    @app_commands.default_permissions(manage_guild=True)
    @app_commands.rename(role='team-rolle',channel='kanal')
    @app_commands.describe(role='Pflicht: Teamrolle für diese Statistik',channel='Textkanal für das öffentliche Statistikpanel')
    async def team_stats(self,interaction:discord.Interaction,role:discord.Role,channel:discord.TextChannel):
        gid=interaction.guild_id;de=guild_locale.language(gid)=='de';t=lambda g,e:g if de else e
        await interaction.response.defer(ephemeral=True,thinking=True)
        if not gid or not self.owns(gid) or not guild_modules.is_enabled(gid,'server-stats'):
            return await interaction.followup.send(t('Das Statistik-Modul ist nicht verfügbar.','The statistics module is unavailable.'),ephemeral=True)
        if not (interaction.user.guild_permissions.manage_guild or feature_gates.is_owner(interaction.user.id)):
            return await interaction.followup.send(t('Du benötigst „Server verwalten“.','Manage Server permission is required.'),ephemeral=True)
        guild=interaction.guild
        if role.guild.id!=gid or channel.guild.id!=gid or role.is_default():
            return await interaction.followup.send(t('Bitte eine Teamrolle außer @everyone und einen Kanal dieses Servers auswählen.','Choose a team role other than @everyone and a channel from this server.'),ephemeral=True)
        actor=channel.permissions_for(interaction.user);me=channel.permissions_for(guild.me)
        if not actor.view_channel or not (me.view_channel and me.send_messages and me.embed_links):
            return await interaction.followup.send(t('Der Kanal ist nicht zugänglich oder dem Bot fehlen Sende-/Embed-Rechte.','The channel is inaccessible or the bot lacks send/embed permissions.'),ephemeral=True)
        try:
            async with self.lock(gid,channel.id,role.id):
                values=await service.counts(guild,role,presences=self.bot.intents.presences)
                view=service.card(gid,role,values);saved=await service.record(gid,channel.id,role.id)
                message=None
                if saved:
                    try:message=await channel.get_partial_message(saved['message_id']).edit(view=view,allowed_mentions=discord.AllowedMentions.none())
                    except discord.NotFound:await service.remove(gid,message_id=saved['message_id'])
                if message is None:
                    if len(await service.records([gid]))>=service.MAX_PANELS:raise ValueError('panel_limit')
                    message=await channel.send(view=view,allowed_mentions=discord.AllowedMentions.none())
                    try:await service.save(gid,channel.id,role.id,message.id)
                    except Exception:
                        try:await message.delete()
                        except discord.HTTPException:pass
                        raise
                else:await service.save(gid,channel.id,role.id,message.id)
        except (ValueError,TimeoutError) as error:
            copy=t('Mitglieder oder Online-Status sind nicht vollständig verfügbar. Members- und Presence-Intent prüfen.','Member or presence data is incomplete. Check Members and Presence intents.')
            if str(error)=='panel_limit':copy=t('Maximal 20 Statistikpanels pro Server.','A server can have up to 20 statistics panels.')
            return await interaction.followup.send(copy,ephemeral=True)
        except discord.HTTPException:
            return await interaction.followup.send(t('Das Panel konnte nicht gesendet werden. Bitte Kanalrechte prüfen.','Could not publish the panel. Check channel permissions.'),ephemeral=True)
        await interaction.followup.send(t('Team-Statistik erstellt. Aktualisierung stündlich: ','Team statistics ready. Updates hourly: ')+message.jump_url,ephemeral=True)

    async def update(self,row):
        gid,cid,rid=(row[k] for k in ('guild_id','channel_id','role_id'))
        guild=self.bot.get_guild(gid)
        if not guild or not self.owns(gid) or guild.unavailable or not guild_modules.is_enabled(gid,'server-stats'):return
        async with self.slots,self.lock(gid,cid,rid):
            saved=await service.record(gid,cid,rid)
            if not saved or saved['message_id']!=row['message_id'] or saved['updated_at']>time.time()-service.INTERVAL:return
            role=guild.get_role(rid)
            if role is None:
                await service.remove(gid,message_id=row['message_id']);return
            try:
                with guild_locale.scope(gid):
                  async with asyncio.timeout(25):
                    channel=guild.get_channel(cid)
                    if channel is None:channel=await guild.fetch_channel(cid)
                    if not isinstance(channel,discord.TextChannel) or channel.guild.id!=gid:raise ValueError('channel')
                    values=await service.counts(guild,role,presences=self.bot.intents.presences)
                    await channel.get_partial_message(row['message_id']).edit(view=service.card(gid,role,values),allowed_mentions=discord.AllowedMentions.none())
                    await service.save(gid,cid,rid,row['message_id'])
            except discord.NotFound:await service.remove(gid,message_id=row['message_id'])
            except (discord.HTTPException,ValueError,TimeoutError):await service.retry(row,600)

    @tasks.loop(seconds=60)
    async def refresh(self):
        gids=[g.id for g in self.bot.guilds if self.owns(g.id)]
        try:
            results=await asyncio.gather(*(self.update(row) for row in await service.records(gids,due=True)),return_exceptions=True)
            for result in results:
                if isinstance(result,Exception):LOG.warning('Team statistics update: %s',type(result).__name__)
        except asyncio.CancelledError:raise
        except Exception as error:LOG.warning('Team statistics: %s',type(error).__name__)

    @refresh.before_loop
    async def before_refresh(self):await self.bot.wait_until_ready()

    @commands.Cog.listener()
    async def on_raw_message_delete(self,payload):
        if payload.guild_id and self.owns(payload.guild_id):await service.remove(payload.guild_id,message_id=payload.message_id)

    @commands.Cog.listener()
    async def on_raw_bulk_message_delete(self,payload):
        if payload.guild_id and self.owns(payload.guild_id):
            for mid in payload.message_ids:await service.remove(payload.guild_id,message_id=mid)

    @commands.Cog.listener()
    async def on_guild_channel_delete(self,channel):
        if self.owns(channel.guild.id):await service.remove(channel.guild.id,channel_id=channel.id)
