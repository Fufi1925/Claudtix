"""Compact neutral ticket cards; configurable panel copy/media stay intact."""
import re
import discord
from utils.application_emojis import load_collection
from utils.panels import Panel as BasePanel, container as base_container
from utils import guild_locale

GRAY=0x737373


def icon(name='info'):
    key={'info':'neutral_info','member':'neutral_member','clock':'neutral_clock',
        'check':'neutral_check','web':'neutral_website','calendar':'neutral_calendar',
        'stats':'neutral_statistics'}.get(name,'neutral_info')
    return load_collection().get(key) or {'check':'✓','member':'•','clock':'◷'}.get(name,'•')


def tr(gid,de,en):
    return de if guild_locale.language(gid)=='de' else en


def safe(value):
    return discord.utils.escape_mentions(discord.utils.escape_markdown(str(value)))


class Panel(BasePanel):
    def __init__(self,title,*sections,guild_id=None,**kwargs):
        if title and not re.search(r'<a?:\w+:\d+>',title):title=f'{icon()} {title}'
        kwargs.setdefault('accent',GRAY)
        super().__init__(title,*sections,**kwargs)
        if guild_id is not None:self._cloudtix_guild_id=int(guild_id)


def container(*items,accent_color=GRAY):
    return base_container(*items,accent_color=accent_color)


def notice(text,*,guild_id=None):
    return Panel('Ticket',text,guild_id=guild_id)


def closed_card(guild_id,ticket,closer,category,controls):
    return Panel(tr(guild_id,'Ticket geschlossen','Ticket closed'),
        tr(guild_id,'Die Anfrage ist archiviert. Du kannst sie wieder öffnen oder den Kanal endgültig löschen.',
            'The request is archived. Reopen it or permanently delete the channel.'),
        f"{icon('member')} **{tr(guild_id,'Erstellt von','Creator')}:** <@{ticket['creator_id']}>\n"
        f"{icon('check')} **{tr(guild_id,'Geschlossen von','Closed by')}:** {closer.mention}\n"
        f"{icon('info')} **{tr(guild_id,'Kategorie','Category')}:** {safe(category)}",
        buttons=list(controls.children),guild_id=guild_id)


def transcript_card(guild_name,channel_name,number,link,*,guild_id=None,language='en'):
    t=lambda de,en:de if language=='de' else en
    view=Panel(t('Dein Ticket-Transkript','Your ticket transcript'),
        f"{icon('member')} **Server:** {safe(guild_name)}\n"
        f"{icon('info')} **Ticket:** {safe(channel_name)} · `{safe(number or channel_name)}`\n"
        f"{icon('clock')} "+t('90 Tage verfügbar · Anmeldung mit Discord erforderlich.','Available for 90 days · Discord sign-in required.'),
        buttons=[discord.ui.Button(label=t('Transkript öffnen','Open transcript'),emoji=icon('web'),style=discord.ButtonStyle.link,url=link)],guild_id=guild_id)
    view._university_dm_custom_copy=True
    return view
