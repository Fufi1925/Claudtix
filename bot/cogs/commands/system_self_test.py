"""Private maintenance trigger; ordinary owner/admin roles do not grant it."""
import asyncio
from collections import Counter
import io
import logging
import math
import uuid
import time

import discord
from discord.ext import commands
from utils import system_self_test as checks
from utils.panels import Panel
from utils.self_test_process import bounded_work

TOTAL_TIMEOUT = 720
STATUS_INTERVAL = 8
log = logging.getLogger(__name__)

class SystemSelfTest(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.running = False
        self.last_started = -60.0
        self.job = None
        self.pending_delivery = None
        self.last_server_check = float("-inf")

    @commands.command(name='test-all', hidden=True)
    @commands.check(lambda ctx: checks.authorized(ctx.author.id))
    async def test_all(self, ctx):
        await self.start_for(ctx.message)

    async def check_test_server(self, message):
        guild = message.guild
        if guild is None or guild.id != checks.TEST_SERVER_ID or message.author.bot:
            return
        if message.author.id != guild.owner_id:
            return

        now = time.monotonic()
        if now - self.last_server_check < 15:
            return
        self.last_server_check = now

        from database import runtime, store
        from utils.lavalink_config import diagnostic

        latency = self.bot.latency
        ping = f"{latency * 1000:.0f} ms" if math.isfinite(latency) else "unbekannt"
        music = diagnostic()
        voice_channels = []
        if guild.me is not None:
            for channel in guild.voice_channels:
                permissions = channel.permissions_for(guild.me)
                if permissions.view_channel and permissions.connect and permissions.speak:
                    voice_channels.append(channel)
        voice = (f"{len(voice_channels)} nutzbar, z. B. <#{voice_channels[0].id}>"
                 if voice_channels else "kein Kanal mit Ansehen, Verbinden und Sprechen")

        def storage_ready():
            if not runtime.enabled():
                return "PostgreSQL-Modus inaktiv"
            with store.pool().connection(timeout=2) as db:
                db.execute("SET TRANSACTION READ ONLY")
                db.execute("SET LOCAL statement_timeout = 2000")
                return "bereit" if store.ready(db) else "nicht bereit"

        try:
            storage = await bounded_work(storage_ready, timeout=5)
        except Exception as error:
            storage = f"Prüfung fehlgeschlagen ({type(error).__name__})"

        await message.reply(view=Panel("CloudTIX-Testserver",
            f"Discord-Gateway: {'bereit' if self.bot.is_ready() else 'nicht bereit'} · {ping}",
            f"Module: {len(self.bot.cogs)} · PostgreSQL: {storage}",
            f"Lavalink: {music['detail']}",
            f"Sprachkanäle: {voice}",
            "Sprachrechte und Node-Status geprüft. Hörbare Wiedergabe separat im Sprachkanal testen.",
            "Für den vollständigen Bericht: >test-all mit dem freigeschalteten Bot-Owner-Konto."),
            allowed_mentions=discord.AllowedMentions.none())

    async def start_for(self, message):
        """A gateway event owns the trigger, not the lifetime of this job."""
        if not checks.authorized(message.author.id) or message.author.bot:
            return
        if self.job is not None and not self.job.done():
            return await self._busy(message)
        self.job = asyncio.create_task(self.run_for(message), name='cloudtix-test-all')
        self.job.add_done_callback(self._job_finished)
        # Start the response without keeping the gateway event open for minutes.
        await asyncio.sleep(0)

    def _job_finished(self, task):
        if not task.cancelled() and task.exception() is not None:
            error = task.exception()
            log.error('[test-all] supervised job failed', exc_info=(type(error),error,error.__traceback__))

    def cog_unload(self):
        if self.job is not None and not self.job.done():
            self.job.cancel()

    async def _busy(self, message):
        try:
            await asyncio.wait_for(message.reply(view=Panel('Gesamtcheck',
                'Ein Check läuft bereits oder wurde gerade gestartet.'),
                allowed_mentions=discord.AllowedMentions.none()), 5)
        except (discord.HTTPException, TimeoutError):
            pass

    async def _send(self, message, **kwargs):
        """Deleted trigger messages and failed replies must not lose the report."""
        destinations = [message.reply]
        channel = getattr(message, 'channel', None)
        if channel is not None:
            destinations.append(channel.send)
        author_send = getattr(message.author, 'send', None)
        if author_send is not None:
            destinations.append(author_send)
        for destination in destinations:
            # Every attempt gets a new File: a failed HTTP request may have
            # closed the previous upload stream.
            arguments = dict(kwargs)
            upload = arguments.pop('upload', None)
            file = None
            if upload:
                name, payload = upload
                file = arguments['file'] = discord.File(io.BytesIO(payload), filename=name)
            try:
                return await asyncio.wait_for(destination(**arguments,
                    allowed_mentions=discord.AllowedMentions.none()), 20)
            except (discord.HTTPException, TimeoutError) as error:
                log.warning('[test-all] delivery attempt failed: %s', type(error).__name__)
            finally:
                if file is not None:
                    file.close()
        raise RuntimeError('Test report delivery unavailable')

    async def run_for(self, message):
        if not checks.authorized(message.author.id) or message.author.bot:
            return
        if self.running or (self.pending_delivery is None and time.monotonic()-self.last_started < 60):
            return await self._busy(message)
        self.running = True
        self.last_started = time.monotonic()
        run_id = uuid.uuid4().hex[:10]
        status = heartbeat = audit = None
        heartbeat_stopped = asyncio.Event()
        async def stop_heartbeat():
            # Python 3.11 wait_for can consume cancellation when an edit finishes
            # simultaneously. A separate stop signal prevents another loop, and
            # wait() bounds cleanup even if a transport ignores cancellation.
            heartbeat_stopped.set()
            if heartbeat is not None:
                heartbeat.cancel()
                await asyncio.wait({heartbeat}, timeout=6)
        latest = ('Bestandsaufnahme', 0, 0)
        started_at = time.monotonic()
        log.info('[test-all] %s started', run_id)
        try:
            starting = Panel('Gesamtcheck läuft',
                'Prüfe Module, Befehle und Panels. Die Statusanzeige läuft auch während der Berichtserstellung weiter.',
                f'Prüflauf: {run_id}')
            status = await self._send(message, view=starting)
            async def progress(phase, current, total):
                nonlocal latest
                latest = (phase, current, total)
                log.info('[test-all] %s %.1fs %s %s/%s', run_id,
                    time.monotonic()-started_at, phase, current, total)
            async def update_status():
                nonlocal status
                while not heartbeat_stopped.is_set():
                    phase, current, total = latest
                    elapsed = int(time.monotonic()-started_at)
                    try:
                        view = Panel('Gesamtcheck läuft', phase,
                            f'Testdateien: {current}/{total}' if total else 'Bestandsaufnahme',
                            f'Laufzeit: {elapsed//60}:{elapsed%60:02d} · Prüflimit: {TOTAL_TIMEOUT//60} Minuten',
                            f'Prüflauf: {run_id}')
                        await asyncio.wait_for(status.edit(view=view), 5)
                    except discord.NotFound:
                        # A deleted status card can be replaced without
                        # cancelling the audit or depending on the trigger.
                        try:
                            status = await self._send(message, view=view)
                        except Exception:
                            log.warning('[test-all] %s status replacement failed', run_id)
                    except Exception as error:
                        log.warning('[test-all] %s status update failed: %s', run_id, type(error).__name__)
                    if not heartbeat_stopped.is_set():
                        try:
                            await asyncio.wait_for(heartbeat_stopped.wait(), STATUS_INTERVAL)
                        except TimeoutError:
                            pass
            heartbeat = asyncio.create_task(update_status())
            if self.pending_delivery is None:
                try:
                    audit = asyncio.create_task(checks.run(self.bot, message.guild, progress))
                    audit.add_done_callback(lambda task: None if task.cancelled() else task.exception())
                    done, _ = await asyncio.wait({audit}, timeout=TOTAL_TIMEOUT)
                    if not done:
                        audit.cancel()
                        raise TimeoutError(f'Gesamtlimit von {TOTAL_TIMEOUT//60} Minuten erreicht')
                    report = audit.result()
                except Exception as error:
                    log.exception('[test-all] %s audit failed', run_id)
                    report = {'errors':[{'phase':'report', 'error':type(error).__name__}],
                        'tests':[], 'coverage_notice':'Gesamtcheck abgebrochen; keine erfolgreiche Vollprüfung.'}
                report['run_id'] = run_id
                await progress('Auswertung und Ergebnisdatei erstellen', len(report['tests']), len(report['tests']))
                counts = Counter(item['status'] for item in report['tests'])
                panel_counts = Counter(item['status'] for item in report.get('panels', []))
                storage_counts = Counter(item['status'] for item in report.get('storage',{}).get('databases',[]))
                checked_panels = sum(panel_counts[key] for key in ('pass','fail','warning'))
                incomplete = not counts['pass'] and not counts['fail'] or counts['not_executed']>0 or panel_counts['not_executed']>0 or storage_counts['not_executed']>0
                issues = report['errors'] or any(counts[key] for key in ('fail','timeout','warning')) or panel_counts['fail'] or panel_counts['warning'] or storage_counts['fail']
                functions = [function for module in report.get('source_modules', []) for function in module.get('functions', [])]
                called = sum(function['execution']=='called_in_isolated_test' for function in functions)
                name, payload = await bounded_work(checks.attachment,report,timeout=20)
                result = Panel('Gesamtcheck unvollständig' if incomplete else 'Gesamtcheck abgeschlossen',
                    'Zeitlimit, Speichergrenze oder Prüfungsfehler: Details stehen in der Datei.' if report['errors'] else ('Nicht alle Prüfungen ausgeführt; Gründe stehen in der Datei.' if incomplete else 'Prüflauf beendet.'),
                    f"Testdateien: **{counts['pass']} bestanden**, **{counts['fail']} fehlgeschlagen**, **{counts['timeout']} Zeitüberschreitungen**, **{counts['warning']} Warnungen**, **{counts['not_executed']} nicht ausgeführt**.",
                    f"Geladene Module: **{len(report.get('runtime', {}).get('cogs', []))}** · registrierte Befehle: **{len(report.get('runtime', {}).get('commands', []))}** · geprüfte Panel-Nachrichten: **{checked_panels}**.",
                    f"Server-Panels: **{panel_counts['pass']} bestanden**, **{panel_counts['fail']} Fehler**, **{panel_counts['warning']} Warnungen**, **{panel_counts['not_executed']} nicht ausgeführt**. Datenbanken: **{storage_counts['pass']} bestanden**, **{storage_counts['fail']} Fehler**, **{storage_counts['not_executed']} nicht ausgeführt**.",
                    f'Funktionsaufrufe in den isolierten Tests: **{called}/{len(functions)}** erfasst.',
                    'Nicht ausgeführte Funktionen bleiben ungeprüft. Echte Moderationsaktionen werden nicht automatisch ausgeführt.',
                    f'Prüflauf: {run_id}',
                    tone='warning' if issues or incomplete else 'info')
                result.children[0].add_item(discord.ui.File('attachment://'+name))
                self.pending_delivery = (name, payload, result)
            else:
                await progress('Vorhandenen Bericht erneut zustellen', 0, 0)
            name, payload, result = self.pending_delivery
            await progress('Ergebnisdatei zustellen', 0, 0)
            await self._send(message, view=result, upload=(name,payload))
            self.pending_delivery = None
            await stop_heartbeat()
            try:
                await asyncio.wait_for(status.edit(view=Panel('Gesamtcheck beendet',
                    'Auswertung und Testdatei stehen in der Ergebnisnachricht.', f'Prüflauf: {run_id}')), 5)
            except Exception:
                pass
            log.info('[test-all] %s completed and delivered after %.1fs', run_id, time.monotonic()-started_at)
        except asyncio.CancelledError:
            log.warning('[test-all] %s cancelled during %s', run_id, latest[0])
            await stop_heartbeat()
            if status is not None:
                try:
                    await asyncio.wait_for(status.edit(view=Panel('Gesamtcheck unterbrochen',
                        'Der Prüflauf wurde beendet. Starte >test-all erneut.', f'Letzter Schritt: {latest[0]}',
                        f'Prüflauf: {run_id}',tone='warning')), 5)
                except Exception:
                    pass
            raise
        except Exception as error:
            log.exception('[test-all] %s failed during %s', run_id, latest[0])
            await stop_heartbeat()
            explanation = ('Die Prüfung ist beendet. Die Datei konnte nicht zugestellt werden. '
                'Schreibe >test-all erneut, um denselben Bericht abzurufen.' if self.pending_delivery else
                'Die Prüfung konnte nicht abgeschlossen werden. Starte >test-all erneut.')
            failure = Panel('Gesamtcheck: Abschluss fehlgeschlagen', explanation,
                f'Letzter Schritt: {latest[0]} · Fehler: {type(error).__name__}', f'Prüflauf: {run_id}', tone='error')
            if status is not None:
                try:
                    await asyncio.wait_for(status.edit(view=failure), 5)
                except Exception:
                    log.warning('[test-all] %s terminal status could not be delivered', run_id)
        finally:
            heartbeat_stopped.set()
            for task in (heartbeat, audit):
                if task is not None and not task.done():
                    task.cancel()
            self.running = False
