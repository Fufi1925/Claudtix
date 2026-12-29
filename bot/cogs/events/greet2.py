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

import contextlib

import aiohttp
import discord
import aiosqlite
import asyncio
from discord.ext import commands

from utils import greet_extras, greet_render, welcome_card
from utils.greeting_defaults import BANNER_DIR, banner_file

# Groessengrenze fuer ein eigenes Hintergrundbild. Acht Megabyte sind
# grosszuegig fuer ein Banner und klein genug, dass ein Versehen den
# Speicher nicht sprengt.
MAX_BACKGROUND_BYTES = 8 * 1024 * 1024

class greet(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.join_queue = {}
        self.processing = set()

    async def cog_load(self):
        from utils import db_paths
        from utils.greeting_defaults import apply_card_defaults
        async with db_paths.connect("db/welcome.db") as db:
            await apply_card_defaults(db)
        async with db_paths.connect(greet_extras.GREET_DB) as db:
            await greet_extras.ensure_schema(db)
            await apply_card_defaults(db, "leave")

    @commands.Cog.listener()
    async def on_member_join(self, member):
        if member.guild.id not in self.join_queue:
            self.join_queue[member.guild.id] = []
        self.join_queue[member.guild.id].append(member)
        if member.guild.id not in self.processing:
            self.processing.add(member.guild.id)
            await self.process_queue(member.guild)

    async def _fetch_image(self, url: str) -> bytes | None:
        """Ein eigenes Hintergrundbild laden.

        Mit Groessen- und Zeitgrenze: eine Adresse, die 80 MB liefert
        oder nie antwortet, darf die Begruessung nicht aufhalten.
        """
        if not url:
            return None
        try:
            timeout = aiohttp.ClientTimeout(total=6)
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(url) as antwort:
                    if antwort.status != 200:
                        return None
                    laenge = antwort.headers.get("Content-Length")
                    if laenge and int(laenge) > MAX_BACKGROUND_BYTES:
                        return None
                    daten = await antwort.content.read(MAX_BACKGROUND_BYTES + 1)
                    if len(daten) > MAX_BACKGROUND_BYTES:
                        return None
                    return daten
        except Exception:
            return None

    async def build_banner(
        self, member, *, kind: str = "welcome", extras: dict | None = None
    ) -> discord.File | None:
        """Das Bild zur Begruessung oder zum Abschied, oder None.

        Jeder Schritt kann scheitern -- Pillow fehlt, der Avatar-Download
        laeuft in einen Timeout, das Bild ist kaputt -- und keiner davon
        darf die Begruessung verhindern. Deshalb faengt jede Stufe fuer
        sich ab statt einmal ganz aussen.

        ``extras`` kommt aus ``utils/greet_extras.py``: dort steht, ob
        das Bild ueberhaupt gewuenscht ist und ob ein eigener
        Hintergrund hinterlegt wurde.
        """

        if extras is None:
            extras = await greet_extras.get(member.guild.id)

        # Der Schalter. Vorher ging das Banner immer mit, sobald eine
        # Begruessung eingestellt war -- abstellen ging nicht.
        an = extras.get(
            "welcome_image_enabled" if kind == "welcome" else "leave_image_enabled",
            True,
        )
        if not an:
            return None

        # Standard cards are prebuilt real GIFs using our original cloud loop.
        # No avatar HTTP request or Pillow render is required for this path.
        background_url = extras.get("welcome_image_url" if kind == "welcome" else "leave_image_url", "")
        if not background_url:
            path = BANNER_DIR / banner_file(kind, member.guild.id)
            try:
                return discord.File(path, filename=path.name)
            except OSError:
                return None

        avatar_bytes = None
        try:
            asset = getattr(member, "display_avatar", None)
            if asset is not None:
                # Discord liefert bis 4096; 256 reicht fuer 168 Pixel
                # Darstellung und laedt deutlich schneller.
                with contextlib.suppress(Exception):
                    avatar_bytes = await asyncio.wait_for(
                        asset.replace(size=256, format="png").read(), timeout=5
                    )
        except Exception:
            avatar_bytes = None

        guild = member.guild
        accent = 0x3B82F6
        try:
            # Die Farbe der Bot-Rolle, damit das Banner zum Server passt.
            me = guild.me
            if me is not None and me.colour.value:
                accent = me.colour.value
        except Exception:
            pass

        try:
            # Pillow rechnet ein paar hundert Millisekunden und blockiert
            # dabei die Event-Loop. Bei einer Beitrittswelle stockt sonst
            # der ganze Bot, also in einen Thread damit.
            hintergrund = await self._fetch_image(
                extras.get(
                    "welcome_image_url" if kind == "welcome" else "leave_image_url",
                    "",
                )
            )

            anzahl = guild.member_count or len(guild.members)
            if kind == "welcome":
                beschriftung = "WELCOME"
                unterzeile = None
                zaehler = None
            else:
                beschriftung = "GOODBYE"
                unterzeile = f"has left {guild.name}"
                zaehler = f"{anzahl:,} members remaining"

            buffer = await asyncio.to_thread(
                welcome_card.render,
                name=member.display_name,
                avatar_bytes=avatar_bytes,
                guild_name=guild.name,
                member_count=anzahl,
                accent=accent,
                background_bytes=hintergrund,
                label=beschriftung,
                subtitle=unterzeile,
                counter_text=zaehler,
            )
        except Exception:
            return None

        if buffer is None:
            return None
        dateiname = "welcome.png" if kind == "welcome" else "goodbye.png"
        return discord.File(buffer, filename=dateiname)

    async def process_queue(self, guild):
        while self.join_queue[guild.id]:
            member = self.join_queue[guild.id].pop(0)
            async with aiosqlite.connect("db/welcome.db") as db:
                async with db.execute("SELECT welcome_type, welcome_message, channel_id, embed_data, auto_delete_duration FROM welcome WHERE guild_id = ?", (guild.id,)) as cursor:
                    row = await cursor.fetchone()
            if row is None:
                continue
            welcome_type, welcome_message, channel_id, embed_data, auto_delete_duration = row
            welcome_channel = self.bot.get_channel(channel_id)
            if not welcome_channel:
                continue

            # Actual greetings and previews share the same V2 message payload.
            config = {"welcome_type": welcome_type, "welcome_message": welcome_message, "embed_data": embed_data}
            extras = await greet_extras.get(guild.id)
            config["layout"] = extras.get("welcome_layout")
            banner = await self.build_banner(member, extras=extras)
            payload = greet_render.message_payload(config, member, banner)
            if not payload:
                continue
            try:
                sent_message = await welcome_channel.send(**payload)
                if auto_delete_duration:
                    await sent_message.delete(delay=auto_delete_duration)
            except discord.Forbidden:
                continue
            except discord.HTTPException as e:
                if e.code == 50035 or e.status == 429:
                    await asyncio.sleep(1)
                    self.join_queue[guild.id].append(member)
                    continue
            await asyncio.sleep(2)
        self.processing.remove(guild.id)

    # ── Abschied ─────────────────────────────────────────────────────
    #
    # Den gab es bisher nicht: `on_member_remove` wurde in diesem Cog
    # nirgends behandelt. Aufgebaut wie die Begruessung, damit sich
    # beides gleich verhaelt -- gleiche Platzhalter, gleiche Karte,
    # gleicher Schalter fuers Bild.

    @commands.Cog.listener()
    async def on_member_remove(self, member):
        # Bots kommen und gehen staendig; darueber will niemand eine
        # Nachricht im Kanal.
        if getattr(member, "bot", False):
            return

        guild = member.guild
        if guild is None:
            return

        try:
            extras = await greet_extras.get(guild.id)
        except Exception:
            return

        if not extras.get("leave_enabled"):
            return

        kanal_id = extras.get("leave_channel_id") or 0
        if not kanal_id:
            return
        kanal = self.bot.get_channel(int(kanal_id))
        if kanal is None:
            return

        banner = await self.build_banner(member, kind="leave", extras=extras)
        try:
            await kanal.send(**greet_extras.message_payload(extras, member, banner))
        except (discord.Forbidden, discord.HTTPException):
            # Kein Recht im Kanal oder Discord lehnt ab -- ein
            # Abschiedsgruss ist das nicht wert, den Listener platzen zu
            # lassen.
            return
