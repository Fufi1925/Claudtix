from fastapi import FastAPI, Depends, Request
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
from concurrent.futures import ThreadPoolExecutor
from functools import partial
import ipaddress
import sqlite3
from api.storage_errors import is_busy,busy_response
from psycopg_pool import PoolTimeout, TooManyRequests
import os, time, json, logging, httpx
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.responses import Response, RedirectResponse
from utils.config import *
from utils.links import PUBLIC_WEBSITE_URL, dashboard_url, normalize_public_url
from api.routes import coins, todo, bot, guilds, admin, team, moderation, actions, access, guild_access, dashboard_ai, support_ai, support_operations, servers, servertools, server_stats, tickets, giveaways, leveling, vanity, broadcast, anonchat, diagnose, compose, nukealert, memberperks, extras, voice, verify, automod, logging_cfg, antinuke, pingreactions, premium, privacy, cookies, speedrun, supportqueue, support, honeypot, design, beta, backup, tester, music, templates, teamlist, applications, teamupdate, webapply, ideas, firewall as firewall_route, commands as commands_route, social, reactionroles
from api.routes import claudex, team_tools, partnerships, absences, rp_assistant, case_menu, nicknames, discord_control
from api.routes import shift_tools, operations
from api.routes import owner_louckup
from api.routes import dashboard_settings
from api.routes import bot_ban
from api.routes import custom_bots, music_bots
from api.routes import voice_stats
from api.routes import personal_voice
from api.custom_bot_routing import CustomBotRoutingMiddleware
from utils import owner_louckup as owner_louckup_store
from utils import owner_oauth, account_security
from api.dependencies import verify_api_key, limiter, get_bot_loop, get_bot, run_on_bot_loop
from api.loop_bridge import BotLoopMiddleware, CrossLoopGate
from api.request_logging import RequestLogPolicy
from api.db_manager import db_manager
from api.schema_guard import ensure_schema
from database import api_security
from utils import feature_flags
from utils import feature_gates
from utils import dashboard_roles
from utils import dashboard_access
from utils import premium_membership
from utils import firewall
from utils import io_threads
from utils.feature_services import record_request

logger = logging.getLogger("api_request_logs")
logger.setLevel(logging.INFO)
if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
    logger.propagate = False  # Own handler already emits the structured record.
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter('%(message)s'))
    logger.addHandler(handler)

DASHBOARD_PORT = os.getenv("DASHBOARD_PORT", "3000")
DASHBOARD_URL = f"http://127.0.0.1:{DASHBOARD_PORT}"

@asynccontextmanager
async def lifespan(app: FastAPI):
    from utils.security_keys import validate_api_startup
    validate_api_startup()
    io_threads.install("cloudtix-api-io")
    if api_security.enabled():
        await asyncio.to_thread(api_security.prepare)
        logger.info("PostgreSQL request limits and one-use assertions ready.")
    from utils.custom_bots import WORKER
    if WORKER:
        # Retention, erasure, backups and interrupted-job recovery run once,
        # exclusively in the primary process.
        await ensure_schema()
        try:
            yield
        finally:
            try:
                await db_manager.close_all()
            finally:
                from utils.http_clients import close_provider_clients
                await close_provider_clients()
        return
    # Cogs create their tables lazily, but the API reads the same tables and
    # usually gets there first on a fresh deployment. Without this the
    # dashboard is full of "no such table" errors.
    try:
        await ensure_schema()
    except Exception as exc:
        logger.warning(f"Schema guard failed: {exc}")

    try:
        await asyncio.to_thread(firewall.ensure)
    except Exception as exc:
        logger.warning(f"Firewall preload failed: {exc}")

    # One-time cut-over requested for Premium v2: old account/server grants
    # disappear, while every configured Premium feature remains untouched.
    try:
        if await asyncio.to_thread(premium_membership.migrate_reset_legacy):
            logger.info("Premium v2 initialized; legacy grants were removed.")
        await feature_gates.refresh_premium_guilds()
    except Exception as exc:
        logger.warning(f"Premium v2 preload failed: {exc}")

    # The API thread has its own event loop, so the flag cache has to be
    # primed here as well as in the bot's setup_hook.
    try:
        await feature_flags.load()
    except Exception as exc:
        if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
            raise
        logger.warning(f"Feature flag preload failed: {exc}")

    try:
        await dashboard_roles.load()
        # Tester server slots depend on the loaded role assignments.
        await feature_gates.refresh_premium_guilds()
    except Exception as exc:
        logger.warning(f"Dashboard role preload failed: {exc}")

    # The ban list is consulted on every dashboard request, so it has to be
    # in memory before the first one arrives.
    try:
        from utils import user_lookup
        await user_lookup.initialize()
        await dashboard_access.load()
        await dashboard_access.purge_expired()
    except Exception as exc:
        logger.warning(f"Dashboard access preload failed: {exc}")

    # Background scan tasks live only in this process. After every deploy,
    # persisted active states are therefore stale and must never leave the
    # dashboard spinning forever.
    try:
        reset_count = await tickets.reset_interrupted_ai_scans()
        if reset_count:
            logger.info(f"Cancelled {reset_count} interrupted Ticket AI scan(s) after restart.")
    except Exception as exc:
        logger.warning(f"Ticket AI scan reset failed: {exc}")

    # A request spends ten seconds in its undo window. The durable worker
    # matures it and sends Fufi exactly one DM; it also recovers requests when
    # the process restarted during those ten seconds.
    async def privacy_worker():
        while True:
            try:
                await run_on_bot_loop(privacy.notify_pending(get_bot()))
            except Exception as exc:
                logger.warning(f"Privacy request notification failed: {exc}")
            await asyncio.sleep(5)

    privacy_task = asyncio.create_task(privacy_worker())
    async def louckup_retention_worker():
        while True:
            from utils import lookup_activity
            for cleanup in (owner_louckup_store.purge_expired, account_security.purge_expired, lookup_activity.purge_expired):
                try:
                    await asyncio.to_thread(cleanup)
                except Exception:
                    logger.warning("Dashboard retention cleanup failed.")
            await asyncio.sleep(60)

    louckup_retention_task = asyncio.create_task(louckup_retention_worker())
    try:
        yield
    finally:
        await run_on_bot_loop(owner_oauth.stop())
        louckup_retention_task.cancel()
        try:
            await louckup_retention_task
        except asyncio.CancelledError:
            pass
        privacy_task.cancel()
        try:
            await privacy_task
        except asyncio.CancelledError:
            pass
        try:
            await db_manager.close_all()
        finally:
            from utils.http_clients import close_provider_clients
            await close_provider_clients()


# api_rate_limit_boost: authenticated dashboard traffic gets a much higher
# ceiling than anonymous callers, but the API is never left completely
# unlimited.
RATE_LIMIT_STANDARD = 60      # requests per minute
RATE_LIMIT_BOOSTED = 600

# Slow dashboard work must not occupy the threads which admit every request.
_security_threads = ThreadPoolExecutor(max_workers=4, thread_name_prefix="cloudtix-security")


async def security_worker(function, *args):
    return await asyncio.get_running_loop().run_in_executor(_security_threads, partial(function, *args))


async def api_rate_limit(request: Request):
    from fastapi import HTTPException
    from api.rate_limits import take, take_read
    claim = getattr(request.state, "trusted_actor", None) or {}
    ip = getattr(request.state, "trusted_client_ip", "unknown")
    # The website asks once per visit and always from its own address. Counting
    # that as one visitor would lock out everybody during busy minutes.
    if claim.get("service") == "oauth" and request.url.path == "/api/v1/firewall/check":
        return
    limit = RATE_LIMIT_BOOSTED if feature_flags.is_enabled("api_rate_limit_boost") else RATE_LIMIT_STANDARD
    if any(part in request.url.path for part in ("/pull/confirm", "/unlock", "/umzug/")):
        limit = 10
    started = time.perf_counter()
    if request.method in ("GET", "HEAD") and limit != 10:
        retry = take_read(ip, claim.get("actor", ""), request.method, request.url.path, limit)
    else:
        retry = await security_worker(take, ip, claim.get("actor", ""), request.method, request.url.path, limit)
    request.state.limit_ms = round((time.perf_counter() - started) * 1000)
    if retry:
        raise HTTPException(429, "Rate limit exceeded", headers={"Retry-After": str(retry)})

async def unhandled_exception_handler(request: Request, exc: Exception):
    """
    Turn any unhandled crash into JSON the dashboard can display.

    Starlette's default is a bare text/plain "Internal Server Error", which is
    exactly what the dashboard toast showed: a 500 with nothing to act on and
    no way to find the cause in the logs. Every crash now carries a short
    incident id that also appears in the container log.
    """
    if is_busy(exc):return busy_response()
    import traceback
    import uuid

    incident = uuid.uuid4().hex[:8]
    logger.error(
        f"[{incident}] Unhandled error on {request.method} {request.url.path}: "
        f"{type(exc).__name__}: {exc}\n{traceback.format_exc()}"
    )

    detail = f"{type(exc).__name__}: {exc}".strip()

    # SQLite trouble is the common case on the host, where db/ is wiped on
    # every redeploy unless a volume is mounted. Say what to do about it.
    text = str(exc).lower()
    if "unable to open database file" in text:
        detail = (
            "The database directory is missing. This happens after a host "
            "redeploy when no volume is mounted at /app/bot/db. It is being "
            "recreated \u2014 please retry in a moment."
        )
    elif "database is locked" in text:
        detail = "The database is busy right now. Please retry in a moment."

    return Response(
        content=json.dumps({"detail": detail, "incident": incident}),
        status_code=500,
        media_type="application/json",
    )


def create_app() -> FastAPI:
    app = FastAPI(
        title=f"{BRAND_NAME} Bot API",
        description=f"REST API + Dashboard for {BRAND_NAME}",
        version="1.0",
        lifespan=lifespan,
        # Die öffentliche Website besitzt selbst /docs. FastAPIs automatisch
        # erzeugte Swagger-Seite fing diesen Pfad vor dem Dashboard-Proxy ab:
        # Navigation und Fußzeile verlinkten dadurch versehentlich die rohe
        # API-Dokumentation. Die Bot-API behält ihre eigene Dokumentation unter
        # /api/v1/docs; nur die drei Routen der übergeordneten Proxy-App werden
        # abgeschaltet.
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    request_log_policy = RequestLogPolicy()

    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        start_time = time.perf_counter()
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start_time) * 1000
        if request.url.path in ("/health", "/api/v1/health") and duration_ms >= 100:
            from utils.gateway_health import slow_probe
            slow_probe(request.url.path == "/api/v1/health", round(duration_ms),
                       getattr(request.state, "firewall_ms", 0), getattr(request.state, "limit_ms", 0))
        request_log_policy.emit(logger, request.method, request.url.path,
                                response.status_code, duration_ms)

        # Feeds dashboard_performance_metrics and slow_query_detector.
        try:
            record_request(request.url.path, duration_ms, response.status_code)
        except Exception:
            pass

        return response

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.add_middleware(SlowAPIMiddleware)

    app.add_exception_handler(Exception, unhandled_exception_handler)
    app.add_exception_handler(PoolTimeout, unhandled_exception_handler)
    if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
        # nginx remains in the host stack. The Python-only stack needs its
        # own equivalent filter; compressed media and SSE are left untouched.
        from starlette.middleware.gzip import GZipMiddleware
        app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=3,
                           exclude_content_types=("image/", "audio/", "video/", "application/zip", "application/octet-stream", "text/event-stream"))

    _extra_origins = [normalize_public_url(o, origin_only=True) or o.strip()
                      for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
    _railway_domain = os.getenv("RAILWAY_PUBLIC_DOMAIN", "")
    _railway_origin = normalize_public_url(f"https://{_railway_domain}", origin_only=True)
    _allowed_origins = list(dict.fromkeys([
        "http://localhost:3000", "http://localhost:8080",
        PUBLIC_WEBSITE_URL,
        *([dashboard_url()] if dashboard_url() else []),
        *([_railway_origin] if _railway_origin else []),
        *(_extra_origins),
    ]))
    if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
        _allowed_origins = [dashboard_url()] if dashboard_url() else []
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health():
        split_hosting = os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte"
        dashboard_ok = False
        if not split_hosting:
            try:
                async with httpx.AsyncClient(timeout=3.0) as client:
                    r = await client.get(f"{DASHBOARD_URL}/api/health")
                    dashboard_ok = r.status_code == 200 and r.json().get("status") == "ok"
            except Exception:
                pass

        bot_instance = getattr(app.state, "bot", None)
        bot_ready = bool(bot_instance and bot_instance.is_ready())
        bot_responsive = False
        loop = get_bot_loop()
        if bot_ready and loop and loop.is_running() and not loop.is_closed():
            try:
                async def tick():
                    return True
                bot_responsive = await asyncio.wait_for(run_on_bot_loop(tick()), timeout=1.0)
            except (TimeoutError, RuntimeError):
                pass

        payload = {
            "status": "ok",
            "bot": BRAND_NAME,
            "bot_ready": bot_ready,
            "bot_responsive": bot_responsive,
            "guild_count": len(getattr(bot_instance, "guilds", [])) if bot_ready else 0,
            "dashboard": "external" if split_hosting else "online" if dashboard_ok else "starting",
        }

        # deployment_health_gate: report unhealthy until the bot is actually
        # connected, so a rolling deploy does not send traffic too early.
        if feature_flags.is_enabled("deployment_health_gate") and not (bot_ready and bot_responsive and (split_hosting or dashboard_ok)):
            payload["status"] = "starting"
            return Response(
                content=json.dumps(payload),
                status_code=503,
                media_type="application/json",
            )

        return payload

    # Bot API ONLY under /api/v1 — NOT /api (so NextAuth /api/auth/* goes to dashboard)
    from api.trusted_actor import authorize_sensitive, TrustedActorMiddleware
    api_app = FastAPI(dependencies=[Depends(verify_api_key), Depends(authorize_sensitive), Depends(api_rate_limit)])
    # The routers live on this sub-app, so the handler has to be here too:
    # one registered on the parent never sees their exceptions.
    api_app.add_exception_handler(Exception, unhandled_exception_handler)
    # OperationalError is handled inside Starlette's exception middleware;
    # unlike the catch-all 500 handler it does not re-raise every busy error
    # into Uvicorn and flood the deployment with repeated tracebacks.
    api_app.add_exception_handler(sqlite3.OperationalError, unhandled_exception_handler)
    api_app.add_exception_handler(PoolTimeout, unhandled_exception_handler)

    async def safe_custom_bot_validation(request: Request, exc: RequestValidationError):
        if "/custom-bot/" in request.url.path or "/admin/custom-bots" in request.url.path or "/admin/music-bots" in request.url.path:
            return Response(content=json.dumps({"detail": "Invalid Custom Bot request."}), status_code=422, media_type="application/json")
        return await request_validation_exception_handler(request, exc)

    api_app.add_exception_handler(RequestValidationError, safe_custom_bot_validation)

    # Keep pending HTTP requests from filling the default thread executor and
    # the three-connection storage pool while the firewall reads its rules.
    firewall_gate = CrossLoopGate(4)

    @api_app.middleware("http")
    async def application_firewall(request: Request, call_next):
        # Firewall control/check routes must never inspect or block themselves.
        # Mounted FastAPI sub-apps may expose either the stripped or full path.
        firewall_path = request.url.path
        if firewall.is_management_path(firewall_path):
            return await call_next(request)
        client_ip = getattr(request.state, "trusted_client_ip", "unknown")
        trusted_internal = False
        started = time.perf_counter()
        if not await firewall_gate.acquire():
            return busy_response()
        evaluation = asyncio.create_task(security_worker(
            firewall.evaluate, client_ip, request.method, request.url.path,
            request.headers.get("user-agent", ""),
            request.headers.get("x-firewall-country", request.headers.get("cf-ipcountry", "")),
            request.headers.get("x-firewall-actor", ""),
            request.headers.get("x-firewall-owner", "") == "1",
            trusted_internal,
        ))
        try:
            try:
                decision = await asyncio.shield(evaluation)
            except (sqlite3.OperationalError, PoolTimeout, TooManyRequests) as error:
                if is_busy(error):
                    return busy_response()
                raise
            except RuntimeError as error:
                if "can't start new thread" in str(error).lower():
                    return busy_response()
                raise
        finally:
            # A cancelled HTTP request must not free capacity while its
            # background evaluation is still using a database connection.
            if evaluation.done():
                firewall_gate.release()
            else:
                def release_when_done(finished):
                    try:
                        finished.exception()
                    except asyncio.CancelledError:
                        pass
                    firewall_gate.release()
                evaluation.add_done_callback(release_when_done)
        request.state.firewall_ms = round((time.perf_counter() - started) * 1000)
        if not decision.get("allowed"):
            return Response(
                content=json.dumps({"detail": decision.get("reason"), "firewall": True}),
                status_code=int(decision.get("status", 403)), media_type="application/json",
                headers={"Retry-After": "60"} if int(decision.get("status", 403)) == 429 else None,
            )
        return await call_next(request)

    # Wrap the whole sub-app rather than moving BaseHTTPMiddleware.call_next
    # across loops: its response events belong to the loop that created them.
    api_app.add_middleware(CustomBotRoutingMiddleware)
    api_app.add_middleware(BotLoopMiddleware, loop_provider=get_bot_loop)
    from api.guild_language import GuildLanguageMiddleware
    api_app.add_middleware(GuildLanguageMiddleware)
    api_app.add_middleware(TrustedActorMiddleware)

    api_app.include_router(custom_bots.router, tags=["Custom Bot"])
    api_app.include_router(music_bots.router, tags=["Music Bots"])

    api_app.include_router(coins.router, prefix="/coins", tags=["Login coins"])
    api_app.include_router(todo.router, prefix="/todo", tags=["To-do"])
    api_app.include_router(bot.router, prefix="/bot", tags=["Bot"])
    api_app.include_router(ideas.router, prefix="/ideas", tags=["Ideas"])
    api_app.include_router(guilds.router, prefix="/guilds", tags=["Guilds"])
    api_app.include_router(dashboard_ai.router, prefix="/dashboard-ai", tags=["Dashboard AI"])
    api_app.include_router(support_operations.router, prefix="/support-operations", tags=["Support Operations"])
    # Nur fuer den offiziellen Support-Server; die Route prueft das selbst noch einmal.
    api_app.include_router(support_ai.router, prefix="/support-ai", tags=["Beta Ticket AI"])
    api_app.include_router(admin.router, prefix="/admin", tags=["Admin"])
    api_app.include_router(support.router, prefix="/support", tags=["Support"])
    api_app.include_router(firewall_route.router, prefix="/firewall", tags=["Firewall"])
    api_app.include_router(claudex.router, prefix="/claudex", tags=["Claudex"])
    api_app.include_router(team_tools.router, prefix="/team-tools", tags=["Team tools"])
    api_app.include_router(operations.router, prefix="/operations", tags=["Planning and reviews"])
    api_app.include_router(shift_tools.router, prefix="/shift-tools", tags=["Shift statistics"])
    api_app.include_router(team.router, prefix="/team", tags=["Team"])
    api_app.include_router(moderation.router, prefix="/moderation", tags=["Moderation"])
    api_app.include_router(actions.router, prefix="/actions", tags=["Actions"])
    api_app.include_router(owner_louckup.router, prefix="/owner-louckup", tags=["Owner Louckup"])
    api_app.include_router(dashboard_settings.router, prefix="/dashboard-settings", tags=["Dashboard Settings"])
    api_app.include_router(access.router, prefix="/access", tags=["Access"])
    api_app.include_router(
        guild_access.router, prefix="/guild-access", tags=["Guild Dashboard Access"]
    )
    api_app.include_router(servers.router, prefix="/servers", tags=["Servers"])
    api_app.include_router(
        servertools.router, prefix="/servertools", tags=["Server Tools"]
    )
    api_app.include_router(tickets.router, prefix="/tickets", tags=["Tickets"])
    api_app.include_router(partnerships.router, prefix="/partnerships", tags=["Partnerships"])
    api_app.include_router(absences.router, prefix="/absences", tags=["Absences"])
    api_app.include_router(rp_assistant.router, prefix="/rp-assistant", tags=["RP assistant"])
    api_app.include_router(case_menu.router, prefix="/case-menu", tags=["Beta game cases"])
    api_app.include_router(discord_control.router, prefix="/discord-control", tags=["Discord Check"])
    api_app.include_router(nicknames.router, prefix="/nicknames", tags=["Free Roblox nicknames"])
    api_app.include_router(applications.router, prefix="/applications", tags=["Applications"])
    api_app.include_router(
        teamupdate.router, prefix="/teamupdate", tags=["Team Update"]
    )
    api_app.include_router(
        webapply.router, prefix="/webapply", tags=["Web Applications"]
    )
    api_app.include_router(
        commands_route.router, prefix="/commands", tags=["Commands"]
    )
    api_app.include_router(
        leveling.router, prefix="/leveling", tags=["Leveling"]
    )
    api_app.include_router(vanity.router, prefix="/vanity", tags=["Vanity Roles"])
    api_app.include_router(
        anonchat.router, prefix="/anonchat", tags=["Anonymous Chat"]
    )
    # Under /admin so the owner-only gate in the dashboard proxy applies:
    # the report names channels and roles across every guild.
    api_app.include_router(diagnose.router, prefix="/admin", tags=["Admin"])
    api_app.include_router(compose.router, prefix="/compose", tags=["Compose"])
    api_app.include_router(
        nukealert.router, prefix="/nukealert", tags=["Anti-Nuke Alerts"]
    )
    api_app.include_router(premium.router, prefix="/premium", tags=["Premium"])
    api_app.include_router(privacy.router, prefix="/privacy", tags=["Privacy"])
    api_app.include_router(
        memberperks.router, prefix="/perks", tags=["Member Perks"]
    )
    api_app.include_router(reactionroles.router, prefix="/perks", tags=["Role Panels"])
    api_app.include_router(extras.router, prefix="/extras", tags=["Extras"])
    api_app.include_router(social.router, prefix="/extras", tags=["Notifications"])
    # Push messages and sign-ins the website passes on. No server in the path.
    api_app.include_router(social.inbox, prefix="/social", tags=["Notifications"])
    api_app.include_router(voice.router, prefix="/voice", tags=["Voice"])
    api_app.include_router(voice_stats.router, prefix="/voice-stats", tags=["Voice Stats"])
    api_app.include_router(personal_voice.router, prefix="/personal-voice", tags=["Personal Voice"])
    api_app.include_router(
        speedrun.router, prefix="/speedrun", tags=["Speedrun"]
    )
    api_app.include_router(verify.router, prefix="/verify", tags=["Verification"])
    api_app.include_router(bot_ban.router, prefix="/bot-ban", tags=["Bot Ban"])
    api_app.include_router(automod.router, prefix="/automod", tags=["Automod"])
    api_app.include_router(
        logging_cfg.router, prefix="/logging", tags=["Logging"]
    )
    api_app.include_router(
        antinuke.router, prefix="/antinuke", tags=["Anti-Nuke"]
    )
    # Broadcasts sit under /admin so the owner-only gate in the dashboard
    # proxy already covers them.
    api_app.include_router(
        broadcast.router, prefix="/admin", tags=["Admin"]
    )
    api_app.include_router(
        giveaways.router, prefix="/giveaways", tags=["Giveaways"]
    )
    # Der Tester-Bereich. Eigenes Präfix statt unter /admin: die
    # Routen prüfen ihre Rechte selbst über die Tester-Rolle, und der
    # /admin-Gate im Dashboard-Proxy lässt nur globale Admins durch --
    # ein Tester käme dort nicht hinein.
    api_app.include_router(
        tester.router, prefix="/tester", tags=["Tester"]
    )
    # Der Support-Warteraum. Wie die uebrigen Server-Funktionen unter
    # einem eigenen Praefix; die Rechte prueft der Dashboard-Proxy
    # anhand der guild_id im Pfad.
    api_app.include_router(
        supportqueue.router, prefix="/supportqueue", tags=["Support Queue"]
    )
    # Der Honeypot. Eigenes Praefix mit guild_id im Pfad -- der
    # Dashboard-Proxy prueft die Rechte daran.
    api_app.include_router(
        honeypot.router, prefix="/honeypot", tags=["Honeypot"]
    )
    # Das Design des Bots je Server. Eigenes Praefix mit guild_id im
    # Pfad -- der Dashboard-Proxy prueft die Rechte daran.
    api_app.include_router(
        design.router, prefix="/design", tags=["Design"]
    )
    # Die Sicherungen. Eigenes Praefix mit guild_id im Pfad -- der
    # Dashboard-Proxy prueft die Rechte daran.
    api_app.include_router(
        backup.router, prefix="/backup", tags=["Backup"]
    )
    # Sprachkanäle mit Menschen-, Bot- und Gesamtzahl je Server.
    api_app.include_router(
        server_stats.router, prefix="/server-stats", tags=["Server Stats"]
    )
    # Die Beta-Antraege fuer Hauptbot-Premium. Bewusst NICHT unter
    # /admin: die Antragsseite steht jedem Angemeldeten offen, nur
    # /beta/admin/* verlangt Admin-Rechte -- das prueft der Proxy.
    api_app.include_router(
        beta.router, prefix="/beta", tags=["Beta"]
    )
    api_app.include_router(music.router, prefix="/music", tags=["Music"])
    api_app.include_router(
        templates.router, prefix="/templates", tags=["Templates"]
    )
    api_app.include_router(
        teamlist.router, prefix="/teamlist", tags=["Teamlist"]
    )
    # Ping-Reaktionen. Unter /admin, weil der Reiter dort sitzt und die
    # Liste global gilt -- der Proxy laesst dorthin nur Admins und
    # Rollen mit der passenden Berechtigung.
    api_app.include_router(
        pingreactions.router, prefix="/admin/ping-reactions", tags=["Admin"]
    )
    # Die Cookie-Bestaetigungen. Bewusst NICHT unter /admin: dort laesst
    # der Dashboard-Proxy nur Angemeldete durch, und `POST /consent`
    # kommt von der oeffentlichen Startseite -- lange bevor sich jemand
    # anmeldet. Das eigene Praefix hat im Proxy eine eigene Regel: die
    # eine schreibende Route ist offen, jedes Lesen verlangt ein Recht.
    api_app.include_router(
        cookies.router, prefix="/cookies", tags=["Cookies"]
    )

    @api_app.get("/health")
    async def api_health():
        return {"status": "ok"}

    # Mount bot API at /api/v1 ONLY
    app.mount("/api/v1", api_app)

    # Louckup — eigener, komplett abgetrennter Bereich unter /louckup.
    #
    # Auch dieser Mount muss VOR dem Catch-All-Dashboard-Proxy stehen.
    try:
        import sys as _sys
        from pathlib import Path as _Path

        _louckup_root = _Path(__file__).resolve().parents[2] / "louckup"
        if _louckup_root.is_dir():
            _sys.path.insert(0, str(_louckup_root))
            from louckup_app.main import create_app as create_louckup_app

            app.mount("/louckup", create_louckup_app())
            logger.info("Louckup mounted at /louckup")
        else:
            logger.warning("Louckup directory missing at %s — /louckup will 404", _louckup_root)
    except Exception as exc:
        logger.error("Failed to mount Louckup at /louckup: %s", exc)

    # Mounts ohne abschliessenden Slash.
    #
    # Seit Starlette 1.x greift ein Mount nur noch auf Pfade, die mit
    # "<mount>/" anfangen. Die nackte Adresse "/louckup" passt also in
    # keinen Mount mehr, und weil der Catch-All-Proxy unten auf alles
    # passt, greift auch die RedirectSlashes-Middleware nicht:
    #
    #     /louckup        -> Catch-All -> Next.js -> 404-Seite
    #     /louckup/healthz-> Mount     -> Louckup -> 200
    #
    # Genau das war der Fehler: healthz ging, die Startseite nicht.
    # Diese Route faengt die nackte Adresse vor dem Catch-All ab.
    @app.get("/louckup", include_in_schema=False)
    async def louckup_root():
        return RedirectResponse(url="/louckup/", status_code=307)

    # Dashboard proxy — handles everything else (including /api/auth/*)
    @app.api_route("/{path:path}", methods=["GET","POST","PUT","DELETE","PATCH","OPTIONS","HEAD"])
    async def proxy_to_dashboard(request: Request, path: str):
        if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
            # No public open proxy and no backend->Vercel->backend loop.
            return Response(content='{"detail":"not_found"}', status_code=404, media_type="application/json")
        target_url = f"{DASHBOARD_URL}/{path}"
        try:
            from api.proxy_transport import forward
            return await forward(request, target_url)
        except httpx.ConnectError:
            return Response(
                content="""<!DOCTYPE html><html><head><title>CloudTIX</title>\n<link rel="icon" type="image/png" sizes="32x32" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAAAAABWESUoAAAAAmJLR0QA/4ePzL8AAAAHdElNRQfqCgoNFgU6LLiKAAACDElEQVQ4y4VTO2uUURScOffu99gkssZgQkpJgogIdgb8AXY2Fins87e0sRT8CYKNWKilaOED8UEIeZjN7n73nrH49ls3i+htzoGZczjcmWEgAADTMnualsg5jCAAQd2AwMjZOK1jyjWFgdjNm9G92xSRvR0Ti7YJlmUUBBISguf2EJYAiAAnJRohFykZcntLSQDRHFIsAyTJUyKzMQEQKxDWW+6djuuy6Flumiz6KCMHuQRWBIuVWky4sr0VP304TmZpcjLyXJQ+zPHSmSIKYalZe3B/nUfPn51fv9a8ff1lyLpKPOXO8Nhypbpa3dvvA8gvcbvW8dNH7ydFkcfDaNVZ4jgkbt7ri0C4AwMHe19/HpwPmWCnJ4KhiNXGRvdjEtS/uxYogPGIEbBY9ivhj27E5ToApAwEEcvB1o2Lah40U4gE2FvZ3d8u5vHmXTIQZGzFWX948+KCuNMnBcAkANzcWvALb10VBMkgCD4eLxAgdwiCQYKajy98AX/1uREkRFH09P3xaHdpDh6+efItOQWxDws5hNXB5lKYEfLZj8PDnEJ2sCaik2E5FnOebNKvJFmCWAMWsslqBOsIWaNMD9kBViACs4mlgQZADh+L3pouBAJukKkR4ZLLmwnohixA/zdt0WoYLIOcZmpmewjstaeTAa5p9GjIasMp9v4VvTZlfw9vF/E4Y16EZt1v874Soo4wJHUAAAAldEVYdGRhdGU6Y3JlYXRlADIwMjYtMTAtMTBUMTM6MjI6MDUrMDA6MDCyyAeUAAAAJXRFWHRkYXRlOm1vZGlmeQAyMDI2LTEwLTEwVDEzOjIyOjA1KzAwOjAww5W/KAAAACh0RVh0ZGF0ZTp0aW1lc3RhbXAAMjAyNi0xMC0xMFQxMzoyMjowNSswMDowMJSAnvcAAAAASUVORK5CYII=">\n<style>body{font-family:system-ui;display:flex;justify-content:center;align-items:center;height:100vh;background:#0a0a0a;color:#fff;margin:0}
.box{text-align:center;padding:40px}.spinner{width:40px;height:40px;border:4px solid #333;border-top-color:#8b5cf6;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 20px}
@keyframes spin{to{transform:rotate(360deg)}}</style></head>
<body><div class="box"><div class="spinner"></div>
<h2>CloudTIX startet...</h2><p>Bitte warte 30 Sekunden und <a href="javascript:location.reload()" style="color:#8b5cf6">lade neu</a>.</p>
</div></body></html>""",
                status_code=503, media_type="text/html",
            )
        except Exception as e:
            from fastapi import HTTPException
            if isinstance(e, HTTPException): raise
            logger.error("Dashboard proxy error (%s)", type(e).__name__)
            return Response(content="Dashboard temporarily unavailable", status_code=502, media_type="text/plain")

    return app
