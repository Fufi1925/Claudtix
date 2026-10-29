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

"""
Haelt die Teamliste aktuell.

Zwei Wege, bewusst beide
------------------------
1. **Auf Ereignisse hoeren.** Bekommt jemand eine Rolle, wird die
   Liste ein paar Sekunden spaeter neu geschrieben. Das ist der
   schnelle Weg -- und der, der sich fuer den Nutzer nach "live"
   anfuehlt.

2. **Alle 15 Minuten nachsehen.** Nicht als Ersatz, sondern als Netz
   darunter. Ein Neustart mitten in einer Aenderung, ein verpasstes
   Gateway-Ereignis, ein Mitglied, das nicht im Zwischenspeicher war:
   dann stuende die Liste sonst dauerhaft falsch da, ohne dass es
   jemand merkt.

Warum auf mehrere Ereignisse gehoert wird
-----------------------------------------
`on_member_update` deckt den Hauptfall ab (Rolle bekommen oder
verloren). Aber:

  * `on_member_remove` -- wer den Server verlaesst, verschwindet ohne
    ein Update-Ereignis.
  * `on_guild_role_delete` -- eine geloeschte Rolle laesst eine leere
    Gruppe zurueck.
  * `on_guild_role_update` -- eine umbenannte Rolle braucht eine neue
    Ueberschrift, wenn die Gruppe keine eigene Beschriftung hat.

Ohne diese drei blieben genau die Faelle stehen, bei denen jemand
zusieht und sich fragt, warum sich nichts tut.
"""

import asyncio

import discord
from discord.ext import commands, tasks

from core import Cog, universitybot
from utils import teamlist_render as renderer
from utils import teamlist_store as store
from utils.runtime_faults import Faults


class TeamList(Cog):
    def __init__(self, client: universitybot):
        self.client = client
        self._reading = {}
        self._faults = Faults()
        self._render_faults = Faults()
        self.refresh_loop.start()

    def cog_unload(self):
        self.refresh_loop.cancel()
        renderer.cancel_pending(list(renderer._pending))
        for task in self._reading.values():
            task.cancel()
        self._reading.clear()

    # ── Der Hauptfall: eine Rolle kommt oder geht ────────────────

    @commands.Cog.listener()
    async def on_member_update(self, before: discord.Member, after: discord.Member):
        # Rollen und Anzeigenamen bestimmen Inhalt und Sortierung.
        if set(before.roles) == set(after.roles) and before.display_name == after.display_name:
            return

        await self._maybe_refresh(after.guild)

    @commands.Cog.listener()
    async def on_member_join(self, member):
        await self._maybe_refresh(member.guild)

    @commands.Cog.listener()
    async def on_user_update(self, before, after):
        if before.name != after.name:
            for guild in self.client.guilds:
                if guild.get_member(after.id):
                    await self._maybe_refresh(guild)

    @commands.Cog.listener()
    async def on_presence_update(self, before, after):
        if before.status != after.status:
            await self._maybe_refresh(after.guild, presence_only=True)

    @commands.Cog.listener()
    async def on_member_remove(self, member: discord.Member):
        # Wer den Server verlaesst, loest kein Update aus -- taucht
        # aber weiter in der Liste auf, bis jemand nachsieht.
        await self._maybe_refresh(member.guild)

    @commands.Cog.listener()
    async def on_guild_role_delete(self, role: discord.Role):
        await self._maybe_refresh(role.guild)

    @commands.Cog.listener()
    async def on_guild_role_update(self, before: discord.Role, after: discord.Role):
        # Rollenname und Farbe erscheinen in Ausgabe und Vorschau.
        if before.name == after.name and before.colour == after.colour:
            return
        await self._maybe_refresh(after.guild)

    async def _maybe_refresh(self, guild, *, presence_only=False) -> None:
        """Auffrischen -- aber nur, wenn dieser Server eine Liste hat.

        Die Pruefung ist billig (eine Zeile aus einer kleinen Tabelle)
        und spart bei allen anderen Servern den ganzen Aufbau.
        """

        if guild is None:
            return

        # Share only an IN-FLIGHT read. Every later event sees fresh settings;
        # there is no TTL cache that can outlive a dashboard configuration save.
        reading = self._reading.get(guild.id)
        if reading is None:
            async def read():
                async with store.connection() as db:
                    return await store.get_config(db, int(guild.id))
            reading = asyncio.create_task(read())
            self._reading[guild.id] = reading
            def finished(task):
                if self._reading.get(guild.id) is task:
                    self._reading.pop(guild.id, None)
                if not task.cancelled():
                    task.exception()  # Retrieve failures even if all callers cancelled.
            reading.add_done_callback(finished)
        try:
            config = await asyncio.shield(reading)
        except Exception as error:
            if self._faults.failed(guild.id, (type(error).__name__, str(error))):
                print(f"[teamlist] {guild.id}: Konnte Einstellungen nicht lesen: {error}")
            return
        self._faults.success(guild.id)

        if not config.get("enabled") or not config.get("channel_id"):
            return
        if presence_only and not config.get("show_status"):
            return

        # `schedule` sammelt mehrere Aenderungen zu einer Auffrischung.
        renderer.schedule(self.client, int(guild.id))

    # ── Das Netz darunter ────────────────────────────────────────

    @tasks.loop(seconds=store.REFRESH_SECONDS)
    async def refresh_loop(self):
        """Alle eingeschalteten Teamlisten neu schreiben."""
        if not hasattr(self, '_render_faults'):
            self._render_faults = Faults()

        try:
            async with store.connection() as db:
                guild_ids = await store.all_enabled(db)
        except Exception as error:
            from database.resilience import unavailable, report_unavailable
            if unavailable(error):
                report_unavailable()
            elif self._render_faults.failed('round', (type(error).__name__, str(error))):
                print(f"[teamlist] Auffrischungsrunde fehlgeschlagen: {error}")
            return
        self._render_faults.success('round')

        from utils import guild_modules
        for guild_id in guild_ids:
            if self.client.get_guild(int(guild_id)) is None:
                continue  # Retain saved settings for rejoin; no repeated failed render.
            if not guild_modules.is_enabled(guild_id, "teamlist"):
                continue
            try:
                result = await renderer.refresh_guild(self.client, guild_id)
                if not result.get("ok"):
                    if self._render_faults.failed(guild_id, ('result', result.get('reason', ''))):
                        print(f"[teamlist] {guild_id}: {result.get('reason', '')}")
                else:
                    self._render_faults.success(guild_id)
            except Exception as error:
                # Ein Server, der nicht geht, darf die anderen nicht
                # aufhalten.
                from database.resilience import unavailable, report_unavailable
                if unavailable(error):
                    report_unavailable()
                elif self._render_faults.failed(guild_id, (type(error).__name__, str(error))):
                    print(f"[teamlist] {guild_id}: {error}")
            # Kurz Luft holen: bei fuenfzig Servern waeren fuenfzig
            # Bearbeitungen am Stueck ein Fall fuer Discords Bremse.
            await asyncio.sleep(1.0)

    @refresh_loop.before_loop
    async def before_refresh(self):
        # Ohne das laeuft die erste Runde, bevor der Bot seine Server
        # kennt -- und findet keinen einzigen.
        await self.client.wait_until_ready()


# Kein eigenes `setup()`: dieses Paket laedt seine Cogs ueber
# `cogs/__init__.py`, das jeden einzeln importiert und per `add_cog`
# anmeldet. Ein `setup()` hier waere tote Schnittstelle -- und der Cog
# waere trotzdem nicht geladen, weil discord.py nur das Paket
# `cogs` als Erweiterung kennt.
