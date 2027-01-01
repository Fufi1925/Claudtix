"""Supervise hosted bot processes. All credentials travel through a private pipe."""
from __future__ import annotations

import asyncio
import fcntl
import json
import logging
import os
from pathlib import Path
import sys
import tempfile
import time
import uuid

import httpx

from utils import bot_bridge, custom_bots as store

LOG = logging.getLogger("cloudtix.custom-bots")
# A custom bot needs about 190 MiB with all modules. The rest is reserve.
MIN_FREE_MEMORY = 280 * 1024 * 1024


class StartError(RuntimeError):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def _panel_bot_ids(guild_id, *initial):
    ids = set(initial)
    with store.connection() as db:
        ids.update(r[0] for r in db.execute("SELECT DISTINCT target_bot_id FROM custom_bot_panel_moves WHERE guild_id=?", (str(guild_id),)))
        ids.update(r[0] for r in db.execute("SELECT bot_id FROM custom_bot_identities WHERE guild_id=?", (str(guild_id),)))
    return ids


def _write(query, parameters):
    with store.connection() as db:
        db.execute(query, parameters)


async def prepare_worker(bot):
    """Run after login. The main bot keeps the server until take_over()."""
    if not store.WORKER:
        return
    revision = int(os.environ["CUSTOM_BOT_REVISION"])
    runtime_id = os.environ["CUSTOM_BOT_RUNTIME_ID"]

    async def current():
        row = await asyncio.to_thread(store.get, store.WORKER_GUILD)
        if (not row or row["revision"] != revision or row["runtime_id"] != runtime_id or not row["enabled"]
                or not row["token_encrypted"] or str(bot.user.id) != row["application_id"]):
            raise bot_bridge.BridgeError("superseded")
        return row

    row = await current()
    await asyncio.to_thread(_write, "UPDATE custom_bots SET installation_stage=3 WHERE guild_id=? AND revision=? AND runtime_id=?",
                            (str(store.WORKER_GUILD), revision, runtime_id))
    running = asyncio.Lock()

    async def take_over():
        async with running:
            if bot.custom_bot_active.is_set():
                return True
            await current()
            ids = await asyncio.to_thread(_panel_bot_ids, store.WORKER_GUILD, os.environ.get("CUSTOM_BOT_MAIN_ID"), row["application_id"])
            report = await migrate_with_deadline(bot, store.WORKER_GUILD, ids)
            await current()
            await asyncio.to_thread(store.set_runtime, store.WORKER_GUILD, active=str(bot.user.id), status="active",
                                    detail="", lease=time.time() + 60, revision=revision, stage=5, error_code="", retry_at=0)
            await asyncio.to_thread(store.initialize_assignments, store.WORKER_GUILD)
            await bot.take_over()
            if report.get("incomplete"):
                # Hundreds of controls take longer than the switch may last.
                bot.custom_panel_task = asyncio.create_task(finish_panels(bot, ids), name="custom-bot-panels")
            return True

    async def verification_message(kind, details):
        from utils import verification_delivery
        await verification_delivery.deliver(bot, store.WORKER_GUILD, kind, **details)
        return True

    async def adopt_device(digest, device):
        from api.routes import dashboard_ai
        dashboard_ai.adopt(digest, device)
        return True

    bot.custom_bridge = await bot_bridge.serve(bot_bridge.custom_socket(), {
        "take_over": take_over, "verification_message": verification_message, "adopt_device": adopt_device,
        "refresh": lambda: refresh_shared(store.WORKER_GUILD),
    })


async def refresh_shared(guild_id):
    """Settings saved by the other process reach this one without a restart."""
    from utils import feature_flags, guild_locale, guild_modules
    from utils.Tools import invalidate_prefix_cache
    await guild_modules.load()
    await asyncio.to_thread(guild_locale.initialize)
    await feature_flags.load()
    invalidate_prefix_cache(int(guild_id))
    return True


async def finish_panels(bot, ids):
    for _ in range(20):
        report = await migrate_with_deadline(bot, store.WORKER_GUILD, ids)
        if not report.get("incomplete"):
            return


class Worker:
    def __init__(self, process, directory, revision, runtime_id):
        self.process, self.directory, self.revision = process, directory, revision
        self.started = time.monotonic()
        self.failed_probes = 0
        self.ready_once = False
        self.runtime_id = runtime_id
        self.last_stage = 1
        self.last_progress = self.started
        self.progress_at = 0
        self.bridge = None
        self.took_over = None

    def startup_timed_out(self):
        # A working migration can extend startup, but never indefinitely.
        now = time.monotonic()
        return now - self.started >= 600 or now - self.last_progress >= 180

    async def call(self, method, path, **kwargs):
        # The dashboard API and the supervisor use different event loops, so a
        # shared connection pool would hand sockets to the wrong loop.
        transport = httpx.AsyncHTTPTransport(uds=str(Path(self.directory.name) / "bot.sock"))
        async with httpx.AsyncClient(transport=transport, timeout=120) as client:
            return await client.request(method, "http://custom" + path, **kwargs)

    async def ask(self, op, *, timeout=30, **data):
        return await bot_bridge.call(Path(self.directory.name) / bot_bridge.CUSTOM_SOCKET, op, timeout=timeout, **data)

    async def close(self):
        if self.process.returncode is None:
            try:
                self.process.terminate()
                await asyncio.wait_for(self.process.wait(), 15)
            except ProcessLookupError:
                pass
            except TimeoutError:
                try:
                    self.process.kill()
                except ProcessLookupError:
                    pass
                await self.process.wait()
        if self.took_over and not self.took_over.done():
            self.took_over.cancel()
        if self.bridge:
            self.bridge.close()
        self.directory.cleanup()


async def migrate_with_deadline(bot, guild_id, ids):
    from utils.custom_bot_panels import migrate
    try:
        async with asyncio.timeout(90):
            return await migrate(bot, guild_id, ids)
    except TimeoutError:
        # Moves are journalled before the source is deleted, so the rest can
        # follow. A long transfer must not hold back the switch.
        LOG.warning("Custom Bot panel transfer reached its time budget for guild %s", guild_id)
        return {"incomplete": True}


def free_memory():
    """Bytes still available to this container, or None when unknown."""
    from utils.self_test_process import memory_snapshot
    return memory_snapshot().get("headroom_bytes")


class CustomBotManager:
    """Starts, switches and stops custom bots. Pages only change the wanted state."""

    def __init__(self, bot):
        self.bot, self.workers, self.retry = bot, {}, {}
        self.task = self.heartbeat_task = self.loop = None
        self.leader = None
        self.changed = asyncio.Event()
        self.refreshed = 0.0

    async def reserve(self):
        """Before the gateway: servers with a running custom bot stay with it."""
        self.loop = asyncio.get_running_loop()
        try:
            await asyncio.to_thread(self.acquire_leadership)
        except Exception as exc:
            LOG.warning("Custom Bot supervisor startup will retry (%s)", type(exc).__name__)

    def start(self):
        self.loop = asyncio.get_running_loop()
        self.task = asyncio.create_task(self.run(), name="custom-bot-supervisor")
        self.heartbeat_task = asyncio.create_task(self.heartbeat(), name="custom-bot-leases")

    def wake(self, guild_id=None):
        """From any thread: the wanted state of a server changed."""
        if self.loop and not self.loop.is_closed():
            self.loop.call_soon_threadsafe(self._wake, str(guild_id) if guild_id else None)

    def _wake(self, guild_id):
        self.retry.pop(guild_id, None)
        self.changed.set()

    async def ask(self, guild_id, op, **data):
        worker = self.workers.get(str(guild_id))
        if worker is None or worker.process.returncode is not None:
            raise bot_bridge.BridgeError("unavailable")
        return await worker.ask(op, **data)

    async def heartbeat(self):
        while True:
            try:
                for gid, worker in list(self.workers.items()):
                    if worker.process.returncode is None:
                        await asyncio.to_thread(_write, "UPDATE custom_bots SET lease_until=? WHERE guild_id=? AND revision=? AND runtime_id=? AND active_bot_id IS NOT NULL",
                                                (time.time() + 45, gid, worker.revision, worker.runtime_id))
                if self.workers and time.monotonic() - self.refreshed > 30:
                    self.refreshed = time.monotonic()
                    for gid in list(self.workers):
                        await refresh_shared(gid)
            except Exception as exc:
                LOG.warning("Custom Bot lease update will retry (%s)", type(exc).__name__)
            await asyncio.sleep(5)

    async def close(self):
        for task in (self.heartbeat_task, self.task):
            if task:
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
        for worker in list(self.workers.values()):
            await worker.close()
        self.workers.clear()
        if self.leader:
            self.leader.close()
            self.leader = None

    def acquire_leadership(self):
        with store.connection():
            pass  # The folder and the table exist before the lock is opened.
        handle = open(str(Path(store.DB).resolve().parent / "custom_bot_supervisor.lock"), "a")
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            handle.close()
            return False
        try:
            # Only the elected supervisor may touch leases from an old deployment.
            store.hold_running_servers()
        except Exception:
            handle.close()
            raise
        self.leader = handle
        return True

    async def spawn(self, row):
        headroom = await asyncio.to_thread(free_memory)
        if headroom is not None and headroom < MIN_FREE_MEMORY:
            raise StartError("hosting_memory")
        try:
            token = await asyncio.to_thread(store.decrypt, row["token_encrypted"])
        except (ValueError, RuntimeError):
            raise StartError("encryption_error") from None
        directory = tempfile.TemporaryDirectory(prefix="cloudtix-custom-")
        process = bridge = None
        gid, runtime_id = row["guild_id"], uuid.uuid4().hex
        env = dict(os.environ)
        env.update(CUSTOM_BOT_GUILD_ID=gid, CUSTOM_BOT_REVISION=str(row["revision"]),
                   CUSTOM_BOT_MAIN_ID=str(self.bot.user.id), CUSTOM_BOT_SOCKET=str(Path(directory.name) / "bot.sock"),
                   EMOJI_SYNC="false", API_ENABLED="true", CUSTOM_BOT_WORKER="true")
        from utils.signed_claims import worker_actor_key
        env["INTERNAL_ACTOR_SECRET"] = worker_actor_key(gid, runtime_id)
        for name in ("NEXTAUTH_SECRET", "OWNER_LOUCKUP_TOTP_SECRET", "LOUCKUP_SECRET_KEY", "BACKUP_SIGNING_KEY", "MAINTENANCE_CONFIRM_SECRET",
                     "CUSTOM_BOT_ENCRYPTION_KEY", "CUSTOM_BOT_LEGACY_KEYS", "TOKEN", "CLOUDTIX_VERIFIED_EMOJI_APPLICATION_ID"):
            env.pop(name, None)
        # The one-minute CPU report and its file belong to the main bot.
        env.update(ENABLE_JISHAKU="false", CLOUDTIX_CPU_REPORT_SECONDS="0", CUSTOM_BOT_RUNTIME_ID=runtime_id,
                   CUSTOM_BOT_DB_PATH=str(Path(store.DB).resolve()))
        # Each application has its own emoji IDs; never overwrite the main cache.
        env["CLOUDTIX_EMOJI_CACHE_DIR"] = str((Path(os.getenv("DATA_DIR") or ".") / "jsondb/custom-bot-emojis" / row["application_id"]).resolve())
        try:
            bridge = await bot_bridge.serve(Path(directory.name) / bot_bridge.MAIN_SOCKET, self.requests(gid))
            # A server that already had its custom bot stays reserved. Otherwise
            # the main bot keeps working until the new process is ready.
            await asyncio.to_thread(_write, "UPDATE custom_bots SET runtime_id=?,error_origin='',error_code='',retry_at=0,status='starting',"
                                    "installation_stage=2,lease_until=CASE WHEN active_bot_id IS NULL THEN 0 ELSE ? END,updated_at=? WHERE guild_id=? AND revision=?",
                                    (runtime_id, time.time() + 60, time.time(), gid, row["revision"]))
            process = await asyncio.create_subprocess_exec(sys.executable, "custom_bot_worker.py", cwd=str(Path(__file__).resolve().parents[1]),
                env=env, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
            process.stdin.write(json.dumps({"token": token}).encode() + b"\n")
            await process.stdin.drain()
            process.stdin.close()
            worker = self.workers[gid] = Worker(process, directory, row["revision"], runtime_id)
            worker.bridge = bridge
        except Exception as error:
            if process is not None and process.returncode is None:
                process.kill()
                await process.wait()
            if bridge:
                bridge.close()
            self.workers.pop(gid, None)
            directory.cleanup()
            raise StartError("hosting_error") from error

    def requests(self, guild_id):
        """What a custom bot may ask the main bot to do, only for its own server."""
        async def verification_roles(**data):
            from utils import verification_roles as roles
            return await roles.apply_for_custom_bot(self.bot, guild_id, **data)

        async def music(actor, args):
            from api.routes import dashboard_ai
            return await dashboard_ai.music_for_custom_bot(self.bot, int(guild_id), actor, args)

        return {"verification_roles": verification_roles, "music": music}

    async def restore(self, guild_id, previous_id=None):
        """Panels first, then the main bot answers again."""
        await asyncio.to_thread(store.set_runtime, guild_id, active="switching", lease=time.time() + 180, status="switching")
        try:
            # The main bot stays in the guild throughout the hosted session.
            if self.bot._connection._get_guild(int(guild_id)):
                ids = await asyncio.to_thread(_panel_bot_ids, guild_id, previous_id)
                await migrate_with_deadline(self.bot, int(guild_id), ids)
        except Exception as exc:
            LOG.warning("Some fallback panels need another handover (%s)", type(exc).__name__)
        finally:
            await asyncio.to_thread(store.set_runtime, guild_id, status="main", error_code="", retry_at=0, stage=0)
        try:
            await asyncio.to_thread(store.initialize_assignments, guild_id)
            async with asyncio.timeout(30):
                await self.refresh_fallback(guild_id)
        except Exception as exc:
            LOG.warning("Custom Bot fallback caches need attention (%s)", type(exc).__name__)

    async def refresh_fallback(self, guild_id):
        # Settings may have been edited through the hosted bot while the main
        # bot's per-guild caches were inactive.
        from utils import guild_modules
        await guild_modules.load()
        from utils.Tools import invalidate_prefix_cache
        invalidate_prefix_cache(int(guild_id))
        import inspect
        for cog in self.bot.cogs.values():
            refresh = getattr(cog, "refresh", None)
            if not callable(refresh):
                continue
            parameters = inspect.signature(refresh).parameters
            if "guild_id" not in parameters:
                continue
            try:
                kwargs = {"sync_slash": True} if "sync_slash" in parameters else {}
                await refresh(guild_id=int(guild_id), **kwargs)
            except Exception as exc:
                LOG.warning("Custom Bot fallback cache refresh will retry for %s (%s)", type(cog).__name__, type(exc).__name__)
        logging_cog = self.bot.get_cog("Logging")
        applications = self.bot.get_cog("Applications")
        for cog, method, kwargs in ((logging_cog, "_load_config", {}),
                                    (applications, "_resume_sessions", {"guild_id": int(guild_id)})):
            if cog and hasattr(cog, method):
                try:
                    async with asyncio.timeout(30):
                        await getattr(cog, method)(**kwargs)
                except Exception as exc:
                    LOG.warning("Custom Bot fallback refresh needs attention (%s)", type(exc).__name__)

    async def fail(self, gid, row, code):
        """Back to the main bot, then try again later."""
        current = await asyncio.to_thread(store.get, gid)
        if current and current["revision"] == row["revision"]:
            # The process may have reported a failure after the loop's snapshot.
            row = current
            code = current["error_code"] or code
        worker = self.workers.pop(gid, None)
        if worker:
            await worker.close()
        if row["active_bot_id"]:
            try:
                async with asyncio.timeout(125):
                    await self.restore(gid, row["application_id"])
            except Exception as exc:
                LOG.warning("Custom Bot fallback needs attention (%s)", type(exc).__name__)
        delay = max(300, min(float(row.get("retry_at") or 0) - time.time(), 86400))
        self.retry[gid] = time.monotonic() + delay
        await asyncio.to_thread(store.set_runtime, gid, status="error", error_code=code, retry_at=time.time() + delay, revision=row["revision"])
        # Only a predefined code, never exception bodies or credentials.
        LOG.warning("Custom Bot stopped for guild %s (%s); %s", gid, code, row.get("error_origin") or "no source reported")

    async def release(self, gid, row):
        """Deactivated, disconnected or revoked: hand the server back once."""
        worker = self.workers.pop(gid, None)
        if worker:
            await worker.close()
        if row["active_bot_id"]:
            await self.restore(gid, row["application_id"])
        elif row["status"] != "main":
            await asyncio.to_thread(store.set_runtime, gid, status="main", error_code="", retry_at=0, stage=0)
        self.retry.pop(gid, None)
        if row["revoked"]:
            await asyncio.to_thread(_write, "DELETE FROM custom_bots WHERE guild_id=? AND revoked=1", (gid,))

    async def reconcile(self):
        rows = {row["guild_id"]: row for row in await asyncio.to_thread(store.rows)}
        for gid, worker in list(self.workers.items()):
            row = rows.get(gid)
            if row is None:
                # The row can only disappear with a restored backup.
                self.workers.pop(gid)
                await worker.close()
                await self.restore(gid)
            elif row["enabled"] and not row["revoked"] and row["token_encrypted"] and (
                    row["revision"] != worker.revision or row["runtime_id"] != worker.runtime_id):
                # A new token: keep the server reserved and start again.
                self.workers.pop(gid)
                await worker.close()
                if row["active_bot_id"]:
                    await asyncio.to_thread(store.set_runtime, gid, active="switching", lease=time.time() + 60, status="starting")
                self.retry.pop(gid, None)
        for gid, row in rows.items():
            if row["revoked"] or not row["enabled"] or not row["token_encrypted"]:
                if gid in self.workers or row["active_bot_id"] or row["revoked"] or row["status"] != "main":
                    await self.release(gid, row)
                continue
            row = await asyncio.to_thread(store.get, gid) or row
            if self.bot._connection._get_guild(int(gid)) is None:
                worker = self.workers.pop(gid, None)
                if worker:
                    await worker.close()
                await asyncio.to_thread(store.set_runtime, gid, status="error", error_code="main_bot_missing", retry_at=0)
                continue
            worker = self.workers.get(gid)
            if worker is not None:
                await self.supervise(gid, row, worker)
            elif self.retry.get(gid, 0) <= time.monotonic() and row["retry_at"] <= time.time():
                try:
                    await self.spawn(row)
                except StartError as error:
                    await self.fail(gid, row, error.code)

    async def supervise(self, gid, row, worker):
        if row["installation_stage"] > worker.last_stage:
            worker.last_stage = row["installation_stage"]
            worker.last_progress = time.monotonic()
        if row["error_code"] or worker.process.returncode is not None:
            return await self.fail(gid, row, row["error_code"] or ("disconnected" if worker.ready_once else "startup_failed"))
        if not worker.ready_once and worker.startup_timed_out():
            return await self.fail(gid, row, "startup_timeout")
        if row["active_bot_id"] == "switching":
            await asyncio.to_thread(store.set_runtime, gid, active="switching", lease=time.time() + 60, revision=row["revision"])
        try:
            probe = await worker.call("GET", "/api/v1/custom-bot-runtime", headers={"Authorization": "Bearer " + os.getenv("DASHBOARD_API_KEY", "")}, timeout=5)
            health = probe.json() if probe.status_code == 200 else {}
            if health.get("error"):
                return await self.fail(gid, row, "features_unavailable")
            progress_at = float(health.get("progress_at") or 0)
            if progress_at > worker.progress_at:
                worker.progress_at = progress_at
                worker.last_progress = time.monotonic()
            if worker.took_over is None:
                if health.get("standby"):
                    await self.hand_over(gid, row, worker)
                return
            if not worker.took_over.done():
                return
            worker.took_over.result()
            if not health.get("ready"):
                raise RuntimeError("Worker disconnected")
            worker.failed_probes = 0
            worker.ready_once = True
        except (httpx.HTTPError, RuntimeError, ValueError, KeyError):
            # Nothing answers while emojis and modules load. The first start has
            # its own time limit, a running bot gets three missed probes.
            if not worker.ready_once and (worker.took_over is None or not worker.took_over.done()):
                return
            worker.failed_probes += 1
            if worker.failed_probes >= 3 or not worker.ready_once:
                await self.fail(gid, row, "disconnected" if worker.ready_once else "startup_failed")

    async def hand_over(self, gid, row, worker):
        """Everything is loaded and connected. Only now does the main bot let go."""
        await asyncio.to_thread(store.set_runtime, gid, active="switching", lease=time.time() + 120, status="switching", revision=row["revision"], stage=4)
        await asyncio.to_thread(store.initialize_assignments, gid)
        # A support waiting room moves to the custom bot. Music keeps playing here.
        import wavelink
        for voice in list(self.bot.voice_clients):
            if str(voice.guild.id) == gid and not isinstance(voice, wavelink.Player):
                await voice.disconnect(force=True)
        worker.last_progress = time.monotonic()
        worker.took_over = asyncio.create_task(worker.ask("take_over", timeout=180), name=f"custom-bot-take-over-{gid}")
        # A cancelled or failed handover is read by the next supervise() call.
        worker.took_over.add_done_callback(lambda task: (task.cancelled() or task.exception(), self.changed.set()))

    async def run(self):
        await self.bot.wait_until_ready()
        while self.leader is None:
            await self.reserve()
            if self.leader is None:
                await asyncio.sleep(5)
        while True:
            self.changed.clear()
            try:
                await self.reconcile()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                # Never log a credential-bearing response, request or exception body.
                LOG.warning("Custom Bot supervisor will retry (%s)", type(exc).__name__)
            try:
                await asyncio.wait_for(self.changed.wait(), 4)
            except TimeoutError:
                pass
