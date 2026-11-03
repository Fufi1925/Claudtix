"""Free Roblox self-registration, private confirmation and persistent panels."""
import asyncio
import logging
import time
from urllib.parse import urlparse
import discord
from utils import nickname_store as store, rp_assistant, rp_parser, guild_locale, guild_modules, application_emojis
from utils.advertising_banner import PUBLIC_URL
from utils.http_clients import provider_client

LOG=logging.getLogger(__name__)
_locks={}
_lookups=asyncio.Semaphore(4)
_cooldowns={}


def tr(gid,de,en):return de if guild_locale.language(gid)=='de' else en


def icon(name,fallback='▪️'):return application_emojis.load_collection().get('neutral_'+name,fallback)


def safe(value):return discord.utils.escape_markdown(discord.utils.escape_mentions(str(value)))


def finish(box):
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(PUBLIC_URL)))
    view=discord.ui.LayoutView(timeout=None)
    view._university_dm_branded=True;view._university_dm_custom_copy=True
    view.add_item(box);return view


def notice(gid,de,en):
    return finish(discord.ui.Container(discord.ui.TextDisplay(tr(gid,de,en)),accent_colour=discord.Colour(0x909090)))


def panel_view(gid,config,state):
    t=lambda de,en:tr(gid,de,en)
    box=discord.ui.Container(accent_colour=discord.Colour(0x909090))
    box.add_item(discord.ui.TextDisplay(f"-# CLOUDTIX · ROBLOX\n## {icon('game','🎮')} {t('Nickname eintragen','Register nickname')}\n"+t('Trage deinen Roblox-@Namen ein und bestätige dein Profil.','Enter your Roblox @username and confirm your profile.')))
    if config['show_list']:box.add_item(discord.ui.TextDisplay('-# '+t('Nach deiner Bestätigung steht deine Zuordnung in der Liste über diesem Panel.','After confirmation, your account link appears in the list above this panel.')))
    button=EnterButton(discord.ui.Button(label=t('Nickname angeben','Enter nickname'),emoji=icon('edit','✏️'),style=discord.ButtonStyle.secondary,
        custom_id=f"nicknames:enter:{gid}:{state['token']}",disabled=not config['enabled']))
    box.add_item(discord.ui.ActionRow(button))
    return finish(box)


def list_view(gid,state,records,visible=True):
    t=lambda de,en:tr(gid,de,en)
    box=discord.ui.Container(accent_colour=discord.Colour(0x909090))
    box.add_item(discord.ui.TextDisplay(f"## {icon('members','👥')} {t('Roblox-Zuordnungen','Roblox account links')}"))
    lines=[]
    if visible:
        for row in records['items']:
            lines.append(f"{icon('member','👤')} <@{row['user_id']}> · @{safe(row['discord_name'])}\n{icon('link','🔗')} [@{safe(row['name'])}](https://www.roblox.com/users/{row['roblox_id']}/profile)")
        if not lines:lines=[t('Noch keine Nicknames eingetragen.','No nicknames registered yet.')]
    else:lines=[t('Die öffentliche Zuordnungsliste ist deaktiviert.','The public account list is disabled.')]
    box.add_item(discord.ui.TextDisplay('\n\n'.join(lines)))
    if visible:
        box.add_item(discord.ui.TextDisplay(f"-# {records['total']} {t('Zuordnungen','links')} · {t('Seite','Page')} {records['page']+1}/{records['pages']} · "+t('Eigenangaben, kein Besitznachweis.','Self-reported links, not proof of ownership.')))
        if records['pages']>1:
            row=discord.ui.ActionRow()
            for page,label,disabled in [(records['page']-1,t('Zurück','Previous'),records['page']==0),(records['page']+1,t('Weiter','Next'),records['page']+1>=records['pages'])]:
                row.add_item(ListButton(discord.ui.Button(label=label,style=discord.ButtonStyle.secondary,disabled=disabled,
                    custom_id=f"nicknames:list:{gid}:{state['token']}:{max(0,page)}")))
            box.add_item(row)
    return finish(box)


async def lookup(username):
    username=str(username).strip().removeprefix('@')
    if not rp_parser.USERNAME.fullmatch(username):raise ValueError('username')
    async with asyncio.timeout(15),_lookups:
        profile=await rp_assistant.resolve({'id':'','name':username})
        avatar=None
        try:
            async with provider_client('roblox',timeout=5) as client:
                response=await client.get('https://thumbnails.roblox.com/v1/users/avatar-headshot',params={'userIds':profile['id'],'size':'420x420','format':'Png','isCircular':'false'})
                response.raise_for_status()
                for entry in response.json().get('data',[]):
                    url=entry.get('imageUrl','');parsed=urlparse(url)
                    if str(entry.get('targetId'))==profile['id'] and entry.get('state')=='Completed' and parsed.scheme=='https' and parsed.hostname and (parsed.hostname=='rbxcdn.com' or parsed.hostname.endswith('.rbxcdn.com')) and not parsed.username and not parsed.password:
                        avatar=url;break
        except asyncio.CancelledError:raise
        except Exception:pass  # A thumbnail outage must not invent another avatar.
    return {**profile,'avatar':avatar}


async def guard(interaction,gid,token,kind=None):
    from utils.custom_bots import owns
    if interaction.guild_id!=gid or interaction.user.bot or not interaction.client.get_guild(gid) or not owns(gid,getattr(interaction.client.user,'id',None)) or not guild_modules.is_enabled(gid,'nicknames'):
        raise ValueError('inactive')
    config,state=await store.settings(gid),await store.panel(gid)
    if not config['enabled'] or not state or state['token']!=token or config['channel_id']!=state['channel_id'] or str(interaction.channel_id)!=state['channel_id']:
        raise ValueError('inactive')
    if kind and (not interaction.message or str(interaction.message.id)!=state['panel_id' if kind=='enter' else 'list_id']):raise ValueError('inactive')
    if kind=='list' and not config['show_list']:raise ValueError('inactive')
    return config,state


def error_text(gid,error):
    return tr(gid,*{
        'username':('Bitte den eindeutigen Roblox-@Benutzernamen eingeben, nicht den Anzeigenamen.','Enter the unique Roblox @username, not the display name.'),
        'already_linked':('Dieses Roblox-Konto ist hier bereits einem anderen Discord-Konto zugeordnet.','This Roblox account is already linked to another Discord account here.'),
        'inactive':('Bitte verwende das aktuelle, aktive Nicknames-Panel.','Please use the current, active Nicknames panel.'),
        'panel_changed':('Das Panel wurde geändert. Bitte starte die Eingabe erneut.','The panel changed. Please start again.'),
        'cooldown':('Bitte warte kurz, bevor du erneut nach einem Profil suchst.','Please wait briefly before looking up another profile.'),
    }.get(str(error),('Roblox ist gerade nicht erreichbar oder das Konto wurde nicht gefunden. Bitte erneut versuchen.','Roblox is unavailable or the account was not found. Please try again.')))


async def reply_error(interaction,gid,error):
    sender=interaction.followup.send if interaction.response.is_done() else interaction.response.send_message
    await sender(view=notice(gid,error_text(gid,error),error_text(gid,error)),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())


class Confirmation(discord.ui.LayoutView):
    def __init__(self,gid,uid,token,profile,public):
        super().__init__(timeout=180)
        self.gid,self.uid,self.token,self.profile=gid,uid,token,profile
        self.public=public
        self.busy=False;self.finished=False
        t=lambda de,en:tr(gid,de,en)
        box=discord.ui.Container(accent_colour=discord.Colour(0x909090))
        box.add_item(discord.ui.TextDisplay(f"## {icon('profile','👤')} {t('Bist du das?','Is this you?')}"))
        text=f"**@{safe(profile['name'])}**\n{safe(profile.get('display_name',''))}\n[{t('Roblox-Profil','Roblox profile')}](https://www.roblox.com/users/{profile['id']}/profile)"
        if profile.get('avatar'):box.add_item(discord.ui.Section(discord.ui.TextDisplay(text),accessory=discord.ui.Thumbnail(profile['avatar'])))
        else:box.add_item(discord.ui.TextDisplay(text+'\n-# '+t('Avatar momentan nicht verfügbar.','Avatar currently unavailable.')))
        disclosure=t('Bei Ja wird deine Discord-/Roblox-Zuordnung gespeichert.','Choosing Yes saves your Discord/Roblox account link.')
        if public:disclosure+=' '+t('Sie erscheint in der öffentlichen Liste über dem Panel.','It appears in the public list above the panel.')
        box.add_item(discord.ui.TextDisplay(disclosure))
        box.add_item(discord.ui.TextDisplay('-# '+t('Eigenangabe, kein Roblox-Besitznachweis. Bestätigung 3 Minuten gültig.','Self-reported link, not proof of Roblox ownership. Confirmation expires in 3 minutes.')))
        row=discord.ui.ActionRow()
        yes=discord.ui.Button(label=t('Ja, das bin ich','Yes, that is me'),emoji=icon('check','✅'),style=discord.ButtonStyle.secondary)
        no=discord.ui.Button(label=t('Nein, abbrechen','No, cancel'),emoji=icon('cross','❌'),style=discord.ButtonStyle.secondary)
        yes.callback=self.accept;no.callback=self.cancel
        row.add_item(yes);row.add_item(no);box.add_item(row)
        box.add_item(discord.ui.Separator());box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(PUBLIC_URL)))
        self.add_item(box)

    async def interaction_check(self,interaction):
        return interaction.user.id==self.uid and interaction.guild_id==self.gid and not self.finished and not self.busy

    async def accept(self,interaction):
        if not await self.interaction_check(interaction):return
        self.busy=True
        await interaction.response.defer()
        try:
            await guard(interaction,self.gid,self.token)
            await store.save_link(self.gid,self.uid,interaction.user.name,self.profile,self.token,public=self.public)
            self.finished=True;self.stop()
            text=tr(self.gid,'Zuordnung gespeichert','Account link saved')+f"\n<@{self.uid}> → [@{safe(self.profile['name'])}](https://www.roblox.com/users/{self.profile['id']}/profile)"
            await interaction.edit_original_response(view=notice(self.gid,text,text),allowed_mentions=discord.AllowedMentions.none())
        except ValueError as error:await reply_error(interaction,self.gid,error)
        finally:self.busy=False

    async def cancel(self,interaction):
        if not await self.interaction_check(interaction):return
        self.finished=True;self.stop()
        await interaction.response.edit_message(view=notice(self.gid,'Abgebrochen. Es wurde nichts gespeichert.','Cancelled. Nothing was saved.'))


class NicknameModal(discord.ui.Modal):
    def __init__(self,gid,uid,token):
        super().__init__(title=tr(gid,'Roblox-Nickname','Roblox nickname'),timeout=300)
        self.gid,self.uid,self.token=gid,uid,token
        self.username=discord.ui.TextInput(label=tr(gid,'Roblox-@Benutzername','Roblox @username'),placeholder='@RobloxUsername',min_length=3,max_length=21)
        self.add_item(self.username)

    async def on_submit(self,interaction):
        await interaction.response.defer(ephemeral=True,thinking=True)
        try:
            if interaction.user.id!=self.uid:raise ValueError('inactive')
            config,_=await guard(interaction,self.gid,self.token)
            key=(self.gid,self.uid)
            if _cooldowns.get(key,0)>time.monotonic():raise ValueError('cooldown')
            if len(_cooldowns)>2000:
                for old,until in list(_cooldowns.items()):
                    if until<time.monotonic():_cooldowns.pop(old,None)
            _cooldowns[key]=time.monotonic()+15
            profile=await lookup(self.username.value)
            await guard(interaction,self.gid,self.token)
            await interaction.followup.send(view=Confirmation(self.gid,self.uid,self.token,profile,config['show_list']),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())
        except (ValueError,rp_assistant.RPError,TimeoutError) as error:await reply_error(interaction,self.gid,error)


class EnterButton(discord.ui.DynamicItem[discord.ui.Button],template=r'nicknames:enter:(?P<gid>[1-9][0-9]{16,19}):(?P<token>[a-f0-9]{16})'):
    @classmethod
    async def from_custom_id(cls,interaction,item,match):return cls(item)

    async def callback(self,interaction):
        _,_,gid,token=self.item.custom_id.split(':');gid=int(gid)
        try:
            async with asyncio.timeout(2):await guard(interaction,gid,token,'enter')
            await interaction.response.send_modal(NicknameModal(gid,interaction.user.id,token))
        except (ValueError,TimeoutError) as error:await reply_error(interaction,gid,error)


class ListButton(discord.ui.DynamicItem[discord.ui.Button],template=r'nicknames:list:(?P<gid>[1-9][0-9]{16,19}):(?P<token>[a-f0-9]{16}):(?P<page>[0-9]{1,6})'):
    @classmethod
    async def from_custom_id(cls,interaction,item,match):return cls(item)

    async def callback(self,interaction):
        _,_,gid,token,page=self.item.custom_id.split(':');gid=int(gid)
        await interaction.response.defer()
        try:
            _,state=await guard(interaction,gid,token,'list')
            await interaction.edit_original_response(view=list_view(gid,state,await store.links(gid,int(page))),allowed_mentions=discord.AllowedMentions.none())
        except ValueError as error:await reply_error(interaction,gid,error)


async def reconcile(bot,gid,publish=False):
    from utils import bot_permissions
    from utils.custom_bots import owns
    if not owns(gid,getattr(bot.user,'id',None)) or not guild_modules.is_enabled(gid,'nicknames'):return
    lock=_locks.setdefault(gid,asyncio.Lock())
    async with lock:
        config,state=await store.settings(gid),await store.panel(gid)
        guild=bot.get_guild(gid)
        if not guild:return
        if not state and (not publish or not config['enabled']):return
        if not config['enabled']:
            old=guild.get_channel(int(state['channel_id'])) if state else None
            if old:
                for mid in (state['list_id'],state['panel_id']):
                    if mid:
                        try:await old.get_partial_message(int(mid)).edit(view=notice(gid,'Nicknames ist derzeit deaktiviert.','Nicknames is currently disabled.'),allowed_mentions=discord.AllowedMentions.none())
                        except discord.NotFound:pass
            if state:await store.update_panel(gid,rendered_revision=config['revision'],retry_at=0,error='')
            return
        channel=guild.get_channel(int(config['channel_id'])) if config['channel_id'] else None
        if not isinstance(channel,discord.TextChannel) or not bot_permissions.allows(guild,'view_channel','send_messages','embed_links',channel=channel):raise ValueError('channel')
        replacing=state and (state['channel_id']!=config['channel_id'] or config['show_list'] and state['panel_id'] and not state['list_id'])
        if replacing:
            old=guild.get_channel(int(state['channel_id']))
            if old:
                for mid in (state['panel_id'],state['list_id']):
                    if mid:
                        try:await old.get_partial_message(int(mid)).edit(view=notice(gid,'Bitte verwende das aktuelle Nicknames-Panel.','Please use the current Nicknames panel.'),allowed_mentions=discord.AllowedMentions.none())
                        except discord.NotFound:pass
            state=None
        if not state:state=await store.prepare_panel(gid,config['channel_id'])
        if state['rendered_revision']>=config['revision'] and not publish:return
        records=await store.links(gid)
        for kind in ('list_id','panel_id'):
            if kind=='list_id' and not config['show_list'] and not state['list_id']:continue
            view=list_view(gid,state,records,config['show_list']) if kind=='list_id' else panel_view(gid,config,state)
            if state[kind]:
                try:await channel.get_partial_message(int(state[kind])).edit(view=view,allowed_mentions=discord.AllowedMentions.none())
                except discord.NotFound:
                    await store.update_panel(gid,**{kind:None,'rendered_revision':0});return
            else:
                message=await channel.send(view=view,allowed_mentions=discord.AllowedMentions.none(),nonce=('nnl:' if kind=='list_id' else 'nnp:')+state['token'])
                state[kind]=str(message.id);await store.update_panel(gid,**{kind:state[kind]})
        await store.update_panel(gid,rendered_revision=config['revision'],error='',retry_at=0)


async def tick(bot):
    from utils.custom_bots import owns
    guilds=[g.id for g in bot.guilds] if hasattr(bot,'guilds') else None
    for gid in await store.pending(guilds):
        if not bot.get_guild(gid) or not owns(gid,getattr(bot.user,'id',None)):continue
        try:
            async with asyncio.timeout(20):await reconcile(bot,gid)
        except (discord.HTTPException,ValueError,TimeoutError) as error:
            code='discord_'+str(error.status) if isinstance(error,discord.HTTPException) else 'channel' if isinstance(error,ValueError) else 'timeout'
            await store.update_panel(gid,error=code,retry_at=time.time()+60)
            LOG.warning('Nicknames panel: guild=%s code=%s',gid,code)
        break
