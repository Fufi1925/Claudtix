"""Notruf Hamburg case import and persistent Components-v2 moderator DMs.

Records existing game actions only. Never kicks/bans a Discord or Roblox user.
"""
import asyncio
import logging
import time
import discord
from utils import case_menu_store as store, server_beta, rp_store, guild_modules, guild_locale, rp_parser
from utils import application_emojis
from utils.advertising_banner import PUBLIC_URL

LOG = logging.getLogger(__name__)
_delivery_lock = asyncio.Lock()


def tr(gid, de, en): return de if guild_locale.language(gid) == 'de' else en


async def active(gid):
    if not (await server_beta.access(gid))['eligible']: return False
    return (await rp_store.settings(gid))['enabled'] and guild_modules.is_enabled(gid, 'rp-assistant') and guild_modules.is_enabled(gid, 'case-menu')


async def ingest(gid, cid, mid, at, events, *, guild=None):
    if not any(store.action_type(event.get('action')) for event in events): return 0
    config = await store.settings(gid)
    if config['enabled'] and await active(gid):
        return await store.import_events(gid,cid,mid,at,events,config,guild=guild)
    return 0


def safe(value):
    return discord.utils.escape_markdown(discord.utils.escape_mentions(rp_parser.clean(value,1500)))


def card(case, config=None, *, dm=False):
    gid = int(case['guild_id'])
    t = lambda de,en: tr(gid,de,en)
    icons = application_emojis.load_collection()
    icon = lambda name, fallback: icons.get('neutral_'+name, fallback)
    complete = bool(case['completed_at'])
    kick = case['action'] == 'kick'
    box = discord.ui.Container(accent_colour=discord.Colour(0x909090))
    title=t('Neuer Case','New case')
    if dm and complete:title=t('Grund erfolgreich abgegeben','Reason submitted successfully') if kick else t('Grund und Dauer erfolgreich abgegeben','Reason and duration submitted successfully')
    box.add_item(discord.ui.TextDisplay(f"-# CLOUDTIX · NOTRUF HAMBURG · BETA\n## {icon('check' if dm and complete else 'gavel','✅' if dm and complete else '🔨')} {title} · {'Kick' if kick else 'Ban'}"))
    if dm:
        custom = (config or {}).get('dm_kick_text' if kick else 'dm_ban_text','')
        intro = t('Deine Angaben wurden gespeichert und dem Case zugeordnet.','Your details have been saved to this case.') if complete else custom or t('Deine Spielaktion wurde automatisch als Case eingetragen. Bitte ergänze den Grund.' if kick else 'Deine Spielaktion wurde automatisch als Case eingetragen. Bitte ergänze Grund und Ban-Dauer.',
            'Your game action was recorded automatically. Please add the reason.' if kick else 'Your game action was recorded automatically. Please add the reason and ban duration.')
        box.add_item(discord.ui.TextDisplay(safe(intro)))
    target = safe(case['target_name']) or t('Im Log nicht angegeben','Not provided in the log')
    if case['target_roblox'].isdigit(): target += f" · [Roblox](https://www.roblox.com/users/{case['target_roblox']}/profile)"
    discord_handle='@'+safe(case['actor_discord_name']) if case.get('actor_discord_name') else f"<@{case['actor_id']}>"
    roblox_handle='@'+safe(case['actor_name'])
    if case['actor_roblox'].isdigit():roblox_handle=f"[{roblox_handle}](https://www.roblox.com/users/{case['actor_roblox']}/profile)"
    box.add_item(discord.ui.TextDisplay(f"{icon('moderator','🛡️')} **{t('Moderator','Moderator')}:** <@{case['actor_id']}>\n-# Discord: {discord_handle} · Roblox: {roblox_handle}\n{icon('member','👤')} **{t('Spieler','Player')}:** {target}"))
    box.add_item(discord.ui.Separator(spacing=discord.SeparatorSpacing.small))
    lines = [f"{icon('edit','✏️')} **{t('Grund','Reason')}:** " + (safe(case['reason']) if case['reason'] else t('Kein Grund vorhanden','No reason available') if complete else t('Noch nicht angegeben','Not provided yet'))]
    if not kick:
        duration = t('Noch nicht angegeben','Not provided yet')
        if case['duration_mode'] == 'permanent': duration = t('Permanent','Permanent')
        elif case['duration_mode'] == 'days': duration = f"{case['duration_days']:,} "+t('Tage','days')
        lines.append(f"{icon('clock','🕒')} **{t('Dauer','Duration')}:** {duration}")
    box.add_item(discord.ui.TextDisplay('\n'.join(lines)))
    box.add_item(discord.ui.TextDisplay(f"-# {icon('id','🆔')} C-{case['id'][:10].upper()} · {icon('calendar','📅')} <t:{int(case['occurred_at'])}:f>\n{icon('external_link','↗️')} [{t('Original-Log','Original log')}](https://discord.com/channels/{gid}/{case['source_channel']}/{case['source_message']})"))
    if dm and not complete:
        button = DetailsButton(discord.ui.Button(label=t('Grund eingeben','Enter reason') if kick else t('Grund und Dauer eingeben','Enter reason and duration'),
            custom_id='eh_case:'+case['id'],style=discord.ButtonStyle.secondary,disabled=complete))
        box.add_item(discord.ui.ActionRow(button))
        box.add_item(discord.ui.TextDisplay('-# '+t('Ein leerer Grund wird ausdrücklich als „Kein Grund vorhanden“ gespeichert.','An empty reason is explicitly saved as “No reason available”.')))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(PUBLIC_URL)))
    view = discord.ui.LayoutView(timeout=None)
    view._university_dm_custom_copy = True
    view._university_dm_branded = True
    view._cloudtix_guild_id = gid
    view.add_item(box)
    return view


async def permitted(interaction, case_id):
    row = await store.get(case_id)
    if not row or row['actor_id'] != str(interaction.user.id):
        raise PermissionError('Dieser Case gehört nicht zu deinem Konto. / This case is not assigned to you.')
    if row['completed_at']:
        raise ValueError(tr(int(row['guild_id']),'Dieser Case wurde bereits ergänzt.','This case has already been completed.'))
    gid = int(row['guild_id'])
    from utils.custom_bots import owns
    if not interaction.client.get_guild(gid) or not owns(gid,getattr(interaction.client.user,'id',None)) or not await active(gid) or not (await store.settings(gid))['enabled']:
        raise PermissionError(tr(gid,'Das Case-Menü ist auf diesem Server derzeit nicht freigeschaltet.','The case menu is not currently enabled on this server.'))
    return row


async def reject(interaction, error):
    text = str(error)
    if text in {'reason','duration'}:
        text = 'Bitte einen Grund mit maximal 1500 Zeichen und eine Dauer von 1–1.000.000.000 ganzen Tagen eingeben. / Enter a reason up to 1500 characters and 1–1,000,000,000 whole days.'
    if interaction.response.is_done(): await interaction.followup.send(text,ephemeral=True,allowed_mentions=discord.AllowedMentions.none())
    else: await interaction.response.send_message(text,ephemeral=True,allowed_mentions=discord.AllowedMentions.none())


class CaseModal(discord.ui.Modal):
    def __init__(self, case, mode=None):
        gid = int(case['guild_id'])
        super().__init__(title=tr(gid,'Case ergänzen','Complete case'),timeout=300)
        self.case_id, self.mode = case['id'], mode
        self.reason = discord.ui.TextInput(label=tr(gid,'Grund (leer = kein Grund vorhanden)','Reason (empty = no reason available)'),required=False,max_length=1500,style=discord.TextStyle.paragraph)
        self.add_item(self.reason)
        self.days = None
        if mode == 'days':
            self.days = discord.ui.TextInput(label=tr(gid,'Dauer in Tagen (1 bis 1.000.000.000)','Duration in days (1 to 1,000,000,000)'),min_length=1,max_length=10,required=True)
            self.add_item(self.days)

    async def on_submit(self, interaction):
        await interaction.response.defer(ephemeral=True)
        try:
            row = await permitted(interaction,self.case_id)
            reason = str(self.reason.value).strip()
            row = await store.complete(self.case_id,interaction.user.id,reason,self.mode,self.days.value if self.days else None,no_reason=not reason)
            updated=await confirm_submission(interaction.client,row)
            message=tr(int(row['guild_id']),'Erfolgreich abgegeben. Deine DM und das Case-Panel werden aktualisiert.','Submitted successfully. Your DM and the case panel will be updated.')
            if not updated:
                fresh=await store.get(self.case_id)
                if fresh['dm_state'] in {'pending','sent'}:message+=tr(int(row['guild_id']),' Die DM-Aktualisierung wird automatisch erneut versucht.',' The DM update will be retried automatically.')
                else:message+=tr(int(row['guild_id']),' Die ursprüngliche DM ist nicht mehr bearbeitbar; deine Angaben sind gespeichert.',' The original DM can no longer be edited; your details are saved.')
            await interaction.followup.send(message,ephemeral=True)
        except (PermissionError,ValueError) as error: await reject(interaction,error)


class DurationChoice(discord.ui.View):
    def __init__(self, case):
        super().__init__(timeout=180)
        self.case_id = case['id']
        gid = int(case['guild_id'])
        choice = discord.ui.Select(placeholder=tr(gid,'Ban-Dauer auswählen','Choose ban duration'),options=[
            discord.SelectOption(label=tr(gid,'Permanent','Permanent'),value='permanent'),
            discord.SelectOption(label=tr(gid,'Anzahl Tage','Number of days'),value='days')])
        async def selected(interaction):
            try:
                fresh = await permitted(interaction,self.case_id)
                await interaction.response.send_modal(CaseModal(fresh,choice.values[0]))
            except (PermissionError,ValueError) as error: await reject(interaction,error)
        choice.callback = selected
        self.add_item(choice)


class DetailsButton(discord.ui.DynamicItem[discord.ui.Button], template=r'eh_case:(?P<case_id>[a-f0-9]{32})'):
    @classmethod
    async def from_custom_id(cls, interaction, item, match): return cls(item)

    async def callback(self, interaction):
        try:
            row = await permitted(interaction,self.item.custom_id.split(':')[1])
            if row['action'] == 'kick': await interaction.response.send_modal(CaseModal(row))
            else:
                await interaction.response.send_message(tr(int(row['guild_id']),'Wie lange gilt der Ban?','How long does the ban last?'),view=DurationChoice(row),ephemeral=True)
        except (PermissionError,ValueError) as error: await reject(interaction,error)


async def publish(guild, case):
    if case['panel_revision'] >= case['revision']: return
    channel = guild.get_channel(int(case['channel_id']))
    if not isinstance(channel,discord.TextChannel): raise ValueError('channel_missing')
    if case['panel_id']:
        try:
            await channel.get_partial_message(int(case['panel_id'])).edit(view=card(case),allowed_mentions=discord.AllowedMentions.none())
            await store.delivery(case['id'],panel_revision=case['revision'])
            return
        except discord.NotFound: pass
    message = await channel.send(view=card(case),allowed_mentions=discord.AllowedMentions.none(),nonce='ehp:'+case['id'][:18])
    await store.delivery(case['id'],panel_id=str(message.id),panel_revision=case['revision'])


async def notify(bot, case, config):
    initial=case['dm_state']=='pending'
    editing=case['dm_state']=='sent' and case['dm_id'] and case.get('dm_revision',0)<case['revision']
    if not initial and not editing: return case['dm_state']=='sent'
    user = bot.get_user(int(case['actor_id'])) or await bot.fetch_user(int(case['actor_id']))
    try:
        if initial:
            message = await user.send(view=card(case,config,dm=True),allowed_mentions=discord.AllowedMentions.none(),nonce='ehdm:'+case['id'][:18])
            await store.delivery(case['id'],dm_state='sent',dm_id=str(message.id),dm_revision=case['revision'])
        else:
            channel=await user.create_dm()
            await channel.get_partial_message(int(case['dm_id'])).edit(view=card(case,config,dm=True),allowed_mentions=discord.AllowedMentions.none())
            await store.delivery(case['id'],dm_revision=case['revision'])
        return True
    except discord.NotFound:
        if initial:raise
        await store.delivery(case['id'],dm_state='deleted',dm_revision=case['revision'])
        return False
    except discord.Forbidden as error:
        if error.code!=50007:raise
        await store.delivery(case['id'],dm_state='closed')
        return False


async def confirm_submission(bot, case):
    # Edit the original DM even when the modal came from the ephemeral ban
    # duration picker. The durable revision also survives failed edits/restarts.
    if not case['dm_id']:return False
    try:
        async with asyncio.timeout(8), _delivery_lock:
            fresh=await store.get(case['id'])
            return await notify(bot,fresh,await store.settings(int(fresh['guild_id'])))
    except (discord.HTTPException,TimeoutError):
        await store.delivery(case['id'],retry_at=0,delivery_error='dm_update_pending')
        return False


async def deliver(bot, gid):
    # RP maintenance serializes deliveries. Lock also protects manual calls.
    if _delivery_lock.locked(): return
    async with _delivery_lock:
        config = await store.settings(gid)
        if not config['enabled'] or not await active(gid): return
        guild = bot.get_guild(gid)
        if not guild: return
        for case in await store.pending(gid):
            case=await actor_name(bot,case)
            errors=[];delay=15
            # A missing/forbidden panel channel must not suppress the author's
            # independent DM. Successful steps are persisted separately.
            for step in (lambda:publish(guild,case),lambda:notify(bot,case,config)):
                try: await step()
                except discord.HTTPException as error:
                    errors.append('discord_'+str(error.status))
                    delay=max(delay,60,min(3600,float(getattr(error,'retry_after',0) or 0)))
                except ValueError:
                    errors.append('channel_missing');delay=max(delay,300)
            fresh=await store.get(case['id'])
            if fresh['dm_state']=='closed':errors.append('dm_closed')
            elif fresh['dm_state']=='deleted':errors.append('dm_deleted')
            await store.delivery(case['id'],retry_at=time.time()+delay,delivery_error=', '.join(errors))
            if errors:LOG.warning('Case delivery: guild=%s case=%s code=%s',gid,case['id'],','.join(errors))


async def actor_name(bot,case):
    cached=getattr(bot,'get_user',None);fetch=getattr(bot,'fetch_user',None)
    user=cached(int(case['actor_id'])) if callable(cached) else None
    if user is None and callable(fetch):
        try:
            async with asyncio.timeout(3):user=await fetch(int(case['actor_id']))
        except (discord.HTTPException,TimeoutError):return case
    name=getattr(user,'name',None)
    if isinstance(name,str) and name and name!=case.get('actor_discord_name'):
        async with rp_store.connection() as db:
            await db.execute('UPDATE case_menu_cases SET actor_discord_name=? WHERE id=?',(name,case['id']));await db.commit()
        case={**case,'actor_discord_name':name}
    return case


async def tick(bot):
    # Query the durable outbox instead of rotating across every configured RP
    # guild: a newly imported case should not wait minutes for its server.
    async with rp_store.connection() as db:
        rows = await (await db.execute('''SELECT guild_id FROM case_menu_cases
            WHERE retry_at<=? AND (panel_revision<revision OR dm_state='pending' OR (dm_state='sent' AND dm_id IS NOT NULL AND dm_revision<revision))
            GROUP BY guild_id ORDER BY min(retry_at),min(occurred_at) LIMIT 20''',(time.time(),))).fetchall()
    from utils.custom_bots import owns
    for row in rows:
        gid = int(row['guild_id'])
        if owns(gid,getattr(bot.user,'id',None)) and bot.get_guild(gid):
            async with asyncio.timeout(20): await deliver(bot,gid)
            # Suspended servers must not starve eligible servers behind them.
            async with rp_store.connection() as db:
                await db.execute('UPDATE case_menu_cases SET retry_at=? WHERE guild_id=? AND retry_at<=?', (time.time()+15,str(gid),time.time()))
                await db.commit()
            break
