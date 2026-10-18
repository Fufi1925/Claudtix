"""Private maintenance trigger; ordinary owner/admin roles do not grant it."""
import asyncio
from collections import Counter
import io
import time

import discord
from discord.ext import commands
from utils import system_self_test as checks
from utils.panels import Panel

TOTAL_TIMEOUT = 360
STATUS_INTERVAL = 8

class SystemSelfTest(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.running = False
        self.last_started = -60.0

    @commands.command(name='test-all', hidden=True)
    @commands.check(lambda ctx: ctx.author.id == checks.USER_ID)
    async def test_all(self, ctx):
        await self.run_for(ctx.message)

    async def run_for(self, message):
        if message.author.id != checks.USER_ID or message.author.bot:
            return
        if self.running or time.monotonic()-self.last_started < 60:
            return await message.reply(view=Panel('Gesamtcheck', 'Ein Check läuft bereits oder wurde gerade gestartet.'), allowed_mentions=discord.AllowedMentions.none())
        self.running = True
        self.last_started = time.monotonic()
        status = None
        heartbeat = None
        audit = None
        try:
            starting = Panel('Gesamtcheck läuft', 'Prüfe alle geladenen Module, registrierten Befehle und Panels. Funktionstests laufen mit getrennten Daten und ohne Netzwerkzugang.')
            try:
                status = await asyncio.wait_for(message.reply(view=starting, allowed_mentions=discord.AllowedMentions.none()), 20)
            except (discord.Forbidden, TimeoutError):
                status = await asyncio.wait_for(message.author.send(view=starting, allowed_mentions=discord.AllowedMentions.none()), 20)
            latest = ('Bestandsaufnahme', 0, 0)
            started_at = time.monotonic()
            async def progress(phase, current, total):
                nonlocal latest
                latest = (phase, current, total)
            async def update_status():
                while True:
                    phase, current, total = latest
                    elapsed = int(time.monotonic()-started_at)
                    try:
                        await asyncio.wait_for(status.edit(view=Panel('Gesamtcheck läuft', phase,
                            f'Testdateien: {current}/{total}' if total else 'Bestandsaufnahme',
                            f'Laufzeit: {elapsed//60}:{elapsed%60:02d} · Gesamtlimit: 6 Minuten')), 5)
                    except (discord.HTTPException, TimeoutError):
                        pass
                    await asyncio.sleep(STATUS_INTERVAL)
            heartbeat = asyncio.create_task(update_status())
            try:
                audit = asyncio.create_task(checks.run(self.bot, message.guild, progress))
                audit.add_done_callback(lambda task: None if task.cancelled() else task.exception())
                done, _ = await asyncio.wait({audit}, timeout=TOTAL_TIMEOUT)
                if not done:
                    audit.cancel()
                    raise TimeoutError('Gesamtlimit von sechs Minuten erreicht')
                report = audit.result()
            except Exception as error:
                report = {'errors':[{'phase':'report', 'error':type(error).__name__}], 'tests':[], 'coverage_notice':'Gesamtcheck abgebrochen; keine erfolgreiche Vollprüfung.'}
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
            counts = Counter(item['status'] for item in report['tests'])
            panel_counts = Counter(item['status'] for item in report.get('panels', []))
            functions = [function for module in report.get('source_modules', []) for function in module.get('functions', [])]
            called = sum(function['execution']=='called_in_isolated_test' for function in functions)
            name, payload = checks.attachment(report)
            result = Panel('Gesamtcheck abgeschlossen',
                'Zeitlimit oder Prüfungsfehler: siehe Fehlerabschnitt der Datei.' if report['errors'] else 'Prüflauf beendet.',
                f"Testdateien: **{counts['pass']} bestanden**, **{counts['fail']} fehlgeschlagen**, **{counts['timeout']} Zeitüberschreitungen**, **{counts['warning']} Warnungen**, **{counts['not_executed']} nicht ausgeführt**.",
                f"Geladene Module: **{len(report.get('runtime', {}).get('cogs', []))}** · registrierte Befehle: **{len(report.get('runtime', {}).get('commands', []))}** · geprüfte Panel-Nachrichten: **{len(report.get('panels', []))}**.",
                f"Server-Panels: **{panel_counts['pass']} geprüft**, **{panel_counts['fail']} Fehler**, **{panel_counts['warning']} Warnungen**. Funktionsaufrufe in den isolierten Tests: **{called}/{len(functions)}** erfasst.",
                'Der Bericht enthält alle geprüften Module, Befehle, Funktionen und Panels. Registrierung/Syntax ist getrennt von Funktionstests ausgewiesen. Echte Moderationsaktionen werden nicht automatisch ausgeführt.',
                tone='warning' if report['errors'] or any(counts[key] for key in ('fail','timeout','warning','not_executed')) else 'info')
            result.children[0].add_item(discord.ui.File('attachment://'+name))
            file = discord.File(io.BytesIO(payload), filename=name)
            try:
                await asyncio.wait_for(message.reply(view=result, file=file, allowed_mentions=discord.AllowedMentions.none()), 20)
            except (discord.Forbidden, TimeoutError):
                file.reset()
                await asyncio.wait_for(message.author.send(view=result, file=file, allowed_mentions=discord.AllowedMentions.none()), 20)
            finally:
                file.close()
            try:
                await asyncio.wait_for(status.edit(view=Panel('Gesamtcheck beendet', 'Auswertung und Testdatei stehen in der Ergebnisnachricht.')), 5)
            except (discord.HTTPException, TimeoutError):
                pass
        finally:
            for task in (heartbeat, audit):
                if task is not None and not task.done():
                    task.cancel()
            self.running = False
