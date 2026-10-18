"""Private maintenance trigger; ordinary owner/admin roles do not grant it."""
import asyncio
from collections import Counter
import io
import time

import discord
from discord.ext import commands
from utils import system_self_test as checks
from utils.panels import Panel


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
        try:
            starting = Panel('Gesamtcheck läuft', 'Prüfe alle geladenen Module, registrierten Befehle und Panels. Funktionstests laufen mit getrennten Daten und ohne Netzwerkzugang.')
            try:
                status = await message.reply(view=starting, allowed_mentions=discord.AllowedMentions.none())
            except discord.Forbidden:
                status = await message.author.send(view=starting, allowed_mentions=discord.AllowedMentions.none())
            last_edit = 0
            async def progress(phase, current, total):
                nonlocal last_edit
                if time.monotonic()-last_edit < 8:
                    return
                last_edit = time.monotonic()
                try:
                    await status.edit(view=Panel('Gesamtcheck läuft', phase, f'Testdateien: {current}/{total}' if total else 'Bestandsaufnahme'))
                except discord.HTTPException:
                    pass
            try:
                report = await checks.run(self.bot, message.guild, progress)
            except Exception as error:
                report = {'errors':[{'phase':'report', 'error':type(error).__name__}], 'tests':[], 'coverage_notice':'Gesamtcheck abgebrochen; keine erfolgreiche Vollprüfung.'}
            counts = Counter(item['status'] for item in report['tests'])
            panel_counts = Counter(item['status'] for item in report.get('panels', []))
            functions = [function for module in report.get('source_modules', []) for function in module.get('functions', [])]
            called = sum(function['execution']=='called_in_isolated_test' for function in functions)
            name, payload = checks.attachment(report)
            result = Panel('Gesamtcheck abgeschlossen',
                f"Testdateien: **{counts['pass']} bestanden**, **{counts['fail']} fehlgeschlagen**, **{counts['timeout']} Zeitüberschreitungen**, **{counts['warning']} Warnungen**, **{counts['not_executed']} nicht ausgeführt**.",
                f"Geladene Module: **{len(report.get('runtime', {}).get('cogs', []))}** · registrierte Befehle: **{len(report.get('runtime', {}).get('commands', []))}** · geprüfte Panel-Nachrichten: **{len(report.get('panels', []))}**.",
                f"Server-Panels: **{panel_counts['pass']} geprüft**, **{panel_counts['fail']} Fehler**, **{panel_counts['warning']} Warnungen**. Funktionsaufrufe in den isolierten Tests: **{called}/{len(functions)}** erfasst.",
                'Der Bericht enthält alle geprüften Module, Befehle, Funktionen und Panels. Registrierung/Syntax ist getrennt von Funktionstests ausgewiesen. Echte Moderationsaktionen werden nicht automatisch ausgeführt.',
                tone='warning' if report['errors'] or any(counts[key] for key in ('fail','timeout','warning','not_executed')) else 'info')
            result.children[0].add_item(discord.ui.File('attachment://'+name))
            file = discord.File(io.BytesIO(payload), filename=name)
            try:
                await message.reply(view=result, file=file, allowed_mentions=discord.AllowedMentions.none())
            except discord.Forbidden:
                file.reset()
                await message.author.send(view=result, file=file, allowed_mentions=discord.AllowedMentions.none())
            finally:
                file.close()
            await status.edit(view=Panel('Gesamtcheck beendet', 'Auswertung und Testdatei stehen in der Ergebnisnachricht.'))
        finally:
            self.running = False
