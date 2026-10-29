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

from utils import custom_bots as store

LOG = logging.getLogger("cloudtix.custom-bots")


def _panel_bot_ids(guild_id, *initial):
    ids = set(initial)
    with store.connection() as db:
        ids.update(r[0] for r in db.execute("SELECT DISTINCT target_bot_id FROM custom_bot_panel_moves WHERE guild_id=?", (str(guild_id),)))
        ids.update(r[0] for r in db.execute("SELECT bot_id FROM custom_bot_identities WHERE guild_id=?", (str(guild_id),)))
    return ids


def _write(query, parameters):
    with store.connection() as db:
        db.execute(query, parameters)


async def validate_token(token, guild_id, main_id, application_id):
    from fastapi import HTTPException
    if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
        raise HTTPException(409, "Wispbyte permits one Discord bot per server. Custom Bots require a separate compatible host; no credentials were changed.")
    if not isinstance(token, str) or not 30 <= len(token) <= 256 or any(c.isspace() for c in token):
        raise HTTPException(400, "Enter a Discord bot token without the Bot prefix.")
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            headers = {"Authorization": "Bot " + token}
            response = await client.get("https://discord.com/api/v10/users/@me", headers=headers)
            if response.status_code == 401:
                raise HTTPException(400, "The bot token is invalid or was reset.")
            if response.status_code == 429:
                raise HTTPException(429, "Discord rate limited the token check. Try again later.")
            if response.status_code != 200:
                raise HTTPException(502, "Discord could not validate the token.")
            user = response.json()
            if not user.get("bot") or str(user.get("id")) == str(main_id):
                raise HTTPException(400, "Use a separate bot application, not the main bot token.")
            if str(user.get("id")) != application_id:
                raise HTTPException(400, "This token belongs to a different Application ID. Check the application and try again.")
            # Guild membership is checked before storing credentials or switching actors.
            response = await client.get(f"https://discord.com/api/v10/guilds/{guild_id}", headers=headers)
            if response.status_code in (403, 404):
                raise HTTPException(400, "Invite this bot to the whitelisted server first.")
            if response.status_code != 200:
                raise HTTPException(502, "Discord could not check the bot's server membership.")
            roles = response.json().get("roles", [])
            response = await client.get(f"https://discord.com/api/v10/guilds/{guild_id}/members/{user['id']}", headers=headers)
            if response.status_code != 200:
                raise HTTPException(502, "Discord could not check the bot's permissions.")
            role_ids = set(response.json().get("roles", [])) | {str(guild_id)}
            permissions = 0
            for role in roles:
                if str(role["id"]) in role_ids:
                    permissions |= int(role.get("permissions", 0))
            if not permissions & 8:
                raise HTTPException(400, "Give the custom bot Administrator permission and place its role above the roles it manages.")
            return user
    except httpx.HTTPError:
        raise HTTPException(502, "Discord is unreachable. Your existing bot remains unchanged.") from None


async def prepare_worker(bot):
    """Run after login, before cogs load their message references."""
    if not store.WORKER:
        return
    revision = int(os.environ["CUSTOM_BOT_REVISION"])
    row = await asyncio.to_thread(store.get, store.WORKER_GUILD)
    if not row or row["revision"] != revision or row["runtime_id"] != os.environ["CUSTOM_BOT_RUNTIME_ID"] or not row["token_encrypted"] or str(bot.user.id) != row["application_id"]:
        raise RuntimeError("Custom Bot grant changed during startup.")
    await asyncio.to_thread(store.set_runtime, store.WORKER_GUILD, active="switching", status="switching", detail="Moving saved panels.",
                      lease=time.time() + 60, revision=revision, stage=3)
    ids = await asyncio.to_thread(_panel_bot_ids, store.WORKER_GUILD, os.environ.get("CUSTOM_BOT_MAIN_ID"), row["application_id"])
    await migrate_with_deadline(bot, store.WORKER_GUILD, ids)
    bot.custom_bot_prepared = True
    current = await asyncio.to_thread(store.get, store.WORKER_GUILD)
    if not current or current["revision"] != revision or current["runtime_id"] != os.environ["CUSTOM_BOT_RUNTIME_ID"] or not current["token_encrypted"]:
        raise RuntimeError("Custom Bot grant changed during handover.")
    # Cogs' on_ready listeners must see their own guild on the first login.
    await asyncio.to_thread(store.set_runtime, store.WORKER_GUILD, active=str(bot.user.id), status="starting", detail="Loading server features.",
                      lease=time.time() + 60, revision=revision, stage=4)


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
        self.client = httpx.AsyncClient(transport=httpx.AsyncHTTPTransport(uds=str(Path(directory.name) / "bot.sock")), timeout=120)

    def startup_timed_out(self):
        # A working migration can extend startup, but never indefinitely.
        now = time.monotonic()
        return now - self.started >= 600 or now - self.last_progress >= 180

    async def call(self, method, path, **kwargs):
        return await self.client.request(method, "http://custom" + path, **kwargs)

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
        await self.client.aclose()
        self.directory.cleanup()


async def migrate_with_deadline(bot, guild_id, ids):
    from utils.custom_bot_panels import migrate
    try:
        async with asyncio.timeout(90):
            return await migrate(bot, guild_id, ids)
    except TimeoutError:
        # Individual moves are journalled before source deletion. A partial
        # handover must not prevent the bot from connecting to the gateway.
        await asyncio.to_thread(_write, "UPDATE custom_bots SET panel_report=? WHERE guild_id=?",
                                (json.dumps({"incomplete": True}), str(guild_id)))
        LOG.warning("Custom Bot panel transfer reached its time budget for guild %s", guild_id)
        return {"incomplete": True}


class CustomBotManager:
    def __init__(self, bot):
        self.bot, self.workers, self.retry = bot, {}, {}
        self.task = None
        self.heartbeat_task = None
        self.lock = asyncio.Lock()
        self.leader = None

    def start(self):
        self.task = asyncio.create_task(self.run(), name="custom-bot-supervisor")
        self.heartbeat_task = asyncio.create_task(self.heartbeat(), name="custom-bot-leases")

    async def heartbeat(self):
        while True:
            try:
                for gid, worker in list(self.workers.items()):
                    if worker.process.returncode is None:
                        await asyncio.to_thread(_write, "UPDATE custom_bots SET lease_until=? WHERE guild_id=? AND revision=? AND runtime_id=? AND active_bot_id IS NOT NULL",
                                                (time.time() + 45, gid, worker.revision, worker.runtime_id))
            except Exception as exc:
                LOG.warning("Custom Bot lease update will retry (%s)", type(exc).__name__)
            await asyncio.sleep(5)

    async def close(self):
        if self.heartbeat_task:
            self.heartbeat_task.cancel()
            try:
                await self.heartbeat_task
            except asyncio.CancelledError:
                pass
        if self.task:
            self.task.cancel()
            try:
                await self.task
            except asyncio.CancelledError:
                pass
            except Exception as exc:
                LOG.warning("Custom Bot supervisor ended (%s)", type(exc).__name__)
        for worker in list(self.workers.values()):
            await worker.close()
        self.workers.clear()
        if self.leader:
            self.leader.close()
            self.leader = None

    def acquire_leadership(self):
        handle = open(str(Path(store.DB).resolve().parent / "custom_bot_supervisor.lock"), "a")
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            handle.close()
            return False
        try:
            # Only the elected supervisor may clear leases from an old deployment.
            with store.connection() as db:
                db.execute("UPDATE custom_bots SET active_bot_id=NULL,runtime_id=NULL,lease_until=0,installation_stage=CASE WHEN token_encrypted IS NULL THEN 0 ELSE 1 END,status=CASE WHEN token_encrypted IS NULL THEN 'main' WHEN retry_at>? THEN 'error' ELSE 'starting' END", (time.time(),))
        except Exception:
            handle.close()
            raise
        self.leader = handle
        store.invalidate()
        return True

    async def spawn(self, row):
        if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
            raise RuntimeError("Custom Bot startup blocked by Wispbyte one-bot-per-server policy; retain a compatible host.")
        directory = tempfile.TemporaryDirectory(prefix="cloudtix-custom-")
        process = None
        runtime_id = uuid.uuid4().hex
        env = dict(os.environ)
        env.update(CUSTOM_BOT_GUILD_ID=row["guild_id"], CUSTOM_BOT_REVISION=str(row["revision"]),
                   CUSTOM_BOT_MAIN_ID=str(self.bot.user.id), CUSTOM_BOT_SOCKET=str(Path(directory.name) / "bot.sock"),
                   EMOJI_SYNC="false", API_ENABLED="true", CUSTOM_BOT_WORKER="true")
        from utils.signed_claims import worker_actor_key
        env["INTERNAL_ACTOR_SECRET"] = worker_actor_key(row["guild_id"], runtime_id)
        for name in ("NEXTAUTH_SECRET", "OWNER_LOUCKUP_TOTP_SECRET", "LOUCKUP_SECRET_KEY", "BACKUP_SIGNING_KEY", "MAINTENANCE_CONFIRM_SECRET"):
            env.pop(name, None)
        env["ENABLE_JISHAKU"] = "false"
        env["CUSTOM_BOT_RUNTIME_ID"] = runtime_id
        env["CUSTOM_BOT_DB_PATH"] = str(Path(store.DB).resolve())
        env.pop("TOKEN", None)
        env.pop("CLOUDTIX_VERIFIED_EMOJI_APPLICATION_ID", None)
        # Each application has its own emoji IDs; never overwrite the main cache.
        env["CLOUDTIX_EMOJI_CACHE_DIR"] = str((Path(os.getenv("DATA_DIR") or ".") / "jsondb/custom-bot-emojis" / row["application_id"]).resolve())
        try:
            token = store.decrypt(row["token_encrypted"])
            await asyncio.to_thread(_write, "UPDATE custom_bots SET runtime_id=?,error_origin='' WHERE guild_id=? AND revision=?", (runtime_id, row["guild_id"], row["revision"]))
            await asyncio.to_thread(store.set_runtime, row["guild_id"], status="starting", detail="Preparing custom emojis and connecting to Discord.", revision=row["revision"], stage=2, error_code="", retry_at=0)
            process = await asyncio.create_subprocess_exec(sys.executable, "custom_bot_worker.py", cwd=str(Path(__file__).resolve().parents[1]),
                env=env, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
            process.stdin.write(json.dumps({"token": token}).encode() + b"\n")
            await process.stdin.drain()
            process.stdin.close()
            self.workers[row["guild_id"]] = Worker(process, directory, row["revision"], runtime_id)
        except Exception:
            if process is not None and process.returncode is None:
                process.kill()
                await process.wait()
            self.workers.pop(row["guild_id"], None)
            directory.cleanup()
            raise

    async def restore(self, guild_id, previous_id=None):
        await asyncio.to_thread(store.set_runtime, guild_id, active="switching", lease=time.time() + 180,
                          status="switching", detail="Restoring the main bot.")
        try:
            # The main bot stays in the guild throughout the hosted session.
            if self.bot._connection._get_guild(int(guild_id)):
                ids = await asyncio.to_thread(_panel_bot_ids, guild_id, previous_id)
                await migrate_with_deadline(self.bot, int(guild_id), ids)
        except Exception as exc:
            LOG.warning("Some fallback panels need another handover (%s)", type(exc).__name__)
        finally:
            await asyncio.to_thread(store.set_runtime, guild_id, status="main", detail="The main bot is active.", error_code="", retry_at=0)
        try:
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
        current = await asyncio.to_thread(store.get, gid)
        if current and current["revision"] == row["revision"]:
            # The process may have reported a failure after the loop's snapshot.
            row = current
            code = current["error_code"] or code
        worker = self.workers.pop(gid, None)
        if worker:
            await worker.close()
        try:
            async with asyncio.timeout(125):
                await self.restore(gid, row["application_id"])
        except Exception as exc:
            LOG.warning("Custom Bot fallback needs attention (%s)", type(exc).__name__)
        finally:
            delay = max(300, min(float(row.get("retry_at") or 0) - time.time(), 86400))
            self.retry[gid] = time.monotonic() + delay
            await asyncio.to_thread(store.set_runtime, gid, status="error", detail="Custom bot unavailable. The main bot is active.",
                              error_code=code, retry_at=time.time() + delay, revision=row["revision"])
            # Only a predefined code, never exception bodies or credentials.
            LOG.warning("Custom Bot stopped for guild %s (%s); %s", gid, code, row.get("error_origin") or "no source reported")

    async def run(self):
        await self.bot.wait_until_ready()
        while self.leader is None:
            try:
                await asyncio.to_thread(self.acquire_leadership)
            except Exception as exc:
                LOG.warning("Custom Bot supervisor startup will retry (%s)", type(exc).__name__)
            if self.leader is None:
                await asyncio.sleep(5)
        while True:
            try:
                async with self.lock:
                    rows = {row["guild_id"]: row for row in await asyncio.to_thread(store.rows)}
                    for gid, worker in list(self.workers.items()):
                        row = rows.get(gid)
                        if not row or not row["token_encrypted"] or row["revision"] != worker.revision or row["runtime_id"] != worker.runtime_id:
                            await worker.close()
                            self.workers.pop(gid, None)
                            await self.restore(gid, row["application_id"] if row else None)
                            self.retry.pop(gid, None)
                    for gid, row in rows.items():
                        if not row["token_encrypted"]:
                            if row["active_bot_id"]:
                                await self.restore(gid, row["application_id"])
                            continue
                        worker = self.workers.get(gid)
                        if self.bot._connection._get_guild(int(gid)) is None:
                            if worker:
                                await worker.close()
                                self.workers.pop(gid, None)
                            await asyncio.to_thread(store.set_runtime, gid, status="error", detail="Invite the main bot back to this server before using Custom Bot.", error_code="main_bot_missing", retry_at=0)
                            continue
                        if worker is None:
                            if self.retry.get(gid, 0) > time.monotonic() or row["retry_at"] > time.time():
                                continue
                            try:
                                await self.spawn(row)
                            except Exception as exc:
                                code = "encryption_error" if isinstance(exc, ValueError) else "hosting_error"
                                await asyncio.to_thread(store.set_runtime, gid, status="error", detail="Could not start the custom bot. Check the encryption key and hosting resources.", error_code=code, retry_at=time.time() + 300)
                                self.retry[gid] = time.monotonic() + 300
                            continue
                        if row["installation_stage"] > worker.last_stage:
                            worker.last_stage = row["installation_stage"]
                            worker.last_progress = time.monotonic()
                        if row["error_code"] or worker.process.returncode is not None:
                            await self.fail(gid, row, row["error_code"] or "startup_failed")
                            continue
                        if not worker.ready_once and worker.startup_timed_out():
                            await self.fail(gid, row, "startup_timeout")
                            continue
                        try:
                            probe = await worker.call("GET", "/api/v1/custom-bot-runtime", headers={"Authorization": "Bearer " + os.getenv("DASHBOARD_API_KEY", "")}, timeout=5)
                            health = probe.json() if probe.status_code == 200 else {}
                            if health.get("error"):
                                await self.fail(gid, row, "features_unavailable")
                                continue
                            if worker.process.returncode is not None:
                                raise RuntimeError("Worker exited")
                            if not health.get("ready"):
                                if worker.ready_once:
                                    worker.failed_probes += 1
                                    if worker.failed_probes >= 3:
                                        raise RuntimeError("Worker disconnected")
                                progress_at = float(health.get("progress_at") or 0)
                                if progress_at > worker.progress_at:
                                    worker.progress_at = progress_at
                                    worker.last_progress = time.monotonic()
                                # Keep a handover lease alive while panels are moving.
                                current = await asyncio.to_thread(store.get, gid)
                                if current and current["active_bot_id"] == "switching":
                                    await asyncio.to_thread(store.set_runtime, gid, active="switching", status="switching", lease=time.time() + 45, revision=row["revision"])
                                continue
                            worker.failed_probes = 0
                            worker.ready_once = True
                            # Disconnect an old support/music voice session before handing over.
                            for voice in list(self.bot.voice_clients):
                                if str(voice.guild.id) == gid:
                                    await voice.disconnect(force=True)
                            await asyncio.to_thread(store.set_runtime, gid, active=row["application_id"], lease=time.time() + 45,
                                              status="active", detail="The custom bot is active.", revision=row["revision"], stage=5, error_code="", retry_at=0)
                        except (httpx.HTTPError, RuntimeError, ValueError, KeyError):
                            # No socket/API response is expected during emoji
                            # bootstrap and imports. Give initial startup its
                            # real bounded grace period, not three fast probes.
                            if not worker.ready_once and worker.process.returncode is None and not worker.startup_timed_out():
                                continue
                            worker.failed_probes += 1
                            if worker.ready_once and worker.process.returncode is None and worker.failed_probes < 3:
                                continue
                            await self.fail(gid, row, "disconnected" if worker.ready_once else "startup_timeout")
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                # Never log a credential-bearing response, request or exception body.
                LOG.warning("Custom Bot supervisor will retry (%s)", type(exc).__name__)
            await asyncio.sleep(5)
