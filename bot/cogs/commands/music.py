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

import os
import random
import discord
from utils import guild_locale, music_cards as cards
from utils import lavalink_config, spotify_public, spotify_catalogue, music_search
from utils.lavalink_runtime import LavalinkRuntime, ManagedVoicePlayer
from functools import partial
from utils.emoji import FORWARD, HANDSHAKE, ICONLOAD, ICONS_MUSIC, ICONS_PAUSE, ICONS_WARNING_ALT1, MUSICSTOP_ICONS, MUSIC_ALT1, MUTE, REWIND, REWIND_ALT1, SHUFFLE, SKIP, STAR, TICK, WARNING, ZMUSICPAUSE, ZPLUS, ZUNMUTE
from discord.ext import commands, tasks
import datetime
from discord.ui import Button, View, LayoutView, TextDisplay, Separator, Container, ActionRow
import wavelink
from wavelink.enums import TrackSource
from utils import Paginator, DescriptionEmbedPaginator
from core import Cog, universitybot, Context
from PIL import Image, ImageDraw, ImageFont, ImageOps
import io
import aiohttp
import logging
from typing import cast
import asyncio
import time
import math
import threading
from utils.Tools import *
from utils.cv2 import CV2, build_container, CV2Embed
from utils.bootstrap import quieten_libraries
VOICE_MUSIC_EMOJI = "<a:music:1530375370006593779>"
track_histories = {}


def music_history_key(guild_id, client):
    namespace = getattr(client, "music_node_namespace", "")
    return (namespace, guild_id) if namespace else guild_id
import re
from utils.config import *




class PlatformSelectView(cards.MusicView):
    def __init__(self, ctx, query):
        super().__init__(timeout=60)
        self.ctx = ctx
        self.query = query

        platforms = [
            ("YouTube", "ytsearch", discord.ButtonStyle.secondary),
            ("JioSaavn", "jssearch", discord.ButtonStyle.secondary),
            ("SoundCloud", "scsearch", discord.ButtonStyle.grey),
        ]
        buttons = []
        for name, source, style in platforms:
            btn = Button(label=name, style=style, emoji=cards.icon("search"))
            btn.callback = self.create_callback(source)
            buttons.append(btn)

        container = build_container(
            TextDisplay(f"{cards.icon('search')} **Select a platform to search from:**"),
            Separator(visible=True),
            TextDisplay("Click a button below to choose."),
            Separator(visible=True),
            ActionRow(*buttons),
        )
        self.add_item(container)

    def create_callback(self, source):
        async def callback(interaction: discord.Interaction):
            if interaction.user != self.ctx.author:
                await cards.send(interaction,"access","Only the command author can select a platform.",initial=True)
                return
            await cards.send(interaction,"search",f"Searching...",initial=True)
            await self.perform_search(source)
            await interaction.message.delete()
        return callback

    async def perform_search(self, source):
        player = self.ctx.voice_client
        try:
            results = await music_search.search(self.query, source=source, node=getattr(player, 'node', None))
        except Exception as error:
            return await self.ctx.send(view=cards.card("error",self.ctx.guild.id,self.ctx.cog._search_failure(error, self.ctx.guild.id)))
        if not results:
            return await self.ctx.send(view=cards.card("search",self.ctx.guild.id,"No results found."))

        top_results = results[:5]
        await self.ctx.send(view=SearchResultView(self.ctx, top_results, self.query, source))

    

class SearchResultView(cards.MusicView):
    def __init__(self, ctx, results, query="", source=""):
        super().__init__(timeout=60)
        self.ctx = ctx
        self.results = results

        lines = [f"{cards.icon('search')} **Top 5 Results for '{query}'**", ""]
        for i, track in enumerate(results, start=1):
            dur = f"{track.length // 1000 // 60}:{track.length // 1000 % 60:02d}"
            lines.append(f"`{i}.` **{cards.song_link(track)}** • `{dur}`")

        buttons = []
        for i in range(min(5, len(results))):
            btn = Button(label=str(i + 1), style=discord.ButtonStyle.secondary, emoji=cards.icon("play"))
            btn.callback = self.create_callback(i)
            buttons.append(btn)

        container = build_container(
            TextDisplay("\n".join(lines)),
            Separator(visible=True),
            ActionRow(*buttons),
        )
        self.add_item(container)

    def create_callback(self, index):
        async def callback(interaction: discord.Interaction):
            if interaction.user != self.ctx.author:
                await cards.send(interaction,"access","Only the command author can select a track.",initial=True)
                return

            track = self.results[index]
            if not getattr(self.ctx.author, 'voice', None):
                await cards.send(interaction,"voice","Join a voice channel first.",initial=True)
                return

            # The node can drop between the search and the click. Same
            # reason as in play_source: connect() raises before we could
            # catch it, so it is checked first -- and answered on the
            # interaction, or the button just spins.
            if not self.ctx.voice_client and not Music.music_ready():
                await cards.send(interaction,"error",lavalink_config.user_message(interaction.guild_id),initial=True)
                return

            if self.ctx.voice_client is not None and not isinstance(self.ctx.voice_client, wavelink.Player):
                return await cards.send(interaction,"error","Der Bot betreut gerade den Support-Warteraum.",initial=True)
            existing = self.ctx.voice_client
            if existing is not None and existing.channel.id != self.ctx.author.voice.channel.id:
                return await cards.send(interaction,"voice","Join the same voice channel as the player.",initial=True)
            await interaction.response.defer()
            if not await self.ctx.cog._song_request(interaction=interaction):
                return
            vc, problem = await self.ctx.cog._connect_to(self.ctx.author.voice.channel, move=False)
            if vc is None:
                await cards.send(interaction,"error",problem)
                return
            vc.ctx = self.ctx
            async with self.ctx.cog._queue_lock(vc):
                if not await self.ctx.cog._queue_add(vc, track):
                    await cards.send(interaction,"error","The music queue is full.")
                    return
                if not vc.playing:
                    if await self.ctx.cog._play_track(vc, await vc.queue.get_wait(), self.ctx):
                        await cards.send(interaction,"play",track=track,ephemeral=False)
                    else:
                        await cards.send(interaction,"error","Playback could not start.")
                else:
                    await cards.send(interaction,"again","Added to queue.",track=track,ephemeral=False)

        return callback


class MusicControlView(cards.MusicView):
    def __init__(self, player, ctx, track=None, autoplay=False):
        super().__init__(timeout=None)
        self.player = player
        self.ctx = ctx
        self._cloudtix_guild_id = getattr(getattr(player, "guild", None), "id", None)
        self._build_ui(track, autoplay)

    def _build_ui(self, track=None, autoplay=False):
        from discord.ui import Section, Thumbnail, TextDisplay

        items = []
        language = guild_locale.language(getattr(getattr(self.ctx, "guild", None), "id", None))
        def label(de, en):
            return de if language == "de" else en

        if track:
            sec = track.length // 1000
            duration = f"{sec // 60:02d}:{sec % 60:02d}"
            
            requester = self.ctx.author.display_name
            if autoplay: requester += " (Autoplay)"

            title_text = f"{cards.icon('title')} **Now Playing · {cards.song_link(track)}**"
            items.append(TextDisplay(title_text))

            bullet_text = (
                f"• {cards.icon('artist')} **Author:** `{track.author}`\n"
                f"• {cards.icon('position')} **Duration:** `{duration}`\n"
                f"• {cards.icon('user')} **Requester:** {requester}"
            )

            if getattr(track, 'artwork', None):
                accessory = Thumbnail(media=track.artwork)
                items.append(Section(TextDisplay(bullet_text), accessory=accessory))
            else:
                items.append(TextDisplay(bullet_text))

        # Dedicated application emojis: do not reuse unrelated global aliases.
        paused = bool(getattr(self.player, "paused", False))
        btn_pause = Button(emoji=cards.icon('resume') if paused else cards.icon('pause'),
                           label=label("Fortsetzen", "Resume") if paused else "Pause", style=discord.ButtonStyle.secondary)
        btn_skip = Button(emoji=cards.icon('skip'), label=label("Überspringen", "Skip"), style=discord.ButtonStyle.secondary)
        btn_stop = Button(emoji=cards.icon('stop'), label=label("Stopp", "Stop"), style=discord.ButtonStyle.secondary)
        btn_loop = Button(emoji=cards.icon('loop'), label=label("Schleife", "Loop"), style=discord.ButtonStyle.secondary)
        btn_autoplay = Button(emoji=cards.icon('autoplay'), label="Autoplay", style=discord.ButtonStyle.secondary)

        # Row 2 buttons (Remaining controls)
        btn_prev = Button(emoji=cards.icon('previous'), label=label("Zurück", "Previous"), style=discord.ButtonStyle.secondary)
        btn_shuffle = Button(emoji=cards.icon('shuffle'), label=label("Zufällig", "Shuffle"), style=discord.ButtonStyle.secondary)
        btn_rewind = Button(emoji=cards.icon('rewind'), label="−10 s", style=discord.ButtonStyle.secondary)
        btn_forward = Button(emoji=cards.icon('forward'), label="+10 s", style=discord.ButtonStyle.secondary)
        btn_replay = Button(emoji=cards.icon('replay'), label=label("Neustart", "Restart"), style=discord.ButtonStyle.secondary)

        btn_pause.callback = self._cb_pause
        btn_skip.callback = self._cb_skip
        btn_stop.callback = self._cb_stop
        btn_loop.callback = self._cb_loop
        btn_autoplay.callback = self._cb_autoplay

        btn_prev.callback = self._cb_previous
        btn_shuffle.callback = self._cb_shuffle
        btn_rewind.callback = self._cb_rewind
        btn_forward.callback = self._cb_forward
        btn_replay.callback = self._cb_replay

        from utils.music_studio import STANDARD, EXTRA
        config = getattr(self.player, '_studio_settings', {})
        if config.get('progress') and track and track.length and not getattr(track,'is_stream',False):
            pos = min(track.length,max(0,int(self.player.position)))
            filled = round(pos/track.length*18)
            items.append(TextDisplay(f"`{pos//60000}:{pos//1000%60:02d} {'━'*filled}●{'─'*(18-filled)} {duration}`"))
        buttons = dict(zip(STANDARD,[btn_pause,btn_skip,btn_stop,btn_loop,btn_autoplay,
                                     btn_prev,btn_shuffle,btn_rewind,btn_forward,btn_replay]))
        names = ['Like','Dislike','Merken','Merkliste','Likes','Musikprofil','Vorschläge','KI-Autoplay',
                 '+5 %','−5 %','−30 s','+30 s','Warteschlange','Danach','Restzeit','Künstler','Titel',
                 'Einreihen','Verlauf','Position']
        layout = config.get('panel') or STANDARD
        for key,name in zip(EXTRA,names):
            if key in layout:
                button = Button(label=name,emoji=cards.icon(key),style=discord.ButtonStyle.secondary)
                button.callback = partial(self._studio,key)
                buttons[key] = button
        for index in range(0,len(layout),5):
            items.append(ActionRow(*(buttons[key] for key in layout[index:index+5])))

        container = build_container(*items)
        self.add_item(container)

    async def interaction_check(self, interaction: discord.Interaction) -> bool:
        if self.ctx.voice_client is not self.player or not self.player.playing:
            await cards.send(interaction,"error","I'm not currently playing this anymore.",initial=True)
            return False
        if interaction.user in self.ctx.voice_client.channel.members:
            return True
        await cards.send(interaction,"access","Only members in the same voice channel can control the player.",initial=True)
        return False

    async def _studio(self, action, interaction):
        from utils import music_studio as studio
        await interaction.response.defer(ephemeral=True, thinking=True)
        player = self.player
        track = player.current
        uid, gid = interaction.user.id, interaction.guild_id

        async def reply(text, view=None, *, kind=None):
            await interaction.followup.send(view=view or cards.card(kind or action,gid,text,track if action not in ("saved","likes","history","queue","next","suggest") else None),
                ephemeral=True, allowed_mentions=discord.AllowedMentions.none())

        if not track:
            return await reply("Gerade läuft kein Titel.",kind="error")
        try:
            song = studio.title(track)
            if action in ('like','dislike','save','saved','likes','profile','radio','suggest'):
                db = await studio.database()
                data = await studio.profile(db,gid,uid)
                if action in ('like','dislike','save'):
                    if song in data[action]:
                        await studio.forget(db,gid,uid,action,song)
                        return await reply("Eintrag entfernt.")
                    await studio.remember(db,gid,uid,action,song,video=cards.youtube_id(track))
                    return await reply("In deiner Merkliste gespeichert." if action == "save" else "Deine Bewertung wurde gespeichert.")
                if action in ('saved','likes'):
                    entries = data['save' if action == 'saved' else 'like']
                    return await reply(cards.song_list(entries,data.get("videos")) or "Deine Liste ist noch leer.")
                if action == 'radio' and getattr(player,'_studio_radio',None) == uid:
                    player._studio_radio = None
                    return await reply("KI-Autoplay ist aus.")
                enabled = data['enabled']
                if action == 'profile' or not enabled:
                    view = cards.card("profile",gid,
                        f"{len(data['like'])} Likes · {len(data['dislike'])} Dislikes · {len(data['listen'])} zuletzt gehört\n\n"
                        "Für Vorschläge sendet CloudTIX Titel und Künstler deiner Bewertungen und deiner Radio-Sitzung an Groq. "
                        "Während KI-Autoplay läuft, speichern wir bis zu 20 gehörte Titel. Löschen entfernt auch Bewertungen und Merkliste.")
                    view.timeout = 120
                    row = ActionRow()
                    if not enabled and player._studio_settings.get('ai_music'):
                        consent = Button(label="KI aktivieren",emoji=cards.icon('autoplay'))
                        async def opt_in(i):
                            if i.user.id != uid: return
                            await i.response.defer()
                            await studio.remember(db,gid,uid,'enabled','yes')
                            await i.edit_original_response(view=cards.card("enabled",gid, "Like Titel und wähle Vorschläge oder KI-Autoplay."))
                        consent.callback = opt_in
                        row.add_item(consent)
                    clear = Button(label="Profil und Listen löschen",emoji=cards.icon("delete"),style=discord.ButtonStyle.secondary)
                    async def erase(i):
                        if i.user.id != uid: return
                        await i.response.defer()
                        if getattr(player,'_studio_radio',None) == uid:
                            player._studio_radio = None
                        await studio.erase(db,gid,uid)
                        await i.edit_original_response(view=cards.card("delete",gid))
                    clear.callback = erase
                    row.add_item(clear)
                    view.children[0].add_item(row)
                    return await reply("", view)
                if not player._studio_settings.get('ai_music'):
                    return await reply("KI-Musikprofile sind auf diesem Server deaktiviert.")
                if action == 'radio':
                    player.autoplay = wavelink.AutoPlayMode.disabled
                    player._studio_radio = uid
                    return await reply("KI-Autoplay ist an. Nach der Warteschlange folgen persönliche Empfehlungen. Erneut drücken zum Beenden.")
                if not data['like'] and not data['listen']:
                    return await reply("Like zuerst einen Titel.")
                if time.monotonic() < getattr(player,'_studio_next_request',0):
                    return await reply("Warte kurz, bevor du weitere Vorschläge anforderst.")
                player._studio_next_request = time.monotonic()+20
                taste, songs = await studio.recommend(data)
                return await reply("\n".join([taste, cards.song_list(songs)]).strip() or "Keine neuen Vorschläge.")
            if action in ('louder','quieter'):
                await player.set_volume(max(0,min(100,player.volume+(5 if action=='louder' else -5))))
                return await reply(f"Lautstärke · {player.volume} %")
            if action in ('back30','ahead30'):
                if track.is_stream: return await reply("Live-Streams lassen sich nicht spulen.")
                await player.seek(max(0,min(track.length-1,player.position+(30000 if action=='ahead30' else -30000))))
                return await reply("Position geändert.")
            if action == 'again':
                if not await self.ctx.cog._queue_add(player,track):
                    return await reply("Die Warteschlange ist voll.",kind="error")
                return await reply("Zur Warteschlange hinzugefügt.")
            if action in ('queue','next','history'):
                entries = track_histories.get(music_history_key(gid,interaction.client),[]) if action=='history' else player.queue
                tracks = list(entries)
                if action == 'next' and tracks:
                    return await reply("",cards.card("next",gid,track=tracks[0]))
                return await reply(cards.song_list(tracks) or "Noch keine Titel.")
            if action in ('artist','title'):
                return await reply("")
            seconds = max(0,(track.length-player.position if action=='remaining' else player.position)//1000)
            await reply(f"{seconds//60}:{seconds%60:02d}")
        except Exception as exc:
            logging.getLogger('cloudtix.music').warning('studio action=%s error=%s',action,type(exc).__name__)
            await reply("Diese Aktion ist gerade nicht verfügbar. Versuche es später erneut.",kind="error")

    async def _cb_autoplay(self, interaction):
        await interaction.response.defer()
        self.player._studio_radio = None
        self.player.autoplay = (
            wavelink.AutoPlayMode.enabled if self.player.autoplay != wavelink.AutoPlayMode.enabled else wavelink.AutoPlayMode.disabled
        )
        await cards.send(interaction,"autoplay",cards.switch_status(interaction,self.player.autoplay == wavelink.AutoPlayMode.enabled),track=getattr(self.player,"current",None),ephemeral=False)

    async def _cb_previous(self, interaction):
        await interaction.response.defer()
        guild_id = music_history_key(interaction.guild.id, self.ctx.cog.client)
        if guild_id in track_histories and len(track_histories[guild_id]) > 1:
            if not await self.ctx.cog._song_request(interaction=interaction):
                return
            track_histories[guild_id].pop()
            previous_track = track_histories[guild_id][-1]
            async with self.ctx.cog._queue_lock(self.player):
                if not await self.ctx.cog._play_track(self.player, previous_track, self.ctx):
                    return await cards.send(interaction,"error","Playback could not start.")
            await cards.send(interaction,"previous","",track=previous_track,ephemeral=False)
        else:
            await cards.send(interaction,"error","No previous track available.",track=None,ephemeral=True)

    async def _cb_pause(self, interaction):
        await interaction.response.defer()
        paused = not self.player.paused
        await self.player.pause(paused)
        await self.ctx.cog.refresh_player(self.player)
        await cards.send(interaction,"pause" if paused else "resume","",track=getattr(self.player,"current",None),ephemeral=True)

    async def _cb_skip(self, interaction):
        await interaction.response.defer()
        if not await self.ctx.cog._song_request(interaction=interaction):
            return
        await self.ctx.cog._set_voice_status(self.player, None)
        self.player._cloudtix_manual_skip = True
        skipped = getattr(self.player,"current",None)
        if self.player.autoplay == wavelink.AutoPlayMode.enabled:
            await self.player.stop()
            return await cards.send(interaction,"skip",f"{cards.icon('user')} {interaction.user.display_name}",track=skipped,ephemeral=False)
        if self.player and self.player.playing:
            await self.player.stop()
            await cards.send(interaction,"skip",f"{cards.icon('user')} {interaction.user.display_name}",track=skipped,ephemeral=False)
        else:
            await cards.send(interaction,"error","No song is playing.",track=None,ephemeral=True)

    async def _cb_loop(self, interaction):
        await interaction.response.defer()
        self.player.queue.mode = wavelink.QueueMode.loop if self.player.queue.mode != wavelink.QueueMode.loop else wavelink.QueueMode.normal
        await cards.send(interaction,"loop",cards.switch_status(interaction,self.player.queue.mode == wavelink.QueueMode.loop),track=getattr(self.player,"current",None),ephemeral=False)

    async def _cb_shuffle(self, interaction):
        await interaction.response.defer()
        if self.player.queue and not self.player.queue.is_empty:
            self.player.queue.shuffle()
            await cards.send(interaction,"shuffle",f"{cards.icon('user')} {interaction.user.display_name}",track=getattr(self.player,"current",None),ephemeral=False)
        else:
            await cards.send(interaction,"error","Queue is empty.",track=None,ephemeral=True)

    async def _cb_rewind(self, interaction):
        await interaction.response.defer()
        if self.player.playing:
            new_position = max(self.player.position - 10000, 0)
            await self.player.seek(new_position)
            await cards.send(interaction,"rewind","−10 s",track=getattr(self.player,"current",None),ephemeral=True)
        else:
            await cards.send(interaction,"error","No track is currently playing.",track=None,ephemeral=True)

    async def _cb_stop(self, interaction):
        await interaction.response.defer()
        if self.player:
            await self.ctx.cog._set_voice_status(self.player, None)
            self.player._cloudtix_queue_generation = getattr(self.player, '_cloudtix_queue_generation', 0) + 1
            self.ctx.cog._recovery_snapshots.pop(self.player.guild.id, None)
            self.player.queue.clear()
            await self.player.disconnect()
            await cards.send(interaction,"stop",f"{cards.icon('user')} {interaction.user.display_name}",track=None,ephemeral=False)
        else:
            await cards.send(interaction,"error","Not connected.",track=None,ephemeral=True)

    async def _cb_forward(self, interaction):
        await interaction.response.defer()
        if self.player.playing:
            new_position = min(self.player.position + 10000, self.player.current.length)
            if new_position >= self.player.current.length and not await self.ctx.cog._song_request(interaction=interaction):
                return
            await self.player.seek(new_position)
            await cards.send(interaction,"forward","+10 s",track=getattr(self.player,"current",None),ephemeral=True)
        else:
            await cards.send(interaction,"error","No track is currently playing.",track=None,ephemeral=True)

    async def _cb_replay(self, interaction):
        await interaction.response.defer()
        if self.player.playing:
            if not await self.ctx.cog._song_request(interaction=interaction):
                return
            await self.player.seek(0)
            await cards.send(interaction,"replay","0:00",track=getattr(self.player,"current",None),ephemeral=True)
        else:
            await cards.send(interaction,"error","No track is currently playing.",track=None,ephemeral=True)


class Music(commands.Cog):
    class RateLimited(Exception):
        """The Lavalink node turned the search away with a 429."""

    # Wie lange nach dem Betreten eines Sprachkanals nicht auf
    # Leerlauf geprueft wird.
    #
    # Zehn Sekunden klingt viel fuer einen Gateway-Frame, der
    # ueblicherweise in Millisekunden da ist. Der Wert ist trotzdem so
    # gewaehlt: falsch zu warten kostet nichts -- der Bot steht ein paar
    # Sekunden laenger in einem wirklich leeren Kanal. Falsch zu gehen
    # kostet den Befehl. Bei einer langsamen Verbindung oder einem
    # ausgelasteten Gateway sind zwei Sekunden zu knapp.
    JOIN_GRACE_SECONDS = 10

    def __init__(self, client: universitybot):
        self.client = client
        self.inactivity_timeout = 120
        self.player_inactivity = {}
        # Seit wann ein Server ohne Zuhoerer dasteht. Ersetzt die
        # frueheren schlafenden Timer, die sich stapelten.
        self._idle_since: dict[int, float] = {}
        # Einstellungen kurz puffern -- die Schleife laeuft alle 30s
        # ueber jeden Server.
        self._settings_cache: dict[int, tuple[float, dict]] = {}
        # Server, bei denen WIR wegen eines leeren Kanals pausiert
        # haben. Ein von Hand pausierter Bot soll beim naechsten
        # Beitritt nicht von selbst weiterspielen.
        self._paused_empty: set[int] = set()
        # Ein Schloss je Server.
        #
        # discord.py ruft jeden Listener mit `create_task` auf -- die
        # drei Behandler an `on_voice_state_update` laufen also
        # WIRKLICH gleichzeitig, nicht nacheinander (geprueft in
        # discord.Client._schedule_event).
        #
        # Beim Beitritt bedeutet das: `music_resume_on_join` will an
        # der alten Stelle weitermachen, `music_autostart` will die
        # Liste neu anwerfen. Ohne Schloss entscheidet, wer zuerst
        # fertig ist -- und das Ergebnis wechselt von Mal zu Mal.
        self._voice_locks: dict[int, asyncio.Lock] = {}
        # Laufende Nachlade-Aufgaben. asyncio haelt nur eine schwache
        # Referenz -- ohne diese Menge kann eine Aufgabe mitten im
        # Fuellen weggesammelt werden.
        self._fill_tasks: set = set()
        # Server, in denen ausdruecklich gestartet wurde, obwohl der
        # Kanal leer ist -- typisch fuer den Dashboard-Knopf: wer dort
        # klickt, sitzt selbst nicht im Sprachkanal.
        #
        # Ohne diesen Merker pausierten die Leerlauf-Waechter den Bot
        # binnen fuenf Sekunden wieder. Er stand im Kanal, das
        # Dashboard zeigte "spielt" (wavelink meldet `playing` auch
        # fuer einen pausierten Spieler), und es kam kein Ton.
        self._started_empty: set[int] = set()

        # Wann der Bot einen Sprachkanal betreten hat.
        #
        # Discord schickt den Voice-State des Nutzers erst kurz NACH
        # dem eigenen Verbinden. In dem Moment ist
        # ``guild._voice_states`` fuer diesen Kanal noch leer, der
        # Waechter haelt ihn fuer verwaist und trennt sofort wieder --
        # gemessen in repro/bug_play_leave.py. Fuer den Nutzer sah das
        # so aus: ">play" laesst den Bot kurz joinen, dann geht er
        # wieder, und zwar "nur manchmal". Genau dieses Manchmal ist
        # der Wettlauf mit dem Gateway-Frame.
        #
        # In den ersten Sekunden nach dem Betreten wird deshalb nicht
        # geprueft. Verlaesst danach wirklich jeder den Kanal, greift
        # der Waechter wie gehabt.
        self._joined_at: dict[int, float] = {}
        self._node_task: asyncio.Task | None = None
        self._inactivity_task: asyncio.Task | None = None
        self._runtime = LavalinkRuntime(self.client)
        self._lavalink_nodes = self._runtime.nodes
        self._lavalink_sessions = self._runtime.sessions
        self._spotify_queue_locks = {}
        self._queue_locks = {}
        self._recovery_tasks = {}
        self._recovery_snapshots = {}
        self._stats_warned = {}
        self._song_requests = {}
        self._song_request_lock = threading.Lock()
        self._panel_tasks = set()
        self._status_players = {}

    async def cog_check(self, ctx):
        if ctx.voice_client is not None and not isinstance(ctx.voice_client, wavelink.Player):
            raise commands.CheckFailure("Der Bot betreut gerade den Support-Warteraum. Beende diesen zuerst, bevor du Musik startest.")
        return True

    async def cog_load(self):
        # discord.py 2.x forbids accessing client.loop in Cog.__init__.
        # Starting background tasks here keeps the whole cogs extension from
        # failing to load, which previously broke commands such as >play.
        from utils.custom_bots import WORKER
        if WORKER:
            return  # A custom bot lists the commands, the main bot plays.
        self._node_task = asyncio.create_task(self.connect_nodes())
        self._inactivity_task = asyncio.create_task(self.monitor_inactivity())

    async def cog_unload(self):
        tasks = [task for task in (self._inactivity_task, *self._fill_tasks,
                                  *self._recovery_tasks.values(), *getattr(self, "_panel_tasks", ())) if task is not None]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await self._runtime.close()
        self._fill_tasks.clear()

    async def monitor_inactivity(self):
        await self.client.wait_until_ready()
        while not self.client.is_closed():
            for guild in list(self.client.guilds):
                try:
                    await self.check_inactivity(guild.id)
                except Exception:
                    # Ein Server mit kaputtem Zustand darf die Schleife
                    # nicht beenden -- sonst bleibt der Bot auf allen
                    # anderen Servern fuer immer sitzen.
                    pass
            # Alle fuenf Sekunden statt alle dreissig.
            #
            # Der Takt ist die Genauigkeit der Leerlaufzeit: bei 30s
            # konnte eine eingestellte Minute erst nach 90 Sekunden
            # greifen, weil dazwischen niemand nachsah. Nachgerechnet:
            # 45s eingestellt -> Bot ging nach 60s, 100s -> 120s.
            #
            # Fuenf Sekunden kosten fast nichts: die Schleife liest
            # gepufferte Einstellungen und zaehlt eine Liste durch.
            # Dafuer stimmt die eingestellte Zeit auf die Sekunde.
            await asyncio.sleep(5)

    def _voice_lock(self, guild_id: int) -> asyncio.Lock:
        """Das Schloss dieses Servers, bei Bedarf angelegt."""

        lock = self._voice_locks.get(guild_id)
        if lock is None:
            lock = asyncio.Lock()
            self._voice_locks[guild_id] = lock
        return lock

    def mark_joined(self, guild_id: int) -> None:
        """
        Merken, dass der Bot gerade einen Sprachkanal betreten hat.

        Muss nach JEDEM Verbinden aufgerufen werden. Eine Stelle, die
        es vergisst, holt sich den alten Fehler zurueck -- der Waechter
        prueft dann sofort und findet einen scheinbar leeren Kanal.
        """
        # Anlegen, falls __init__ nicht gelaufen ist: mehrere Tests
        # bauen den Cog ueber Music.__new__(Music).
        if getattr(self, "_joined_at", None) is None:
            self._joined_at = {}
        self._joined_at[guild_id] = time.monotonic()

    @staticmethod
    def _humans_in(channel) -> int:
        """Wie viele Menschen wirklich im Kanal sind.

        Nicht ``channel.members``: das ist eine berechnete Liste, die
        still ueber ``guild.get_member()`` filtert. Ist ein Mitglied
        nicht im Cache, fehlt es -- der Kanal wirkt leerer, als er
        ist, und der Bot geht mitten im Lied.

        ``guild._voice_states`` ist die Liste, die Discord selbst
        fuehrt. Sie kennt jede Person im Kanal, gecacht oder nicht.
        """

        guild = getattr(channel, "guild", None)
        if guild is None:
            return 0

        states = getattr(guild, "_voice_states", None)
        if states is None:
            # Aeltere discord.py oder eine Attrappe im Test: dann eben
            # die berechnete Liste, besser als gar nichts.
            return sum(
                1 for m in getattr(channel, "members", []) if not m.bot
            )

        count = 0
        for user_id, state in states.items():
            if getattr(state, "channel", None) is None:
                continue
            if state.channel.id != channel.id:
                continue
            member = guild.get_member(user_id)
            # Unbekannt heisst hier "nicht im Cache", nicht "Bot".
            # Als Mensch zaehlen ist die sichere Annahme: lieber
            # bleiben als jemanden mitten im Lied abschneiden.
            if member is None or not member.bot:
                count += 1
        return count

    async def check_inactivity(self, guild_id):
        """Geht der Bot, weil niemand mehr zuhoert?

        Hier lag ein Fehler, der Server mit mehreren Sprachkanaelen
        traf: geprueft wurde ``guild.voice_channels[0]`` -- der
        **erste** Kanal des Servers, nicht der, in dem der Bot sitzt.
        Stand dort zufaellig eine Person, trennte der Bot die
        Verbindung, obwohl nebenan zehn Leute Musik hoerten.

        Ausserdem startete die alte Fassung bei jedem Durchlauf einen
        neuen Timer. Nach zehn Minuten Leerlauf warteten zehn Timer
        parallel auf denselben Kanal.
        """

        guild = self.client.get_guild(guild_id)
        if not guild:
            return

        player = None
        for vc in self.client.voice_clients:
            if vc.guild.id == guild.id and isinstance(vc, wavelink.Player):
                player = vc
                break

        if player is None:
            self._idle_since.pop(guild_id, None)
            self._paused_empty.discard(guild_id)
            self._started_empty.discard(guild_id)
            return

        channel = getattr(player, "channel", None)
        if channel is None:
            self._idle_since.pop(guild_id, None)
            return

        # Schonfrist direkt nach dem Betreten.
        #
        # Der eigene Verbindungsaufbau ist frueher fertig als der
        # Voice-State-Frame fuer den Nutzer, der den Befehl gegeben
        # hat. Bis der eintrifft, meldet `_humans_in` null Zuhoerer,
        # obwohl jemand im Kanal sitzt -- und der Bot ginge sofort
        # wieder raus.
        # getattr statt direktem Zugriff: mehrere Tests bauen den Cog
        # ueber `Music.__new__(Music)` und umgehen damit `__init__` --
        # dann gibt es das Attribut nicht. Ein AttributeError hier
        # wuerde den Waechter fuer den ganzen Server anhalten.
        joined_at = getattr(self, "_joined_at", None)
        joined = joined_at.get(guild_id) if joined_at else None
        if joined is not None:
            if time.monotonic() - joined < self.JOIN_GRACE_SECONDS:
                # Auch die Leerlaufuhr zuruecksetzen: sie darf in
                # dieser Zeit nicht anfangen zu laufen.
                self._idle_since.pop(guild_id, None)
                return
            # Vorbei -- der Eintrag wird nicht mehr gebraucht.
            joined_at.pop(guild_id, None)

        # Dauerbetrieb: der Bot bleibt, egal ob jemand zuhoert.
        settings = await self._settings_for(guild_id)
        if settings.get("stay_forever"):
            self._idle_since.pop(guild_id, None)
            # Aber: war 24/7 vorher AUS und der Bot deshalb pausiert,
            # bliebe er es fuer immer -- dieser Ausstieg stand vor der
            # Stelle, die wieder anwirft. Also hier nachholen.
            if guild_id in self._paused_empty:
                self._paused_empty.discard(guild_id)
                try:
                    if getattr(player, "paused", False):
                        await player.pause(False)
                        await self.refresh_player(player)
                except Exception:
                    pass
            return

        # Der richtige Kanal, und Menschen statt Koepfe.
        if self._humans_in(channel) > 0:
            self._idle_since.pop(guild_id, None)
            # Jemand ist da -- die Ausnahme fuer den Dashboard-Start
            # wird nicht mehr gebraucht. Ab jetzt gelten wieder die
            # normalen Regeln.
            self._started_empty.discard(guild_id)
            # Jemand ist (wieder) da: weiterspielen, falls wir wegen
            # eines leeren Kanals pausiert hatten.
            #
            # Nur dann -- wer im Chat `>pause` gedrueckt hat, will
            # nicht, dass der Bot beim naechsten Beitritt von selbst
            # weiterspielt. Deshalb die Merkliste.
            if guild_id in self._paused_empty:
                self._paused_empty.discard(guild_id)
                try:
                    if getattr(player, "paused", False):
                        await player.pause(False)
                        await self.refresh_player(player)
                except Exception:
                    pass
            return

        # Ab hier ist niemand mehr da.
        #
        # Sofort anhalten, nicht erst beim Verlassen. Sonst laeuft die
        # Playlist in einen leeren Kanal weiter, und nach der Rueckkehr
        # ist man mitten im dritten Lied -- genau das war gemeldet.
        #
        # Pausieren statt stoppen: die Stelle bleibt erhalten, und beim
        # naechsten Beitritt geht es dort weiter.
        #
        # AUSSER es wurde ausdruecklich so gestartet. Wer im Dashboard
        # auf Play drueckt, sitzt selbst nicht im Kanal -- der ist beim
        # Start immer leer. Ohne diese Ausnahme pausierte der Waechter
        # den Bot nach fuenf Sekunden wieder, und der Weiter-Knopf war
        # wirkungslos: er wurde beim naechsten Durchlauf ueberstimmt.
        #
        # Die Leerlaufzeit laeuft trotzdem weiter -- kommt niemand,
        # geht der Bot wie gehabt.
        if guild_id in self._started_empty:
            pass
        elif guild_id not in self._paused_empty:
            try:
                if getattr(player, "playing", False) and not getattr(
                    player, "paused", False
                ):
                    await player.pause(True)
                    await self.refresh_player(player)
                    self._paused_empty.add(guild_id)
            except Exception:
                pass

        # Ab hier ist der Kanal leer. Statt eines schlafenden Timers
        # pro Durchlauf merken wir uns, seit wann -- das kann sich
        # nicht stapeln.
        now = time.monotonic()
        since = self._idle_since.get(guild_id)
        if since is None:
            self._idle_since[guild_id] = now
            return

        limit = int(settings.get("idle_seconds") or self.inactivity_timeout)
        if now - since < limit:
            return

        self._idle_since.pop(guild_id, None)
        self._paused_empty.discard(guild_id)
        self._started_empty.discard(guild_id)
        await self._leave_idle(guild, player, limit)

    async def _leave_idle(self, guild, player, limit: int):
        """Verbindung trennen und im Textkanal Bescheid sagen."""

        try:
            await self._set_voice_status(player, None)
            await player.disconnect(force=True)
        except Exception:
            return

        channel = getattr(getattr(player, "ctx", None), "channel", None)
        if channel is None:
            return

        minutes = max(1, limit // 60)
        try:
            support = Button(label='Support', emoji=cards.icon("voice"), style=discord.ButtonStyle.link, url='https://discord.gg/F3TedBAVZT')
            vote = Button(label='Vote', emoji=cards.icon("enabled"), style=discord.ButtonStyle.link, url='https://top.gg/bot//vote')
            view = LayoutView(timeout=None)
            container = build_container(
                TextDisplay("**Inactive Timeout**"),
                Separator(visible=True),
                TextDisplay(
                    "Der Bot hat den Sprachkanal verlassen — dort hat "
                    f"seit {minutes} Minute(n) niemand mehr zugehört.\n\n"
                    "Im Dashboard lässt sich unter *Musik* einstellen, "
                    "dass er dauerhaft bleibt."
                ),
                Separator(visible=True),
                ActionRow(support, vote),
                Separator(visible=True),
                TextDisplay(f"*Thanks for choosing {BRAND_NAME}!*"),
            )
            view.add_item(container)
            await channel.send(view=view)
        except Exception:
            pass

    async def _settings_for(self, guild_id: int) -> dict:
        """Die Musik-Einstellungen eines Servers, kurz gepuffert.

        `check_inactivity` laeuft alle 30 Sekunden ueber jeden Server.
        Ohne Puffer waeren das bei tausend Servern zweitausend
        Datenbankabfragen pro Minute fuer Werte, die sich fast nie
        aendern.
        """

        now = time.monotonic()
        cached = self._settings_cache.get(guild_id)
        if cached and now - cached[0] < 60:
            return cached[1]

        try:
            from api.db_manager import db_manager
            from utils import music_store

            connection = await db_manager.get_connection(music_store.DB_PATH)
            await music_store.ensure_schema(connection)
            settings = await music_store.get_settings(connection, guild_id)
        except Exception:
            # Ohne Datenbank gilt das alte Verhalten: nach zwei Minuten
            # gehen. Ein Fehler beim Lesen darf den Bot nicht dauerhaft
            # im Kanal festhalten.
            from utils import music_store

            settings = dict(music_store.DEFAULTS)

        self._settings_cache[guild_id] = (now, settings)
        return settings

    def forget_settings(self, guild_id: int) -> None:
        """Puffer verwerfen, nachdem das Dashboard etwas geaendert hat.

        Ohne das dauert es bis zu einer Minute, bis ein umgelegter
        Schalter wirkt -- und der Nutzer denkt, es sei kaputt.
        """

        self._settings_cache.pop(guild_id, None)

    async def connect_nodes(self) -> None:
        # The shared health service can call this repeatedly without creating
        # a second supervisor, resetting backoff or blocking other bot services.
        quieten_libraries()
        self._node_task = self._runtime.start()

    def _schedule_recovery(self, key, coroutine):
        previous = self._recovery_tasks.get(key)
        if previous is not None and not previous.done():
            coroutine.close()
            return
        task = asyncio.create_task(coroutine, name=f'music-recover-{key}')
        self._recovery_tasks[key] = task
        def done(future):
            if self._recovery_tasks.get(key) is future: self._recovery_tasks.pop(key, None)
            if not future.cancelled():
                error = future.exception()
                if error:
                    logging.getLogger('cloudtix.music').warning('event=recovery_task node=%s guild=none error=%s', key, type(error).__name__)
        task.add_done_callback(done)

    @commands.Cog.listener()
    async def on_wavelink_node_disconnected(self, payload):
        node = payload.node
        if node not in self._runtime.nodes or self._runtime.closed: return
        self._runtime.outages.add(node.identifier)
        self._schedule_recovery(node.identifier, self._delayed_failover(node))

    async def _delayed_failover(self, node):
        # Give Wavelink's native 60-second session resuming a bounded first
        # chance. Failover needs an explicitly configured, connected second node.
        await asyncio.sleep(12)
        if not lavalink_config.connected(node.status):
            await self._recover_players(node, same_node=False)

    @commands.Cog.listener()
    async def on_wavelink_node_ready(self, payload):
        node = payload.node
        if node not in self._runtime.nodes: return
        if not payload.resumed: music_search.invalidate(node.identifier)
        interrupted = node.identifier in self._runtime.outages
        self._runtime.outages.discard(node.identifier)
        if interrupted:
            # Distinct key: a pending fallback wait must not swallow NodeReady.
            self._schedule_recovery(node.identifier + '-ready',
                self._recover_players(node, same_node=not payload.resumed, resumed=payload.resumed))
        elif self._recovery_snapshots:
            self._schedule_recovery(node.identifier + '-pending', self._recover_players(node, same_node=True))

    async def _recover_players(self, node, *, same_node, resumed=False, only_guild=None):
        candidates = list(self.client.voice_clients)
        for snapshot in list(self._recovery_snapshots.values()):
            if snapshot['player'] not in candidates: candidates.append(snapshot['player'])
        for player in candidates:
            if not isinstance(player, wavelink.Player): continue
            guild_id = player.guild.id
            if only_guild is not None and guild_id != only_guild: continue
            pending = self._recovery_snapshots.get(guild_id)
            if player.node.identifier != node.identifier and pending is None: continue
            async with self._voice_lock(guild_id):
                if pending and pending['generation'] != getattr(player, '_cloudtix_queue_generation', 0):
                    self._recovery_snapshots.pop(guild_id, None)
                    continue
                if resumed and pending is None:
                    player._cloudtix_recovering = False
                    await self._recovery_notice(player, 'Die Musikverbindung wurde wiederhergestellt; Lavalink hat die Sitzung fortgesetzt.',
                                                       'The music connection recovered; Lavalink resumed the session.')
                    continue
                if pending is None:
                    if player.channel is None: continue
                    pending = {'player': player, 'channel': player.channel, 'track': player.current,
                        'queue': list(player.queue)[:music_search.queue_limit()], 'mode': player.queue.mode,
                        'autoplay': player.autoplay, 'filters': player.filters,
                        'auto_queue': list(player.auto_queue)[:music_search.queue_limit()],
                        'history': list(player.queue.history)[-music_search.queue_limit():],
                        'panel': getattr(player, '_cloudtix_music_panel', None),
                        'position': player.position, 'paused': player.paused, 'volume': player.volume,
                        'ctx': getattr(player, 'ctx', None),
                        'generation': getattr(player, '_cloudtix_queue_generation', 0)}
                available = [item for item in self._runtime.nodes if lavalink_config.connected(item.status) and getattr(item, 'transport_alive', True)
                             and (same_node or item.identifier != player.node.identifier)]
                maximum = lavalink_config.limit('MUSIC_MAX_STREAMS_PER_NODE', 0, 0, 200)
                available = [item for item in available if not maximum or len(item.players) < maximum or item is player.node]
                if not available: continue
                target = min(available, key=lambda item: len(item.players))
                self._recovery_snapshots[guild_id] = pending
                player._cloudtix_recovering = True
                try:
                    if target.identifier != player.node.identifier and player.connected and not pending.get('rebuild'):
                        async with self._runtime.reservation(target), asyncio.timeout(15):
                            await player.switch_node(target)
                        recovered = player
                    else:
                        # New session on the same node: rebuild using public voice
                        # APIs. A new Player never inherits another guild's queue.
                        async with asyncio.timeout(3): await player.disconnect(force=True)
                        recovered, reason = await self._connect_to(pending['channel'], locked=True, node=target)
                        if recovered is None: raise RuntimeError('voice_restore_failed')
                        recovered._cloudtix_music_panel = pending['panel']
                        recovered.ctx = pending['ctx']
                        recovered.queue.mode = pending['mode']
                        await self._queue_add(recovered, pending['queue'])
                        if pending['history']: recovered.queue.history.put(pending['history'])
                        if pending['auto_queue']: recovered.auto_queue.put(pending['auto_queue'])
                        await recovered.set_volume(pending['volume'])
                        await recovered.set_filters(pending['filters'])
                        if pending['track'] is not None:
                            async with asyncio.timeout(12):
                                await recovered.play(pending['track'], start=pending['position'], paused=pending['paused'])
                    recovered.autoplay = pending['autoplay']
                    recovered._cloudtix_recovering = False
                    if pending['track'] is not None and pending['ctx'] is not None:
                        recovered._cloudtix_music_inactive = False
                        await self._sync_voice_status(recovered)
                        try: await self.display_player_embed(recovered, pending['track'], pending['ctx'])
                        except discord.HTTPException: pass
                    self._recovery_snapshots.pop(guild_id, None)
                    await self._recovery_notice(recovered, 'Die Musikverbindung wurde neu aufgebaut. Eine kurze Unterbrechung war nötig; die Warteschlange bleibt erhalten.',
                                                          'The music connection was rebuilt. Playback was briefly interrupted; the queue is retained.')
                    logging.getLogger('cloudtix.music').info('event=player_recovered node=%s guild=%s error=none', target.identifier, guild_id)
                except asyncio.CancelledError:
                    raise
                except Exception as error:
                    pending['rebuild'] = True
                    try:
                        async with asyncio.timeout(3): await player.disconnect(force=True)
                    except Exception: pass
                    player._cloudtix_playback_blocked = True
                    player.autoplay = wavelink.AutoPlayMode.disabled
                    logging.getLogger('cloudtix.music').warning('event=player_recovery node=%s guild=%s error=%s', target.identifier, guild_id, type(error).__name__)
                    if not pending.get('notified'):
                        pending['notified'] = True
                        await self._recovery_notice(player, 'Die Verbindung konnte noch nicht wiederhergestellt werden. Die Warteschlange ist im Bot gespeichert; bei der nächsten Node-Verbindung wird sie erneut versucht.',
                                                           'The connection could not recover yet. The queue is retained in bot memory and will be retried when a node reconnects.')

    async def _recovery_notice(self, player, german, english):
        try:
            ctx = getattr(player, 'ctx', None)
            if ctx is not None:
                await ctx.send(view=CV2(german if guild_locale.language(player.guild.id) == 'de' else english))
        except discord.HTTPException: pass

    @commands.Cog.listener()
    async def on_wavelink_websocket_closed(self, payload):
        # Discord voice transport, not the node socket. Do not fight an
        # intentional disconnect/kick (4014) or launch a second join in parallel.
        player = payload.player
        if player is None or payload.code not in (4006, 4009, 4015): return
        self._schedule_recovery(f'voice-{player.guild.id}', self._recover_voice(player))

    async def _recover_voice(self, player):
        await asyncio.sleep(2)
        voice = getattr(player.guild.me, 'voice', None)
        if not voice or not voice.channel or player.guild.voice_client is not player: return
        await self._recover_players(player.node, same_node=True, only_guild=player.guild.id)

    @commands.Cog.listener()
    async def on_wavelink_stats_update(self, payload):
        # Wavelink 3.5.2's stats event has no source node. Label multi-node
        # readings as unattributed instead of assigning them to the wrong host.
        ids = [node.identifier for node in self._runtime.nodes if lavalink_config.connected(node.status)]
        key = ids[0] if len(ids) == 1 else 'unattributed'
        memory = payload.memory.used / max(1, payload.memory.reservable)
        load = payload.cpu.lavalink_load
        if (memory >= .85 or load >= .8) and time.monotonic() - self._stats_warned.get(key, -300) >= 300:
            self._stats_warned[key] = time.monotonic()
            logging.getLogger('cloudtix.music').warning('event=node_resources node=%s guild=none error=high_load heap_percent=%d cpu_percent=%d', key, memory * 100, load * 100)

    @staticmethod
    def music_ready() -> bool:
        """
        True when a Lavalink node is actually connected.

        wavelink builds its Player in `__init__`, and that calls
        `Pool.get_node()` -- so `channel.connect(cls=wavelink.Player)`
        raises InvalidNodeException before any of our code runs when no
        node is up. There is nothing to catch further in; it has to be
        checked before connecting.
        """
        try:
            return bool(wavelink.Pool.get_node())
        except Exception:
            # get_node raises when the pool is empty or nothing reached
            # CONNECTED. Either way: not ready.
            return False

    # Wie lange auf den Sprachkanal gewartet wird.
    #
    # Discords Vorgabe sind 30 Sekunden. So lange stand der Befehl
    # stumm da -- der Bot war im Kanal zu sehen und verschwand wieder,
    # ohne dass im Chat etwas ankam. Zwoelf Sekunden reichen fuer einen
    # gesunden Aufbau bequem und sind kurz genug, dass niemand glaubt,
    # der Bot sei tot.
    CONNECT_TIMEOUT = 12.0

    @staticmethod
    def _player_alive(player) -> bool:
        """
        Steht die Verbindung dieses Players wirklich noch?

        ``ctx.voice_client`` bleibt nach einem abgebrochenen
        Verbindungsaufbau gesetzt. Wer ihn ungeprueft weiterbenutzt,
        spielt in eine tote Verbindung -- so lange, bis Discord sie
        irgendwann aufraeumt.
        """
        if player is None:
            return False
        try:
            if not player.connected:
                return False
        except AttributeError:
            # Aeltere wavelink-Fassungen kennen `connected` nicht.
            if not getattr(player, "channel", None):
                return False
        return getattr(player, "channel", None) is not None

    async def require_music(self, ctx) -> bool:
        """
        Tell the user music is unavailable, rather than dying silently.

        The public Lavalink host answers 429 for long stretches, and
        every music command used to end as an unhandled traceback in the
        log with no reply in the channel at all.
        """
        if self.music_ready():
            return True
        await ctx.send(view=CV2(
            f"{cards.icon('error')} {lavalink_config.user_message(getattr(getattr(ctx, 'guild', None), 'id', None))}"
        ))
        return False

    SONG_REQUEST_SECONDS = 10.0
    PANEL_BUMP_SECONDS = 1.0

    def song_request_wait(self, guild_id):
        """Reserve before the first await; commands, buttons and API share it."""
        if not hasattr(self, '_song_request_lock'):
            self._song_request_lock = threading.Lock()
        with self._song_request_lock:
            if not hasattr(self, '_song_requests'):
                self._song_requests = {}
            now = time.monotonic()
            until = self._song_requests.get(guild_id, 0)
            if until > now:
                return max(1, math.ceil(until - now))
            self._song_requests = {key: value for key, value in self._song_requests.items() if value > now}
            self._song_requests[guild_id] = now + self.SONG_REQUEST_SECONDS
            return 0

    def song_request_message(self, guild_id, seconds):
        if guild_locale.language(guild_id) == 'de':
            return f"Bitte warte noch {seconds} Sekunden. Zwischen Musikanfragen oder Titelwechseln liegen mindestens 10 Sekunden."
        return f"Please wait {seconds} seconds. Music requests and manual track changes are limited to once every 10 seconds."

    async def _song_request(self, ctx=None, interaction=None):
        guild_id = getattr(interaction, 'guild_id', None) if interaction else ctx.guild.id
        seconds = self.song_request_wait(guild_id)
        if not seconds:
            return True
        text = self.song_request_message(guild_id, seconds)
        if interaction:
            # All callers acknowledge the interaction before doing any I/O.
            await cards.send(interaction,"wait",text)
        else:
            await ctx.send(view=CV2(text))
        return False

    async def _set_voice_status(self, player, status: str | None, *, channel=None):
        if status is None:
            player._cloudtix_music_inactive = True
        channel = channel or getattr(player, "channel", None)
        if not channel:
            return
        if not hasattr(self, '_status_players'):
            self._status_players = {}
        guild_id = getattr(getattr(player, 'guild', None), 'id', None)
        if guild_id is not None:
            self._status_players[guild_id] = player
        status = status[:500] if status else None
        player._cloudtix_desired_status = (channel.id, status)
        lock = getattr(player, '_cloudtix_status_lock', None)
        if lock is None:
            lock = player._cloudtix_status_lock = asyncio.Lock()
        async with lock:
            desired = (channel.id, status)
            if player._cloudtix_desired_status != desired:
                return  # A newer pause, stop or song already superseded this request.
            if getattr(player, '_cloudtix_sent_status', None) == desired:
                return
            try:
                await channel.edit(status=status)
            except (discord.Forbidden, discord.HTTPException, TypeError, AttributeError):
                return
            player._cloudtix_sent_status = desired

    async def _sync_voice_status(self, player):
        track = getattr(player, 'current', None)
        if (track is None or not getattr(player, 'connected', True)
                or getattr(player, '_cloudtix_playback_blocked', False)
                or getattr(player, '_cloudtix_music_inactive', False)):
            await self._set_voice_status(player, None)
            return
        german = guild_locale.language(getattr(getattr(player, 'guild', None), 'id', None)) == 'de'
        label = ('Pausiert' if german else 'Paused') if getattr(player, 'paused', False) else ('Spielt' if german else 'Playing')
        await self._set_voice_status(player, f"{VOICE_MUSIC_EMOJI} {label}: {track.title}")

    async def refresh_player(self, player):
        await self._sync_voice_status(player)
        track, ctx = getattr(player, 'current', None), getattr(player, 'ctx', None)
        if track is not None and ctx is not None and not getattr(player, '_cloudtix_music_inactive', False):
            await self.display_player_embed(player, track, ctx)

    @staticmethod
    def _panel_is_below(message, channel):
        try:
            return int(getattr(channel, 'last_message_id', None) or 0) <= int(message.id)
        except (TypeError, ValueError, AttributeError):
            return True

    async def display_player_embed(self, player, track, ctx, autoplay=False, *, move=False, refresh=False):
        lock = getattr(player, '_cloudtix_panel_lock', None)
        if lock is None:
            lock = player._cloudtix_panel_lock = asyncio.Lock()
        async with lock:
            if getattr(player, '_cloudtix_music_inactive', False):
                return
            track = getattr(player, 'current', None) or track
            if track is None:
                return
            if getattr(getattr(player,'guild',None),'id',None) and hasattr(self,'_settings_cache'):
                player._studio_settings = await self._settings_for(player.guild.id)
            view = getattr(self, "control_view_class", MusicControlView)(player, ctx, track, autoplay)
            message = getattr(player, '_cloudtix_music_panel', None)
            same_channel = message is not None and getattr(message, 'channel', None) == getattr(ctx, 'channel', None)
            previous_view = getattr(player, '_cloudtix_music_view', None)
            if same_channel and not move and (refresh or self._panel_is_below(message, ctx.channel)):
                try:
                    await message.edit(view=view)
                    player._cloudtix_music_view = view
                    if previous_view is not None:
                        previous_view.stop()
                    return
                except discord.NotFound:
                    pass
            # Send first: a failed send must not destroy the existing controls.
            replacement = await ctx.send(view=view)
            player._cloudtix_music_panel = replacement
            player._cloudtix_music_view = view
            if message is not None:
                try:
                    await message.delete()
                except (discord.NotFound, discord.Forbidden, discord.HTTPException):
                    pass
            if previous_view is not None:
                previous_view.stop()

    @commands.Cog.listener()
    async def on_message(self, message):
        manager = getattr(self.client, "music_pool", None) or getattr(self.client, "music_bots", None)
        if manager and manager.peer_message(message, getattr(self.client.user, "id", None)):
            return  # Two sticky music panels must not keep reposting below each other.
        guild = getattr(message, 'guild', None)
        player = getattr(guild, 'voice_client', None)
        panel = getattr(player, '_cloudtix_music_panel', None)
        if (panel is None or getattr(player, '_cloudtix_music_inactive', False)
                or getattr(panel, 'channel', None) != getattr(message, 'channel', None)
                or message.id <= panel.id):
            return
        player._cloudtix_panel_dirty = True
        player._cloudtix_panel_after = max(getattr(player, '_cloudtix_panel_after', 0), message.id)
        pending = getattr(player, '_cloudtix_panel_task', None)
        if pending is not None and not pending.done():
            return
        async def maintain_panel():
            try:
                while getattr(player, '_cloudtix_panel_dirty', False):
                    player._cloudtix_panel_dirty = False
                    await asyncio.sleep(self.PANEL_BUMP_SECONDS)
                    ctx, track = getattr(player, 'ctx', None), getattr(player, 'current', None)
                    if ctx is None or track is None or getattr(player, '_cloudtix_music_inactive', False):
                        return
                    current_panel = getattr(player, '_cloudtix_music_panel', None)
                    if current_panel is not None and current_panel.id >= player._cloudtix_panel_after:
                        return
                    # Coalesce all messages received while this task was waiting.
                    player._cloudtix_panel_dirty = False
                    await self.display_player_embed(player, track, ctx, move=True,
                        autoplay=player.autoplay == wavelink.AutoPlayMode.enabled)
            except (discord.Forbidden, discord.HTTPException):
                pass
        task = player._cloudtix_panel_task = asyncio.create_task(maintain_panel())
        if not hasattr(self, '_panel_tasks'):
            self._panel_tasks = set()
        self._panel_tasks.add(task)
        task.add_done_callback(self._panel_tasks.discard)

    @commands.Cog.listener("on_voice_state_update")
    async def music_clear_voice_status(self, member, before, after):
        """Discord moves/disconnects also clear the channel the bot just left."""
        if (getattr(member, 'id', None) != getattr(getattr(self.client, 'user', None), 'id', None)
                or before.channel is None or before.channel == after.channel):
            return
        player = getattr(self, '_status_players', {}).pop(member.guild.id, None)
        if player is not None:
            active = not getattr(player, '_cloudtix_music_inactive', False)
            await self._set_voice_status(player, None, channel=before.channel)
            self._status_players.pop(member.guild.id, None)
            if after.channel is not None and active:
                player._cloudtix_music_inactive = False
                await self._sync_voice_status(player)
            return
        try:
            await before.channel.edit(status=None)
        except (discord.Forbidden, discord.HTTPException, TypeError, AttributeError):
            pass

    PLAY_START_TIMEOUT = 12.0
    PLAY_SETTLE_SECONDS = 1.0

    def _source_key(self, player=None):
        node = getattr(player, 'node', None)
        return getattr(node, 'identifier', 'default')

    def _unavailable_sources(self, player=None):
        failures = getattr(self, '_source_failures', {})
        key = self._source_key(player)
        entries = failures.get(key, {})
        now = time.monotonic()
        active = {source: until for source, until in entries.items() if until > now}
        if active:
            failures[key] = active
        else:
            failures.pop(key, None)
        return set(active)

    def _note_source_failure(self, player, track, error):
        source = getattr(track, 'source', '')
        if not source:
            return None
        detail = ' '.join(str(error.get(k) or '') for k in ('message', 'cause')) if isinstance(error, dict) else str(error)
        detail = detail.casefold()
        logger = logging.getLogger(__name__)
        if source == 'youtube' and any(term in detail for term in ('requires login', 'login_required', 'sign in to confirm', 'please sign in', 'requires sign-in')):
            # An access restriction on one video says nothing about other videos.
            logger.warning('Music track unavailable; source=youtube reason=login_required')
            return 'login_required'
        if source == 'soundcloud' and music_search.unsupported_soundcloud_format(detail):
            logger.warning('Music track unavailable; source=soundcloud reason=unsupported_format')
            return 'unsupported_format'
        if not re.search(r'\b429\b|too many requests', detail):
            if any(term in detail for term in ('scriptextractionexception', 'must find sig function', 'cipher')):
                logger.warning('Music track unavailable; source=%s reason=cipher_failure', source)
                return 'cipher_failure'
            return None
        if not hasattr(self, '_source_failures'):
            self._source_failures = {}
        key = self._source_key(player)
        if key not in self._source_failures and len(self._source_failures) >= 32:
            self._source_failures.pop(next(iter(self._source_failures)))
        self._source_failures.setdefault(key, {})[source] = time.monotonic() + 60
        logger.warning('Music source temporarily unavailable; source=%s reason=rate_limit', source)
        return 'rate_limit'

    async def _music_notice(self, player, ctx, text):
        await self._set_voice_status(player, None)
        view = CV2(text)
        message = getattr(player, '_cloudtix_music_panel', None)
        if message is not None:
            try:
                await message.edit(view=view)
                return
            except discord.NotFound:
                player._cloudtix_music_panel = None
            except discord.HTTPException:
                return
        if ctx is not None:
            await ctx.send(view=view)

    @staticmethod
    def _same_attempt(state, track):
        if state and state['token'] is None:
            encoded = getattr(track, 'encoded', None)
            return encoded == getattr(state['track'], 'encoded', None) if encoded is not None else track is state['track']
        token = getattr(getattr(track, 'extras', None), 'cloudtix_play_token', None)
        if isinstance(getattr(track, 'extras', None), dict):
            token = track.extras.get('cloudtix_play_token')
        return bool(state and token == state['token'])

    @staticmethod
    def _alternate_track(track, reason, excluded):
        source = getattr(track, 'source', '')
        identifier = getattr(track, 'identifier', None)
        extras = dict(getattr(track, 'extras', {}) or {})
        if not identifier or source in excluded:
            return None
        if source == 'soundcloud' and reason == 'unsupported_format':
            return source, identifier
        if source == 'youtube' and extras.get('cloudtix_title_search'):
            return source, identifier
        return None

    async def _play_track(self, player, track, ctx=None, *, failed_sources=(), failure_reason=None, alternate_track=None):
        """A successful PATCH only schedules audio; wait for Lavalink start/error events.

        Retry the same song on a different provider, never drain the playlist
        after a load failure. All attempts share one player lock and panel.
        """
        player._cloudtix_manual_skip = False
        await self._set_voice_status(player, None)
        if lavalink_config.legacy_mode():
            # Historical Wavelink path: hand the node's track directly to the
            # player. No local provider matching, login flow or progress gate.
            track.extras = {**dict(getattr(track, 'extras', {}) or {}), 'cloudtix_play_token': str(time.monotonic_ns())}
            player._cloudtix_play_attempt = None
            player._cloudtix_playback_blocked = False
            await player.play(track)
            if getattr(player, '_cloudtix_playback_blocked', False):
                return False
            player._cloudtix_music_inactive = False
            await self._sync_voice_status(player)
            if ctx is not None:
                await self.display_player_embed(player, track, ctx)
            return True
        lock = getattr(player, '_cloudtix_play_lock', None)
        if lock is None:
            lock = player._cloudtix_play_lock = asyncio.Lock()
        async with lock:
            excluded = set(failed_sources) | self._unavailable_sources(player)
            candidate = track
            track_extras = dict(getattr(track, 'extras', {}) or {})
            entry = track_extras.get('cloudtix_catalogue') or {
                'title': getattr(track, 'title', ''), 'author': getattr(track, 'author', ''),
                'length': getattr(track, 'length', 0), 'uri': getattr(track, 'uri', '')}
            if getattr(track, 'source', '') in excluded:
                candidate = None
            search = partial(music_search.search, node=getattr(player, 'node', None))
            player._cloudtix_playback_blocked = False
            for _ in range(4):
                if not getattr(player, 'connected', True):
                    return False
                if candidate is None and alternate_track:
                    if alternate_track[0] not in self._unavailable_sources(player):
                        try:
                            candidate = await spotify_public.audio(entry, search, alternate_track=alternate_track)
                        except spotify_public.PublicSpotifyError:
                            pass
                    alternate_track = None
                if candidate is None:
                    try:
                        candidate = await spotify_public.audio(entry, search, exclude_sources=excluded)
                    except spotify_public.PublicSpotifyError:
                        break
                    if candidate is None:
                        break
                source = getattr(candidate, 'source', '')
                extras = dict(getattr(candidate, 'extras', {}) or {})
                search_source = extras.get('cloudtix_search_source', '')
                token = str(time.monotonic_ns())
                candidate.extras = {**extras, 'cloudtix_play_token': token}
                state = {'token': token, 'track': candidate, 'ctx': ctx, 'started': asyncio.Event(),
                         'progress': asyncio.Event(),
                         'failed': asyncio.Event(), 'waiting': True, 'recovering': False,
                         'sources': set(excluded)}
                player._cloudtix_play_attempt = state
                try:
                    async with asyncio.timeout(self.PLAY_START_TIMEOUT):
                        await player.play(candidate)
                        await state['started'].wait()
                        # TrackStart can precede decoding and a subsequent login
                        # failure. Require actual server-reported position, not
                        # Wavelink's locally extrapolated position property.
                        await state['progress'].wait()
                    if not state['failed'].is_set():
                        try:
                            await asyncio.wait_for(state['failed'].wait(), self.PLAY_SETTLE_SECONDS)
                        except TimeoutError:
                            if not getattr(player, 'connected', True):
                                return False
                            state['waiting'] = False
                            player._cloudtix_playback_blocked = False
                            if ctx is not None:
                                try:
                                    await self.display_player_embed(player, candidate, ctx)
                                except Exception as error:
                                    logging.getLogger(__name__).warning('Music panel unavailable (%s); audio remains running', type(error).__name__)
                            return True
                except asyncio.CancelledError:
                    raise
                except Exception:
                    pass
                state['waiting'] = False
                state['failed'].set()
                failure_reason = state.get('failure_reason') or failure_reason
                excluded.update(self._unavailable_sources(player))
                alternate_track = self._alternate_track(candidate, state.get('failure_reason'), excluded)
                excluded.add(source or search_source)
                if search_source:
                    excluded.add(search_source)
                # A failed start must be stopped before another provider is tried.
                player.autoplay = wavelink.AutoPlayMode.disabled
                try:
                    async with asyncio.timeout(3):
                        await player.stop()
                except Exception:
                    pass
                candidate = None
            player._cloudtix_playback_blocked = True
            ended_attempt = getattr(player, '_cloudtix_play_attempt', None)
            if ended_attempt:
                ended_attempt['exhausted'] = True
            german = guild_locale.language(getattr(getattr(player, 'guild', None), 'id', None)) == 'de'
            if failure_reason == 'login_required':
                text = ('YouTube konnte dieses Video nicht abspielen. Mindestens ein Client meldet eine erforderliche Anmeldung. Für diesen Titel wurde keine abspielbare Alternative gefunden. Spotify-Premium löst diese Sperre nicht.' if german else
                        'YouTube could not play this video. At least one client reported that sign-in is required. No playable alternative was found. Spotify Premium does not resolve this restriction.')
            elif failure_reason == 'unsupported_format':
                text = ('Der Musikserver kann das Audioformat dieses SoundCloud-Titels nicht abspielen. Die übrige Warteschlange bleibt erhalten.' if german else
                        'The music server cannot play this SoundCloud audio format. The remaining queue is retained.')
            else:
                text = ('Die Audioquelle konnte diesen Titel nicht starten. Es wurde keine abspielbare vollständige Alternative gefunden. Die Liste bleibt angehalten.' if german else
                        'The audio source could not start this track. No playable full alternative was found. The queue remains stopped.')
            try:
                await self._music_notice(player, ctx, text)
            except discord.HTTPException:
                pass
            return False

    async def _playback_failed(self, payload):
        player = payload.player
        if player is None:
            return
        if lavalink_config.legacy_mode():
            player.autoplay = wavelink.AutoPlayMode.disabled
            if not getattr(player, '_cloudtix_playback_blocked', False):
                player._cloudtix_playback_blocked = True
                ctx = getattr(player, 'ctx', None)
                try:
                    await self._music_notice(player, ctx, 'Der Lavalink-Musikserver konnte diesen Titel nicht abspielen. Die übrige Warteschlange bleibt erhalten.' if guild_locale.language(player.guild.id) == 'de' else
                                             'The Lavalink music server could not play this track. The remaining queue is retained.')
                except discord.HTTPException:
                    pass
            return
        state = getattr(player, '_cloudtix_play_attempt', None)
        if state is None:
            player.autoplay = wavelink.AutoPlayMode.disabled
            player._cloudtix_playback_blocked = True
            return
        if not self._same_attempt(state, payload.track) or state.get('exhausted'):
            return
        reason = self._note_source_failure(player, payload.track, getattr(payload, 'exception', {}))
        if reason:
            state['failure_reason'] = reason
        player.autoplay = wavelink.AutoPlayMode.disabled
        player._cloudtix_playback_blocked = True
        state['failed'].set()
        state['started'].set()  # Wake a pending start immediately, including loadFailed without TrackStart.
        state['progress'].set()
        if state['waiting'] or state['recovering'] or state.get('exhausted'):
            return
        state['recovering'] = True
        try:
            await self._music_notice(player, state['ctx'], 'Die Audioquelle wird gewechselt …' if guild_locale.language(player.guild.id) == 'de' else 'Switching audio source …')
        except discord.HTTPException:
            pass
        source = getattr(state['track'], 'source', '')
        await self._play_track(player, state['track'], state['ctx'], failed_sources=state['sources'] | {source},
                               failure_reason=state.get('failure_reason'), alternate_track=self._alternate_track(
                                   state['track'], state.get('failure_reason'), state['sources']))

    async def search_tracks(self, query: str, player=None):
        """
        Search Lavalink with safe fallbacks for common configurations.

        Raises RateLimited when the node turned every attempt away. The
        public nodes allow only a handful of searches before answering
        429, and that used to surface as "No results found." -- which
        sends people looking for a better search term when the real
        answer is "wait a moment".
        """
        search = partial(music_search.search, node=getattr(player, 'node', None))
        if not re.match(r"https?://|spotify:", query):
            try:
                catalogue = await spotify_catalogue.search(query)
                if catalogue is not None:
                    for entry in catalogue.tracks[:3]:
                        result = await spotify_public.audio(entry, search,
                            exclude_sources=self._unavailable_sources(player))
                        if result is not None:
                            result.extras = {**dict(result.extras or {}), 'cloudtix_title_search': True}
                            return [result]
            except spotify_public.PublicSpotifyError as error:
                # Optional metadata failure cannot take ordinary audio search down.
                logging.getLogger('cloudtix.music').debug('event=spotify_search node=selected guild=%s error=%s',
                    getattr(getattr(player, 'guild', None), 'id', None), error.code)
        # Direct URLs should not be prefixed with a search source.
        if re.match(r"https?://", query):
            return await search(query)

        last_error = None
        throttled = False
        for source in (TrackSource.YouTubeMusic, "ytsearch", "scsearch"):
            if not lavalink_config.legacy_mode() and 'youtube' in self._unavailable_sources(player) and source in (TrackSource.YouTubeMusic, 'ytsearch'):
                continue
            if not lavalink_config.legacy_mode() and 'soundcloud' in self._unavailable_sources(player) and source == 'scsearch':
                continue
            try:
                results = await search(query, source=source)
                if results:
                    if not isinstance(results, wavelink.Playlist):
                        first = results[0]
                        first.extras = {**dict(first.extras or {}), 'cloudtix_title_search': True}
                    return results
            except Exception as exc:
                last_error = exc
                # wavelink wraps the HTTP status in the message rather
                # than in a dedicated exception type.
                if "429" in str(exc) or "rate" in str(exc).lower():
                    throttled = True
                continue

        if throttled:
            raise Music.RateLimited()
        if last_error:
            raise last_error
        return []

    @staticmethod
    def _search_failure(error, guild_id):
        if music_search.unsupported_soundcloud_format(error):
            if guild_locale.language(guild_id) == 'de':
                return 'Der Musikserver kann das Audioformat dieser SoundCloud-Titel nicht laden. Versuche einen anderen Titel.'
            return 'The music server cannot load the audio format of these SoundCloud tracks. Try another track.'
        return f'Music search failed. Please check the Lavalink connection/settings. Error: `{type(error).__name__}`'


    async def _radio_finished(self, ctx):
        if ctx is None:
            return
        try:
            await ctx.send(view=CV2("KI-Autoplay beendet", "Keine passende Empfehlung verfügbar."))
        except discord.HTTPException:
            pass

    async def on_track_end(self, payload: wavelink.TrackEndEventPayload):
        """Ein Titel ist zu Ende -- was nun?

        Hier lagen zwei Fehler, die zusammen das gemeldete Verhalten
        ergaben ("24/7 an, jemand joint, Bot geht raus").

        **1. `player.ctx` gibt es nicht immer.**
        `wavelink.Player` kennt kein `ctx` -- das Attribut wird von
        Hand gesetzt, und zwar nur im `>play`-Befehl. Startet die
        Musik ueber das Dashboard, ist es nie gesetzt, und jeder
        Titelwechsel endete in einem AttributeError. Die Wiedergabe
        blieb dann einfach stehen.

        **2. Der Dauerbetrieb wurde ignoriert.**
        War die Warteschlange leer, trennte der Bot die Verbindung --
        ohne zu pruefen, ob 24/7 eingeschaltet ist. Genau das ist das
        "der Bot leavt": die Liste lief durch, er ging, und der
        naechste Beitritt fand einen Kanal ohne Bot vor.
        """

        player = payload.player
        if player is None:
            return
        if getattr(player, '_cloudtix_recovering', False): return
        reason = getattr(payload, 'reason', 'finished')
        if reason == 'replaced':
            return
        if reason == 'cleanup':
            current = getattr(player, 'current', None)
            if current is None or current == payload.track:
                await self._set_voice_status(player, None)
            return
        state = getattr(player, '_cloudtix_play_attempt', None)
        if state and not self._same_attempt(state, payload.track):
            return  # Late event from a replaced provider/previous song.
        await self._set_voice_status(player, None)
        if reason == 'loadFailed' or (state and state['waiting'] and reason == 'finished'):
            await self._playback_failed(payload)
            return
        if getattr(player, '_cloudtix_playback_blocked', False) or (state and state['failed'].is_set()):
            return
        event_key = (getattr(getattr(payload.track, 'extras', None), 'cloudtix_play_token', None)
                     or id(payload.track), reason)
        if getattr(player, '_cloudtix_last_end', None) == event_key: return
        player._cloudtix_last_end = event_key
        # With recommendations enabled Wavelink owns queue progression.
        if getattr(player, 'autoplay', None) == wavelink.AutoPlayMode.enabled:
            return
        async with self._queue_lock(player):
            current_attempt = getattr(player, '_cloudtix_play_attempt', None)
            if current_attempt and not self._same_attempt(current_attempt, payload.track): return
            guild_id = getattr(getattr(player, "guild", None), "id", None)

            # Der Textkanal, in dem gemeldet wird -- falls es einen gibt.
            # Bei einem Start ueber das Dashboard gibt es keinen, und das
            # ist kein Fehler: dann wird eben nichts geschrieben.
            ctx = getattr(player, "ctx", None)

            if reason == 'finished' and guild_id and getattr(player,'_studio_radio',None):
                from utils import music_studio
                try:
                    if (await self._settings_for(guild_id)).get('ai_music'):
                        await music_studio.listen(player,payload.track)
                    else:
                        player._studio_radio = None
                except Exception:
                    player._studio_radio = None

            if not player.queue.is_empty:
                next_track = await player.queue.get_wait()
                await self._play_track(player, next_track, ctx)
                return

            if player.queue.mode == wavelink.QueueMode.loop and not getattr(player, '_cloudtix_manual_skip', False):
                await self._play_track(player, payload.track, ctx)
                return

            # A short song can finish while the next public Spotify entry is
            # resolving. Keep this player available for the active loader.
            if getattr(player, '_cloudtix_spotify_loading', 0) or getattr(player, '_cloudtix_queue_loading', 0):
                return

            # Die Liste ist durch. Bei Dauerbetrieb bleibt der Bot.
            if guild_id is not None:
                try:
                    settings = await self._settings_for(guild_id)
                except Exception:
                    settings = {}
                if reason == 'finished' and settings.get('ai_music') and getattr(player,'_studio_radio',None):
                    from utils.music_studio import radio_track
                    try:
                        candidate = await asyncio.wait_for(radio_track(player,payload.track),timeout=14)
                    except Exception as exc:
                        logging.getLogger('cloudtix.music').warning('radio error=%s',type(exc).__name__)
                        candidate = None
                    if not player.connected or player.current:
                        return
                    if not player.queue.is_empty:
                        await self._play_track(player,await player.queue.get_wait(),ctx)
                        return
                    if candidate and getattr(player,'_studio_radio',None):
                        await self._play_track(player,candidate,ctx)
                        return
                    player._studio_radio = None
                    await self._radio_finished(ctx)
                if settings.get("stay_forever"):
                    # Nichts tun -- er wartet im Kanal auf den naechsten
                    # Start. Ohne diese Abfrage ging er raus, obwohl 24/7
                    # ausdruecklich eingeschaltet war.
                    return

            await self._set_voice_status(player, None)
            await player.disconnect()

            if ctx is None:
                return
            support = Button(label='Support', emoji=cards.icon("voice"), style=discord.ButtonStyle.link, url='https://discord.gg/F3TedBAVZT')
            vote = Button(label='Vote', emoji=cards.icon("enabled"), style=discord.ButtonStyle.link, url='https://top.gg/bot//vote')
            view = LayoutView(timeout=None)
            container = build_container(
                TextDisplay("**Queue Ended**"),
                Separator(visible=True),
                TextDisplay("All tracks have been played, leaving the voice channel."),
                Separator(visible=True),
                ActionRow(support, vote),
            )
            view.add_item(container)
            await ctx.send(view=view)


    async def play_source(self, ctx, query):
        if not ctx.author.voice:
            await ctx.send(view=CV2(f"{cards.icon('error')} you need to be in a voice channel to use this command."))
            return

        # Checked before connecting: wavelink resolves the node inside
        # Player.__init__, so connect() raises before we could catch it.
        if not await self.require_music(ctx):
            return
        existing = ctx.voice_client
        if existing is not None and existing.channel.id != ctx.author.voice.channel.id:
            await ctx.send(view=CV2("You must be connected to the same voice channel to play."))
            return
        if not await self._song_request(ctx=ctx):
            return
        spotify = None
        if (not lavalink_config.legacy_mode() or spotify_catalogue.credentials()) and spotify_public.reference(query):
            try:
                spotify = await spotify_catalogue.metadata(query)
            except spotify_public.PublicSpotifyError as error:
                await ctx.send(view=CV2(spotify_public.message(error, ctx.guild.id)))
                return

        # Drei Dinge vor dem Verbinden, die der Fix davor offen liess.
        #
        # **Eine tote Verbindung.** Bricht ein frueherer Aufbau ab,
        # bleibt `ctx.voice_client` gesetzt, obwohl nichts mehr steht.
        # `ctx.voice_client or connect(...)` nimmt dann diesen Player
        # und spielt ins Leere -- bis Discord ihn irgendwann aufraeumt.
        # Das ist der zweite Grund, warum es *manchmal* ging.
        vc, problem = await self._connect_to(ctx.author.voice.channel, move=False)
        if vc is None:
            await ctx.send(view=CV2(problem))
            return
        vc.ctx = ctx
        if spotify is not None:
            await self._enqueue_spotify(ctx, vc, spotify)
            return
        
        
        if vc.playing:
            if ctx.voice_client and ctx.voice_client.channel != ctx.author.voice.channel:
                await ctx.send(view=CV2(f"You must be connected to {ctx.voice_client.channel.mention} to play."))
                return
        vc.autoplay = wavelink.AutoPlayMode.disabled

            
        try:
            tracks = await self.search_tracks(query, player=vc)
        except Music.RateLimited:
            # Distinct from "no results": the public nodes allow only a
            # few searches a minute, and telling someone to try a
            # different search term when the node said 429 sends them
            # looking for a problem that is not theirs.
            await ctx.send(view=CV2(
                f"{cards.icon('error')} The music server is busy right now (too many "
                "searches at once). Wait a few seconds and try again."
            ))
            return
        except Exception as exc:
            await ctx.send(view=CV2(self._search_failure(exc, ctx.guild.id)))
            return

        if not tracks:
            if not lavalink_config.legacy_mode() and 'youtube' in self._unavailable_sources(vc):
                await ctx.send(view=CV2('YouTube ist gerade ausgelastet. Versuche es in einer Minute erneut.' if guild_locale.language(ctx.guild.id) == 'de' else
                                        'YouTube is currently rate limited. Try again in a minute.'))
            else:
                await ctx.send(view=CV2("No results found."))
            return

        async with self._queue_lock(vc):
            playlist = isinstance(tracks, wavelink.Playlist)
            items = tracks.tracks[:spotify_catalogue.playlist_limit()] if playlist else [tracks[0]]
            added = await self._queue_add(vc, items)
            if not added:
                await ctx.send(view=CV2("The music queue is full. / Die Warteschlange ist voll."))
                return
            name = discord.utils.escape_mentions(discord.utils.escape_markdown(tracks.name if playlist else tracks[0].title))
            await ctx.send(view=CV2(f"{cards.icon('again')} Added **{name if playlist else cards.song_link(tracks[0])}** to the queue ({added} tracks)."))
            if not vc.playing:
                await self._play_track(vc, await vc.queue.get_wait(), ctx)

    async def _enqueue_spotify(self, ctx, player, collection):
        name = discord.utils.escape_mentions(discord.utils.escape_markdown(collection.name))
        count = len(collection.tracks)
        german = guild_locale.language(ctx.guild.id) == 'de'
        if getattr(player, '_cloudtix_spotify_loading', 0) >= 3:
            await ctx.send(view=CV2('Es werden bereits Spotify-Listen nachgeladen. Bitte diese zuerst fertig laden lassen.' if german else
                                   'Spotify playlists are already loading. Please let the current imports finish first.'))
            return
        info = (f"{cards.icon('again')} [{name}]({collection.url}): {count} öffentlich sichtbare Titel werden geladen. Die Wiedergabe beginnt mit dem ersten passenden Treffer."
                if german else f"{cards.icon('again')} [{name}]({collection.url}): loading {count} publicly listed tracks. Playback starts with the first matching audio result.")
        await ctx.send(view=CV2(info))
        player.autoplay = wavelink.AutoPlayMode.disabled
        player._cloudtix_playback_blocked = False
        player._cloudtix_spotify_loading = getattr(player, '_cloudtix_spotify_loading', 0) + 1
        task = asyncio.create_task(self._load_spotify(ctx, player, collection, generation=getattr(player, '_cloudtix_queue_generation', 0)), name=f'music-spotify-{ctx.guild.id}')
        self._retain_fill(task)

    def _retain_fill(self, task):
        self._fill_tasks.add(task)
        def done(future):
            self._fill_tasks.discard(future)
            if not future.cancelled():
                error = future.exception()
                if error:
                    logging.getLogger('cloudtix.music').warning('event=queue_loader node=selected guild=none error=%s', type(error).__name__)
        task.add_done_callback(done)

    async def _load_spotify(self, ctx, player, collection, *, generation=None):
        lock = self._spotify_queue_locks.setdefault(ctx.guild.id, asyncio.Lock())
        if generation is None: generation = getattr(player, '_cloudtix_queue_generation', 0)
        loaded = 0
        stopped = False
        try:
            async with lock, asyncio.timeout(180):
                for entry in collection.tracks:
                    if not getattr(player, 'connected', True) or generation != getattr(player, '_cloudtix_queue_generation', 0):
                        return
                    if getattr(player, '_cloudtix_playback_blocked', False):
                        stopped = True
                        break
                    track, _why = await self._resolve_one(entry, exclude_sources=self._unavailable_sources(player), node=getattr(player, 'node', None))
                    if not getattr(player, 'connected', True) or generation != getattr(player, '_cloudtix_queue_generation', 0):
                        return
                    if track is None:
                        continue
                    if getattr(player, '_cloudtix_playback_blocked', False):
                        stopped = True
                        break
                    async with self._queue_lock(player):
                        if generation != getattr(player, '_cloudtix_queue_generation', 0): return
                        if not await self._queue_add(player, track):
                            stopped = True
                            break
                        if not player.playing:
                            if not await self._play_track(player, await player.queue.get_wait(), ctx):
                                stopped = True
                                break
                        loaded += 1
        except asyncio.CancelledError:
            raise
        except (TimeoutError, spotify_public.PublicSpotifyError):
            stopped = True
        except Exception:
            logging.getLogger(__name__).warning('Spotify audio loading interrupted; guild=%s', ctx.guild.id)
            stopped = True
        finally:
            player._cloudtix_spotify_loading = max(0, getattr(player, '_cloudtix_spotify_loading', 0) - 1)
        if not getattr(player, 'connected', True):
            return
        unavailable = len(collection.tracks) - loaded
        german = guild_locale.language(ctx.guild.id) == 'de'
        text = (f"Spotify: {loaded} Titel zur Wiedergabe hinzugefügt; {unavailable} nicht geladen."
                if german else f"Spotify: {loaded} tracks added for playback; {unavailable} not loaded.")
        if stopped:
            text += ' Die Audioquelle ist gerade nicht vollständig erreichbar.' if german else ' The audio source is not fully available right now.'
        if collection.capped:
            text += ' Die Liste wurde durch das Titellimit begrenzt.' if german else ' The collection was capped by the configured track limit.'
        try:
            await ctx.send(view=CV2(text))
        except discord.HTTPException:
            logging.getLogger(__name__).warning('Spotify import summary unavailable; guild=%s', ctx.guild.id)

    def create_progress_bar(self, completed, total, length=10):
        filled_length = int(length * (completed / total))
        bar = '█' * filled_length + '░' * (length - filled_length)
        return bar

    @commands.command(name="play", aliases=['p'], usage="play <query>", help="Plays a song or playlist.")
    @blacklist_check()
    @ignore_check()
    async def play(self, ctx: commands.Context, *, query: str):
        
        await self.play_source(ctx, query)


    @commands.command(name="search", usage="search <query>", help="Searches music from multiple platforms.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def search2(self, ctx: commands.Context, *, query: str):
        if not ctx.author.voice:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in a voice channel to use this command."))
            return

        # Said up front rather than after the user has picked a platform
        # and a track from a menu that was never going to work.
        if not await self.require_music(ctx):
            return

        await ctx.send(view=PlatformSelectView(ctx, query))


    @commands.command(name="nowplaying", aliases=["nop"], usage="nowplaying", help="Shows the info about current playing song.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def nowplaying(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2("No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2("You need to be in the same voice channel as me to use this command."))
            return

        track = vc.current
        position = vc.position / 1000  
        length = track.length / 1000  

        progress_bar = self.create_progress_bar(position, length, length=10)
        position_str = f"{int(position // 60)}:{int(position % 60):02}"
        length_str = f"{int(length // 60)}:{int(length % 60):02}"


        queue_length = len(vc.queue) if vc.queue else 0


        if "spotify" in track.uri:
            source_name = "Spotify"
        elif "youtube" in track.uri:
            source_name = "YouTube"
        elif "soundcloud" in track.uri:
            source_name = "SoundCloud"
        elif "jiosaavn" in track.uri:
            source_name = "JioSaavn"
        else:
            source_name = "Unknown Source"


        view = CV2Embed(
            title=f"{cards.icon('title')} Now Playing",
            color=0xBDBDBD
        )
        view.add_field(name="Track", value=cards.song_link(track), inline=False)
        view.add_field(name="Song By", value=track.author, inline=False)
        view.add_field(name="Progress", value=f"{position_str} [{progress_bar}] {length_str}", inline=False)
        view.add_field(name="Duration", value=length_str, inline=False)
        view.add_field(name="Queue Length", value=str(queue_length), inline=False)
        view.add_field(name="Source", value=source_name, inline=False)
        view.set_thumbnail(url=track.artwork if track.artwork else "")
        view.set_footer(text=f"Requested by {ctx.author.display_name}", icon_url=ctx.author.avatar.url if ctx.author.avatar else ctx.author.default_avatar.url)

        await ctx.send(view=view)

    @commands.command(name="autoplay", usage="autoplay", help="Toggles autoplay mode.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def autoplay(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')} No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc:
            vc.autoplay = (
                wavelink.AutoPlayMode.enabled if vc.autoplay != wavelink.AutoPlayMode.enabled else wavelink.AutoPlayMode.disabled
            )
            await ctx.send(view=CV2(f"{cards.icon('enabled')} Autoplay {'enabled' if vc.autoplay == wavelink.AutoPlayMode.enabled else 'disabled'} by {ctx.author.mention}."))

    @commands.command(name="loop", usage="loop", help="Toggles loop mode.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def loop(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')} No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc:
            vc.queue.mode = wavelink.QueueMode.loop if vc.queue.mode != wavelink.QueueMode.loop else wavelink.QueueMode.normal
            await ctx.send(view=CV2(f"{cards.icon('enabled')} Loop {'enabled' if vc.queue.mode == wavelink.QueueMode.loop else 'disabled'} by {ctx.author.mention}."))
        else:
            await ctx.send(view=CV2("I'm not connected to a voice channel."))


    @commands.command(name="pause", usage="pause", help="Pauses the current song.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def pause(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')} No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc and vc.playing and not vc.paused:
            await vc.pause(True)
            await self.refresh_player(vc)
            await ctx.send(view=CV2(f"Paused by {ctx.author.mention}."))
        else:
            await ctx.send(view=CV2(f"{cards.icon('error')}   Nothing is playing or already paused."))

    @commands.command(name="resume", usage="resume", help="Resumes the paused song.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def resume(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')} No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('voice')} You need to be in the same voice channel as me to use this command."))
            return

        if vc and vc.paused:
            await vc.pause(False)
            await self.refresh_player(vc)
            await ctx.send(view=CV2(f"Resumed by {ctx.author.mention}."))
        else:
            await ctx.send(view=CV2("Player is not paused."))

    @commands.command(name="skip", usage="skip", help="Skips the current song.")
    @blacklist_check()
    @ignore_check()
    async def skip(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2("No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if not await self._song_request(ctx=ctx):
            return
        await self._set_voice_status(vc, None)
        vc._cloudtix_manual_skip = True
        if vc.autoplay == wavelink.AutoPlayMode.enabled:
            await vc.stop()
            return await ctx.send(view=CV2(f"Skipped by {ctx.author.mention}."))


        if vc and vc.playing:
            await vc.stop()
            await ctx.send(view=CV2(f"Skipped by {ctx.author.mention}."))
        else:
            await ctx.send(view=CV2(f"{cards.icon('error')} No song is playing."))

    @commands.command(name="shuffle", usage="shuffle", help="Shuffles the queue.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def shuffle(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')}  No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc and vc.queue and not vc.queue.is_empty:
            vc.queue.shuffle()
            await ctx.send(view=CV2(f"Queue shuffled by {ctx.author.mention}."))
        else:
            await ctx.send(view=CV2("Queue is empty."))

    @commands.command(name="stop", usage="stop", help="Stops the current song and clears the queue.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def stop(self, ctx: commands.Context):
        player: wavelink.Player = cast(wavelink.Player, ctx.voice_client)
        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')} No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc and player:
            await self._set_voice_status(vc, None)
            vc._cloudtix_queue_generation = getattr(vc, '_cloudtix_queue_generation', 0) + 1
            self._recovery_snapshots.pop(ctx.guild.id, None)
            vc.queue.clear()
            await vc.disconnect(force=True)
            await ctx.send(view=CV2(f"Stopped and queue cleared by {ctx.author.mention}."))
        else:
            await ctx.send(view=CV2("Nothing is playing to stop."))

    @commands.command(name="volume", aliases=["vol"], usage="volume <level>", help="Sets the volume of the player.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def volume(self, ctx: commands.Context, level: int):
        vc = ctx.voice_client

        if not vc:
            await ctx.send(view=CV2(f"{cards.icon('error')} I'm not connected to a voice channel."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc:
            if 1 <= level <= 150:
                await vc.set_volume(level)
                await ctx.send(view=CV2(f"{cards.icon('louder')} Volume set to {level}% by {ctx.author.mention}."))
            else:
                await ctx.send(view=CV2(f"{cards.icon('error')} Volume must be between 1 and 150."))
        else:
            await ctx.send(view=CV2("Bot is not connected to a voice channel."))

    @commands.command(name="queue", usage="queue", help="Shows the current queue.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def queue(self, ctx: commands.Context):
        vc = ctx.voice_client

        if not vc or not vc.queue or vc.queue.is_empty:
            await ctx.send(view=CV2(f"{cards.icon('error')} The queue is currently empty."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} you need to be in the same voice channel as me to use this command."))
            return


        entries = [f"{index + 1}. {cards.song_link(track,compact=True)}" for index, track in enumerate(vc.queue)]
        paginator = Paginator(source=DescriptionEmbedPaginator(
            entries=entries,
            title="Current Queue",
            description="List of upcoming songs.",
            per_page=10,
            color=0xBDBDBD),
            ctx=ctx)
        await paginator.paginate()

    @commands.command(name="clearqueue", usage="clearqueue", help="Clears the queue.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def clearqueue(self, ctx: commands.Context):
        vc = ctx.voice_client

        if not vc or not vc.queue or vc.queue.is_empty:
            await ctx.send(view=CV2(f"{cards.icon('error')} No Queue to clear."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc and vc.queue:
            vc._cloudtix_queue_generation = getattr(vc, '_cloudtix_queue_generation', 0) + 1
            self._recovery_snapshots.pop(ctx.guild.id, None)
            vc.queue.clear()
            await ctx.send(view=CV2("Queue has been cleared."))
        else:
            await ctx.send(view=CV2("No queue to clear."))

    @commands.command(name="replay", usage="replay", help="Replays the current song.")
    @blacklist_check()
    @ignore_check()
    async def replay(self, ctx: commands.Context):
        vc = ctx.voice_client

        if not vc or not vc.playing:
            await ctx.send(view=CV2(f"{cards.icon('error')} I'm not connected to any voice channel."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc and vc.playing:
            if not await self._song_request(ctx=ctx):
                return
            await vc.seek(0)
            await ctx.send(view=CV2("0:00"))
        else:
            await ctx.send(view=CV2("No track is currently playing."))

    @commands.command(name="join", aliases=["connect"], usage="join", help="Joins the voice channel.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def join(self, ctx: commands.Context):
        if not ctx.author.voice:
            await ctx.send(view=CV2("You need to join a voice channel first."))
            return

        if not await self.require_music(ctx):
            return
        player, problem = await self._connect_to(ctx.author.voice.channel)
        await ctx.send(view=CV2(problem if player is None else "Joined the voice channel."))

    # Prefix-only. This was the *only* music command in the slash menu:
    # you could stop playback with /disconnect but there was no /play to
    # start it, because the other 16 music commands are prefix-only.
    # Half a feature is more confusing than none, so it now matches the
    # rest. !disconnect / !dc / !leave still work.
    @commands.command(name="disconnect", aliases=["dc", "leave"], usage="disconnect", help="Disconnects the bot from the voice channel.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def disconnect(self, ctx: commands.Context):
        vc = ctx.voice_client
        if not vc:
            await ctx.send(view=CV2(f"{cards.icon('voice')}  I'm not connected to any voice channel."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2(f"{cards.icon('error')} You need to be in the same voice channel as me to use this command."))
            return

        if vc:
            vc._cloudtix_queue_generation = getattr(vc, '_cloudtix_queue_generation', 0) + 1
            self._recovery_snapshots.pop(ctx.guild.id, None)
            await self._set_voice_status(vc, None)
            await vc.disconnect()
            await ctx.send(view=CV2("Disconnected from the voice channel."))
        else:
            await ctx.send(view=CV2("Bot is not connected to any voice channel."))

    @commands.command(name="seek", usage="seek <percentage>", help="Seeks to a specific percentage of the song.")
    @blacklist_check()
    @ignore_check()
    @commands.cooldown(1, 3, commands.BucketType.user)
    async def seek(self, ctx: commands.Context, percentage: int):
        if not 1 <= percentage <= 100:
            await ctx.send(view=CV2("Please provide a percentage between 1 and 100."))
            return

        vc = ctx.voice_client
        if not vc or not vc.playing:
            await ctx.send(view=CV2("No song is currently playing."))
            return

        if not ctx.author.voice or ctx.author.voice.channel.id != vc.channel.id:
            await ctx.send(view=CV2("You need to be in the same voice channel as me to use this command."))
            return

        track = vc.current
        target_position = int(track.length * (percentage / 100))  
        if target_position >= track.length and not await self._song_request(ctx=ctx):
            return
        await vc.seek(target_position)

        await ctx.send(view=CV2(f"Seeked to {percentage}% of the current track."))

    @commands.Cog.listener()
    async def on_wavelink_track_start(self, payload: wavelink.TrackStartEventPayload):
        player = payload.player
        if player is None:
            return
        if lavalink_config.legacy_mode():
            track = payload.track
            player._cloudtix_music_inactive = False
            await self._sync_voice_status(player)
            history = track_histories.setdefault(music_history_key(player.guild.id, self.client), [])
            if not history or history[-1] != track:
                history.append(track)
                del history[:-10]
            return
        state = getattr(player, '_cloudtix_play_attempt', None)
        if state:
            if not self._same_attempt(state, payload.track):
                if player.autoplay != wavelink.AutoPlayMode.enabled or payload.track != player.current:
                    return
                state = None
        if state is None:
            state = {'token': None, 'track': payload.track, 'ctx': getattr(player, 'ctx', None),
                     'started': asyncio.Event(), 'progress': asyncio.Event(), 'failed': asyncio.Event(),
                     'waiting': False, 'recovering': False, 'native': True, 'sources': set()}
            player._cloudtix_play_attempt = state
        state['started'].set()
        if payload.track == getattr(player, 'current', None):
            label = 'Startet' if guild_locale.language(player.guild.id) == 'de' else 'Starting'
            await self._set_voice_status(player, f"{VOICE_MUSIC_EMOJI} {label}: {payload.track.title}")
        track = payload.track
        history = track_histories.setdefault(music_history_key(player.guild.id, self.client), [])
        if not history or history[-1] != track:
            history.append(track)
            del history[:-10]

    @commands.Cog.listener()
    async def on_wavelink_track_end(self, payload: wavelink.TrackEndEventPayload):
        player = payload.player
        if player is None:
            return
        # Do this before the first await: Wavelink schedules its own AutoPlay
        # handler concurrently and must not drain the queue on a load error.
        if getattr(payload, 'reason', None) == 'loadFailed':
            player.autoplay = wavelink.AutoPlayMode.disabled
        await self.on_track_end(payload)

    @commands.Cog.listener()
    async def on_wavelink_player_update(self, payload: wavelink.PlayerUpdateEventPayload):
        player = payload.player
        if player is None or not payload.connected or payload.position <= 0:
            return
        state = None if lavalink_config.legacy_mode() else getattr(player, '_cloudtix_play_attempt', None)
        if state and state['started'].is_set() and not state['failed'].is_set() and not state['progress'].is_set() and self._same_attempt(state, player.current):
            state['progress'].set()
            player._cloudtix_music_inactive = False
            await self._sync_voice_status(player)
            if state.get('native') and state['ctx'] is not None:
                try:
                    await self.display_player_embed(player, state['track'], state['ctx'], autoplay=player.autoplay == wavelink.AutoPlayMode.enabled)
                except discord.HTTPException:
                    pass

        if (getattr(player,'_cloudtix_music_panel',None) and getattr(player,'ctx',None)
                and player.current and time.monotonic() >= getattr(player,'_studio_refresh',0)):
            player._studio_refresh = time.monotonic()+15
            settings = await self._settings_for(player.guild.id)
            previous = getattr(player,'_studio_settings',{})
            if not settings.get('ai_music'):
                player._studio_radio = None
            if settings != previous or (settings.get('progress') and not player.paused):
                try:
                    await self.display_player_embed(player,player.current,player.ctx,refresh=True)
                except discord.HTTPException:
                    pass

    @commands.Cog.listener()
    async def on_wavelink_track_exception(self, payload: wavelink.TrackExceptionEventPayload):
        await self._playback_failed(payload)

    @commands.Cog.listener()
    async def on_wavelink_track_stuck(self, payload: wavelink.TrackStuckEventPayload):
        await self._playback_failed(payload)

    # ── Dashboard: Stammkanal, Dauerbetrieb, Playlists ──────────────
    #
    # Diese drei Methoden sind der Teil, den der Musik-Reiter im
    # Dashboard anspricht. Sie stehen hier und nicht in der Route,
    # weil nur dieser Prozess den Sprachkanal halten kann -- ein
    # Browser kann Discord nicht sagen "spiel weiter".

    async def _connect_to(self, channel, *, locked=False, move=True, node=None):
        """All command, picker, dashboard and automatic joins share this lock."""
        guild = channel.guild
        if not locked:
            async with self._voice_lock(guild.id):
                return await self._connect_to(channel, locked=True, move=move, node=node)
        if not self.music_ready():
            return None, lavalink_config.user_message(guild.id)
        existing = guild.voice_client
        if existing is None:
            existing = next((vc for vc in self.client.voice_clients if vc.guild.id == guild.id), None)
        if existing is not None and not isinstance(existing, wavelink.Player):
            return None, "Der Bot betreut gerade den Support-Warteraum."
        try:
            if existing is not None and not self._player_alive(existing):
                async with asyncio.timeout(3):
                    await existing.disconnect(force=True)
                existing = None
            if existing is not None:
                if getattr(existing, '_cloudtix_recovering', False):
                    return None, "The music connection is recovering. Please try again shortly."
                if existing.channel.id != channel.id:
                    if not move:
                        return None, f"You must be connected to {existing.channel.mention} to play."
                    async with asyncio.timeout(self.CONNECT_TIMEOUT):
                        await existing.move_to(channel)
                return existing, None
            permissions = channel.permissions_for(guild.me)
            if not permissions.view_channel or not permissions.connect or not permissions.speak:
                return None, "Dem Bot fehlen Kanal ansehen, Verbinden oder Sprechen. / The bot needs View Channel, Connect and Speak."
            async with self._runtime.reservation(node) as chosen, asyncio.timeout(self.CONNECT_TIMEOUT):
                player = await channel.connect(cls=partial(ManagedVoicePlayer, nodes=[chosen]),
                                               timeout=self.CONNECT_TIMEOUT, self_deaf=False)
            self.mark_joined(guild.id)
            await self._set_voice_status(player, None)
            return player, None
        except Exception as error:
            logging.getLogger('cloudtix.music').warning('event=voice_connect node=%s guild=%s error=%s',
                getattr(node, 'identifier', 'selected'), guild.id, type(error).__name__)
            stale = guild.voice_client
            if isinstance(stale, wavelink.Player) and not self._player_alive(stale):
                try:
                    async with asyncio.timeout(3): await stale.disconnect(force=True)
                except Exception: pass
            return None, "Die Sprachverbindung konnte nicht aufgebaut werden. Bitte Verbindung und Musikserver prüfen. / Voice connection failed; check the music server."

    def _queue_lock(self, player):
        if not hasattr(self, '_queue_locks'): self._queue_locks = {}
        return self._queue_locks.setdefault(player.guild.id, asyncio.Lock())

    async def _queue_add(self, player, tracks):
        items = tracks if isinstance(tracks, list) else [tracks]
        room = max(0, music_search.queue_limit() - len(player.queue))
        accepted = items[:room]
        if accepted: await player.queue.put_wait(accepted)
        return len(accepted)

    async def _resolve_one(self, entry: dict, *, exclude_sources=(), node=None):
        """Einen gespeicherten Eintrag zurueck in einen Lavalink-Titel.

        In der Datenbank stehen nur Angaben, keine Track-Objekte -- die
        lassen sich nicht ablegen. Beim Abspielen muss jeder Eintrag
        also neu aufgeloest werden.

        Zwei Wege, in dieser Reihenfolge:

          1. Ueber die Adresse. Genau, solange sie gueltig ist.
          2. Ueber Titel und Interpret. Eine YouTube-Adresse wird
             ungueltig, sobald das Video geloescht oder gesperrt wird
             -- und `uri` ist bei Lavalink ohnehin optional
             ("Could be None" steht so in wavelink). Ohne diesen
             Rueckfall waere der Titel dann fuer immer verloren,
             obwohl er unter demselben Namen anderswo liegt.

        Gibt (Track, None) oder (None, Grund) zurueck.
        """

        search = partial(music_search.search, node=node)
        uri = str(entry.get("uri") or "").strip()
        title = str(entry.get("title") or "").strip()
        author = str(entry.get("author") or "").strip()

        if not lavalink_config.legacy_mode() and spotify_public.reference(uri) and title and author:
            try:
                result = await spotify_public.audio(entry, search, exclude_sources=exclude_sources)
                return result, None if result else 'keine passende Audioquelle gefunden'
            except spotify_public.PublicSpotifyError:
                raise

        attempts: list[str] = []
        if uri:
            attempts.append(uri)
        if title:
            # Interpret dazu, wenn bekannt -- "Bohemian Rhapsody" allein
            # findet zwanzig Coverversionen.
            attempts.append(f"{title} {author}".strip())

        if not attempts:
            return None, "ohne Adresse und ohne Titel gespeichert"

        last = ""
        for query in attempts:
            try:
                found = await search(query)
            except Exception as error:
                last = type(error).__name__
                if getattr(error, 'status', None) == 429 or "429" in str(error) or "rate" in str(error).lower():
                    # Weitersuchen waere sinnlos, der Knoten bremst.
                    return None, "der Musik-Dienst bremst gerade (429)"
                continue

            if not found:
                last = "nichts gefunden"
                continue

            items = getattr(found, "tracks", None) or list(found)
            if items:
                return items[0], None

        return None, last or "nichts gefunden"

    async def start_playlist(self, guild, channel, tracks, volume=None, *, voice_locked=False):
        """Eine gespeicherte Playlist im Kanal starten.

        Gibt (True, Meldung) oder (False, Grund) zurueck.

        Der erste Titel wird zuerst aufgeloest und sofort gestartet.
        Der Rest folgt im Hintergrund: bei fuenfzig Titeln und je
        200 Millisekunden waeren das sonst zehn Sekunden Stille, bevor
        ueberhaupt etwas passiert.
        """

        player, problem = await self._connect_to(channel, locked=voice_locked)
        if player is None:
            return False, problem

        entries = [e for e in (tracks or []) if isinstance(e, dict)][:spotify_catalogue.playlist_limit()]
        if not entries:
            return False, "Diese Playlist ist leer."

        # Resolve before replacing an existing queue. A bad link or timeout
        # must not erase the songs that were already waiting.
        queue = getattr(player, "queue", None)
        first = None
        skipped: list[str] = []
        rest_from = len(entries)

        try:
            async with asyncio.timeout(45):
                for index, entry in enumerate(entries[:10]):
                    try:
                        track, why = await self._resolve_one(entry, exclude_sources=self._unavailable_sources(player), node=getattr(player, 'node', None))
                    except spotify_public.PublicSpotifyError as error:
                        return False, spotify_public.message(error, guild.id)
                    if track is not None:
                        first = track
                        rest_from = index + 1
                        break
                    skipped.append(f"{entry.get('title') or 'Unbekannt'} ({why})")
        except TimeoutError:
            return False, "Die Titelsuche hat zu lange gedauert; die bisherige Warteschlange bleibt erhalten."

        if first is None:
            # Jetzt sagen, WAS schiefging -- nicht nur, dass es das tat.
            detail = "; ".join(skipped[:3])
            more = f" und {len(skipped) - 3} weitere" if len(skipped) > 3 else ""
            checked = f"ersten {min(10, len(entries))} geprüften" if len(entries) > 10 else str(len(entries))
            return False, (
                f"Keiner der {checked} Titel ließ sich abspielen. "
                f"{detail}{more}"
            )

        if volume is not None:
            try:
                await player.set_volume(int(volume))
            except Exception:
                pass

        was_started_empty = guild.id in self._started_empty
        self._started_empty.add(guild.id)
        try:
            async with self._queue_lock(player):
                if getattr(player, 'paused', False): await player.pause(False)
                if not await self._play_track(player, first):
                    if not was_started_empty: self._started_empty.discard(guild.id)
                    return False, 'Die Audioquelle konnte den Titel nicht starten; die bisherige Warteschlange bleibt erhalten.'
                player._cloudtix_queue_generation = getattr(player, '_cloudtix_queue_generation', 0) + 1
                if queue is not None: queue.clear()
        except Exception as error:
            if not was_started_empty: self._started_empty.discard(guild.id)
            return False, f"Das Abspielen schlug fehl: {type(error).__name__}"

        # Merken, dass hier absichtlich in einen leeren Kanal gestartet
        # wurde -- sonst pausieren die Leerlauf-Waechter binnen fuenf
        # Sekunden wieder. Der Merker faellt weg, sobald jemand den
        # Kanal betritt oder der Bot ihn verlaesst.
        self._started_empty.add(guild.id)

        # Der Rest im Hintergrund. Die Referenz wird gehalten, weil
        # asyncio eine laufende Aufgabe sonst wegsammeln kann.
        remaining = entries[rest_from:]
        if remaining:
            player._cloudtix_queue_loading = getattr(player, '_cloudtix_queue_loading', 0) + 1
            task = asyncio.create_task(
                self._fill_queue(player, remaining, generation=getattr(player, '_cloudtix_queue_generation', 0)),
                name=f"music-fill-{guild.id}",
            )
            self._retain_fill(task)

        note = ""
        if skipped:
            note = f" {len(skipped)} übersprungen."
        return True, f"Läuft: {first.title}.{note}"

    async def _fill_queue(self, player, entries: list[dict], *, generation=None) -> None:
        """Die restlichen Titel nachladen, waehrend der erste laeuft."""

        queue = getattr(player, "queue", None)
        if queue is None:
            return

        if generation is None: generation = getattr(player, '_cloudtix_queue_generation', 0)
        try:
            async with asyncio.timeout(180):
                for entry in entries:
                    if generation != getattr(player, '_cloudtix_queue_generation', 0): return
                    # Abbrechen, wenn der Bot inzwischen weg ist -- sonst
                    # fuellen wir die Warteschlange eines toten Spielers.
                    if not getattr(player, "connected", True):
                        return
                    if getattr(player, '_cloudtix_playback_blocked', False):
                        return
                    try:
                        track, _why = await self._resolve_one(entry, exclude_sources=self._unavailable_sources(player), node=getattr(player, 'node', None))
                    except spotify_public.PublicSpotifyError:
                        logging.getLogger(__name__).warning('Saved Spotify queue loading paused by audio provider')
                        return
                    if track is None:
                        continue
                    try:
                        async with self._queue_lock(player):
                            if generation != getattr(player, '_cloudtix_queue_generation', 0): return
                            if not await self._queue_add(player, track): return
                            if not getattr(player, 'playing', False):
                                if not await self._play_track(player, await player.queue.get_wait(), getattr(player, 'ctx', None)): return
                    except Exception:
                        return
        finally:
            player._cloudtix_queue_loading = max(0, getattr(player, '_cloudtix_queue_loading', 1) - 1)

    @commands.Cog.listener("on_voice_state_update")
    async def music_resume_on_join(self, member, before, after):
        """Sofort weiterspielen, sobald wieder jemand da ist.

        Die Schleife oben pruefte alle fuenf Sekunden -- das reicht,
        um den Bot nicht in einen leeren Kanal spielen zu lassen, ist
        aber als *Reaktion* traege: man kommt herein und es bleibt
        noch einen Moment still.

        Hier haengt es am Ereignis selbst. Der Kanal wird trotzdem
        nachgezaehlt, statt dem Ereignis zu vertrauen: `after.channel`
        sagt nur, wohin diese eine Person gegangen ist.
        """

        if member.bot:
            return
        if after.channel is None:
            return

        guild = member.guild

        # Unter Schloss: `music_autostart` haengt am selben Ereignis
        # und wuerde sonst gleichzeitig die Liste neu anwerfen.
        async with self._voice_lock(guild.id):
            if guild.id not in self._paused_empty:
                return

            player = None
            for client in self.client.voice_clients:
                if client.guild.id == guild.id and isinstance(client, wavelink.Player):
                    player = client
                    break

            channel = getattr(player, "channel", None) if player else None
            if channel is None or channel.id != after.channel.id:
                return

            # `_update_voice_state` laeuft VOR dem Dispatch -- die
            # Person steht also schon in den Voice-States.
            if self._humans_in(channel) <= 0:
                return

            self._paused_empty.discard(guild.id)
            self._started_empty.discard(guild.id)
            self._idle_since.pop(guild.id, None)
            try:
                if getattr(player, "paused", False):
                    await player.pause(False)
                    await self.refresh_player(player)
            except Exception:
                pass

    @commands.Cog.listener("on_voice_state_update")
    async def music_pause_on_empty(self, member, before, after):
        """Sofort anhalten, wenn der Letzte geht.

        Getrennt vom Beitritt, weil die Frage eine andere ist: hier
        zaehlt der Kanal, den jemand *verlassen* hat.
        """

        if member.bot:
            return
        if before.channel is None:
            return
        if after.channel is not None and after.channel.id == before.channel.id:
            return

        guild = member.guild

        async with self._voice_lock(guild.id):
            player = None
            for client in self.client.voice_clients:
                if client.guild.id == guild.id and isinstance(client, wavelink.Player):
                    player = client
                    break

            channel = getattr(player, "channel", None) if player else None
            if channel is None or channel.id != before.channel.id:
                return

            # Dauerbetrieb heisst: spielen, egal ob jemand zuhoert.
            try:
                settings = await self._settings_for(guild.id)
            except Exception:
                return
            if settings.get("stay_forever"):
                return

            if self._humans_in(channel) > 0:
                return

            if guild.id in self._paused_empty:
                return
            # Ausdruecklich in einen leeren Kanal gestartet: nicht
            # dazwischenfunken. Siehe check_inactivity.
            if guild.id in self._started_empty:
                return

            try:
                if getattr(player, "playing", False) and not getattr(
                    player, "paused", False
                ):
                    await player.pause(True)
                    await self.refresh_player(player)
                    self._paused_empty.add(guild.id)
            except Exception:
                pass

    @commands.Cog.listener("on_voice_state_update")
    async def music_autostart(self, member, before, after):
        """Startliste anwerfen, sobald jemand den Stammkanal betritt.

        Nur beim *Betreten*: `after.channel` ist der Stammkanal und
        `before.channel` war es nicht. Ohne diese zweite Bedingung
        loeste jede Aenderung im Kanal aus -- auch Stummschalten, das
        ebenfalls ein `on_voice_state_update` ist.
        """

        if member.bot:
            return
        if after.channel is None:
            return
        if before.channel is not None and before.channel.id == after.channel.id:
            return

        guild = member.guild

        # Unter demselben Schloss wie `music_resume_on_join`: sonst
        # wirft dieser Behandler die Liste neu an, waehrend der andere
        # gerade an der alten Stelle fortsetzt.
        async with self._voice_lock(guild.id):
            await self._maybe_autostart(guild, after.channel)

    async def _maybe_autostart(self, guild, channel) -> None:
        """Die Startliste anwerfen -- wenn wirklich nichts laeuft."""

        try:
            settings = await self._settings_for(guild.id)
        except Exception:
            return

        if not settings.get("autostart"):
            return
        if not settings.get("channel_id"):
            return
        if int(settings["channel_id"]) != channel.id:
            return
        if not settings.get("autostart_playlist"):
            return

        # Laeuft schon etwas, nicht dazwischenfunken.
        #
        # `playing` allein reicht nicht: ein PAUSIERTER Spieler meldet
        # ebenfalls False. Der Autostart hielt ihn deshalb fuer
        # untaetig und rief `start_playlist()` -- die leert die
        # Warteschlange und beginnt von vorne.
        #
        # Beim Beitritt laufen `music_resume_on_join` und dieser
        # Behandler gleichzeitig los: der eine wollte an der alten
        # Stelle weitermachen, der andere warf die Liste neu an. Wer
        # zuerst fertig war, entschied. Genau das war das gemeldete
        # Durcheinander.
        for client in self.client.voice_clients:
            if client.guild.id != guild.id:
                continue
            if not isinstance(client, wavelink.Player):
                return
            if getattr(client, "playing", False):
                return
            if getattr(client, "paused", False):
                return
            # Auch ein Spieler mit gefuellter Warteschlange arbeitet
            # noch -- er wartet nur zwischen zwei Titeln.
            queue = getattr(client, "queue", None)
            if queue is not None:
                try:
                    if len(queue) > 0:
                        return
                except TypeError:
                    pass

        try:
            from api.db_manager import db_manager
            from utils import music_store

            connection = await db_manager.get_connection(music_store.DB_PATH)
            await music_store.ensure_schema(connection)
            playlist = await music_store.get_playlist(
                connection, guild.id, int(settings["autostart_playlist"])
            )
        except Exception:
            return

        if not playlist or not playlist["tracks"]:
            return

        await self.start_playlist(
            guild, channel, playlist["tracks"], settings.get("volume"), voice_locked=True
        )
