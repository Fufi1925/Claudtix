"""Components V2 music receipts. No provider lookup is needed on a click."""
from urllib.parse import quote_plus, urlsplit

import logging
import re
import discord
from discord.ui import MediaGallery, ActionRow, Button, LayoutView, Section, Separator, TextDisplay, Thumbnail
from utils import emoji, guild_locale
from utils.cv2 import build_container

# Action-specific application artwork, German and English headings.
ACTIONS = {
    'pause': ('player_pause','Pausiert','Paused'),
    'resume': ('player_play','Wiedergabe fortgesetzt','Resumed'),
    'play': ('player_play','Wiedergabe gestartet','Now playing'),
    'skip': ('player_skip','Titel übersprungen','Track skipped'),
    'stop': ('player_stop','Wiedergabe beendet','Playback stopped'),
    'loop': ('player_repeat','Wiederholung','Repeat'),
    'autoplay': ('player_autoplay','Autoplay','Autoplay'),
    'previous': ('player_previous','Vorheriger Titel','Previous track'),
    'shuffle': ('player_shuffle','Warteschlange gemischt','Queue shuffled'),
    'rewind': ('player_rewind','Zurückgespult','Rewound'),
    'forward': ('player_forward','Vorgespult','Fast-forwarded'),
    'replay': ('player_replay','Titel neu gestartet','Track restarted'),
    'like': ('neutral_like','Gefällt mir','Like'),
    'dislike': ('neutral_dislike','Gefällt mir nicht','Dislike'),
    'save': ('neutral_bookmark','Merken','Save'),
    'saved': ('neutral_book','Merkliste','Saved tracks'),
    'likes': ('help_heart','Deine Likes','Your likes'),
    'profile': ('neutral_profile','KI-Musikprofil','AI music profile'),
    'suggest': ('neutral_ai','Für dich','For you'),
    'radio': ('neutral_headphone','KI-Autoplay','AI autoplay'),
    'louder': ('neutral_plus','Lauter','Volume up'),
    'quieter': ('neutral_minus','Leiser','Volume down'),
    'queue': ('neutral_rules','Warteschlange','Queue'),
    'next': ('neutral_next','Als Nächstes','Up next'),
    'remaining': ('neutral_timer','Restzeit','Time left'),
    'artist': ('player_artist','Künstler','Artist'),
    'title': ('player_track','Titel','Track'),
    'again': ('neutral_plus','Einreihen','Add to queue'),
    'history': ('neutral_audit','Zuletzt gespielt','Recently played'),
    'position': ('player_duration','Position','Position'),
    'error': ('neutral_warning_high','Aktion nicht verfügbar','Action unavailable'),
    'wait': ('neutral_clock','Kurz warten','Please wait'),
    'search': ('neutral_search','Musiksuche','Music search'),
    'voice': ('neutral_mic','Sprachkanal','Voice channel'),
    'access': ('neutral_lock','Zugriff','Access'),
    'delete': ('neutral_delete','Musikprofil gelöscht','Music profile deleted'),
    'enabled': ('neutral_check','Musikprofil aktiviert','Music profile enabled'),
    'link': ('neutral_external_link','Song öffnen','Open song'),
}
ACTIONS.update(back30=ACTIONS['rewind'], ahead30=ACTIONS['forward'],user=('player_user','Mitglied','Member'))
LEGACY = {key: value[0] for key,value in ACTIONS.items() if value[0].startswith('player_')}
ACTIONS = {key:('sound_'+key,de,en) for key,(_,de,en) in ACTIONS.items()}


def icon(action):
    for key in (ACTIONS[action][0], LEGACY.get(action)):
        value = emoji.EMOJIS.get(key,'')
        if value.startswith(('<:', '<a:')):
            return value
    return '▫️'


def switch_status(interaction, enabled):
    de = guild_locale.language(interaction.guild_id) == 'de'
    status = ('An' if de else 'On') if enabled else ('Aus' if de else 'Off')
    return f"**{status}** · {icon('user')} {discord.utils.escape_markdown(interaction.user.display_name)}"


def safe_url(value, *, media=False):
    if not isinstance(value,str) or len(value)>512 or any(c.isspace() for c in value):
        return None
    try:
        url=urlsplit(value)
        if url.scheme!='https' or not url.hostname or url.username or url.password or url.port not in (443,None):
            return None
    except ValueError:
        return None
    if media:
        return value
    hosts=('youtube.com','youtu.be','soundcloud.com','spotify.com','bandcamp.com','music.apple.com','deezer.com','jiosaavn.com','vimeo.com')
    if any(url.hostname==host or url.hostname.endswith('.'+host) for host in hosts):
        return value
    return None


def youtube_id(track):
    from utils.music_search import youtube_video_id
    if isinstance(track,str):
        return None
    identifier = getattr(track,'identifier',None)
    if str(getattr(track,'source','')).lower() in ('youtube','youtubemusic') and isinstance(identifier,str) and re.fullmatch(r'[\w-]{11}',identifier,re.ASCII):
        return identifier
    return youtube_video_id(str(getattr(track,'uri','')))


def song_link(track, *, compact=False, video=None):
    """Only make direct links for verified-format YouTube IDs. Never guess one."""
    plain = isinstance(track,str)
    title = track if plain else str(getattr(track,'title','') or '–')
    artist = '' if plain else str(getattr(track,'author','') or '')
    display = ' '.join(title.split())
    if compact and artist:
        display = f"{artist} – {display}"
    display = re.sub(r'<a?:\w+:\d+>', '', display)
    display = discord.utils.escape_mentions(discord.utils.escape_markdown(display[:80 if compact else 170]))
    display = display.replace('[','［').replace(']','］').replace('<','‹').replace('>','›')
    identifier = video or youtube_id(track)
    if identifier and re.fullmatch(r'[a-zA-Z0-9_-]{11}',identifier):
        url = 'https://music.youtube.com/watch?v='+identifier
    else:
        query=' '.join((artist+' '+title).split())[:90]
        url='https://music.youtube.com/search?q='+quote_plus(query)
    return f"[{display or 'YouTube Music'}]({url})"


def song_list(tracks, links=None):
    rows=[]
    for n,track in enumerate(tracks[:10],1):
        video = links.get(track) if links else None
        row=f"`{n}.` {song_link(track,compact=True,video=video)}"
        if len('\n'.join(rows+[row]))>1650:
            break
        rows.append(row)
    return '\n'.join(rows)


class MusicView(LayoutView):
    async def on_error(self, interaction, error, item):
        logging.getLogger("cloudtix.music").warning("Music action failed (%s)",type(error).__name__)
        await send(interaction, "error", "Bitte versuche es erneut." if guild_locale.language(interaction.guild_id)=="de"
                   else "Please try again.", initial=not interaction.response.is_done())


def card(action, guild_id, detail='', track=None):
    de=guild_locale.language(guild_id)=='de'
    def label(key):
        return ACTIONS[key][1 if de else 2]
    items=[TextDisplay(f"## {icon(action)} {label(action)}")]
    if detail:
        items.append(TextDisplay(str(detail)[:1750]))
    if track is not None:
        title=discord.utils.escape_markdown(str(getattr(track,'title','') or '–')[:170])
        author=discord.utils.escape_markdown(str(getattr(track,'author','') or '–')[:110])
        length=int(getattr(track,'length',0) or 0)//1000
        duration=f"{length//60}:{length%60:02d}" if length else 'LIVE'
        source=str(getattr(track,'source','') or '')[:35]
        info=[f"{icon('title')} {song_link(track)}",f"{icon('artist')} {author}"]
        if action=='artist':
            info.reverse()
        info[0]='**'+info[0]+'**'
        info.append(f"{icon('position')} `{duration}`"+(' · '+discord.utils.escape_markdown(source) if source else ''))
        album=getattr(getattr(track,'album',None),'name',None)
        if isinstance(album,str) and album:
            info.append(f"{icon('saved')} {discord.utils.escape_markdown(album[:120])}")
        body=TextDisplay('\n'.join(info))
        art=safe_url(getattr(track,'artwork',None),media=True)
        items.append(Separator())
        if art and action in ('title','artist'):
            portrait=safe_url(getattr(getattr(track,'artist',None),'artwork',None),media=True)
            items.append(Section(body,accessory=Thumbnail(media=portrait)) if action=='artist' and portrait and portrait!=art else body)
            gallery=MediaGallery()
            gallery.add_item(media=art,description=f"{title} · {author}")
            items.append(gallery)
        else:
            items.append(Section(body,accessory=Thumbnail(media=art)) if art else body)
        uri=safe_url(getattr(track,'uri',None))
        artist_url=safe_url(getattr(getattr(track,'artist',None),'url',None))
        search='https://music.youtube.com/search?q='
        links=[Button(style=discord.ButtonStyle.link,emoji=icon('link'),
                  label=label('link') if uri else ('Song suchen' if de else 'Find song'),
                  url=uri or search+quote_plus(f"{author} {title}"[:40]))]
        if action in ('artist','title','play','previous') and author!='–':
            links.append(Button(style=discord.ButtonStyle.link,emoji=icon('artist'),
                label=label('artist') if artist_url else ('Künstler suchen' if de else 'Find artist'),
                url=artist_url or search+quote_plus(str(track.author)[:40])))
        items.append(ActionRow(*links))
    view=MusicView(timeout=None)
    view.add_item(build_container(*items))
    return view


async def send(interaction, action, detail='', *, track=None, ephemeral=True, initial=False):
    method=interaction.response.send_message if initial else interaction.followup.send
    await method(view=card(action,interaction.guild_id,detail,track),ephemeral=ephemeral,
                 allowed_mentions=discord.AllowedMentions.none())
