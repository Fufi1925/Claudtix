"""Delegate authorized server API calls over supervisor-owned Unix sockets."""
from __future__ import annotations

import asyncio
import json
import os
import sqlite3
import time

from psycopg_pool import PoolTimeout, TooManyRequests

import httpx
from api.loop_bridge import CrossLoopGate
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from api.dependencies import get_bot, verify_api_key
from utils import custom_bots as store

# These APIs use /<module>/<guild_id>/... . No caller-controlled upstream URL.
GUILD_SCOPES = frozenset((
    "guilds", "actions", "guild-access", "servertools", "server-stats", "tickets", "applications",
    "teamupdate", "teamlist", "commands", "leveling", "vanity", "anonchat", "compose", "nukealert",
    "perks", "extras", "voice", "voice-stats", "verify", "automod", "logging", "antinuke", "giveaways", "todo",
    "supportqueue", "honeypot", "design", "backup", "music", "team-tools", "shift-tools", "operations", "absences", "rp-assistant", "case-menu", "nicknames", "discord-control",
))


class CustomBotRoutingMiddleware:
    def __init__(self, app):
        self.app = app
        self._storage_gate = CrossLoopGate(4)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"].removeprefix("/api/v1").strip("/")
        parts = path.split("/")
        request = Request(scope, receive)
        gid = parts[1] if len(parts) > 1 and parts[0] in GUILD_SCOPES and store.SNOWFLAKE.fullmatch(parts[1]) else None
        body = None
        if path.startswith("verify/oauth/") or path in ("admin/member-action", "admin/quick-action"):
            body = await request.body()
            try:
                raw = json.loads(body)
                gid = str(raw.get("guild_id", "")) if isinstance(raw, dict) else None
                if not gid or not store.SNOWFLAKE.fullmatch(gid):
                    gid = None
            except (ValueError, TypeError):
                pass

        replayed = False

        async def replay():
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": body or b"", "more_body": False}
            return await receive()

        downstream_receive = replay if body is not None else receive
        if not store.WORKER and len(parts) > 2 and parts[0] == "verify" and parts[2] == "pull":
            # A bot token alone cannot replace the OAuth application's client
            # secret or use another application's guilds.join user grants.
            # Keep the existing owner checks/challenges in the central API.
            from utils.custom_bot_scope import oauth_control_access
            with oauth_control_access():
                return await self.app(scope, downstream_receive, send)
        if store.WORKER:
            # A worker exposes neither fleet management nor another guild's API.
            if path != "custom-bot-runtime" and gid != str(store.WORKER_GUILD):
                return await JSONResponse({"detail": "This worker only serves its assigned server."}, status_code=403)(scope, receive, send)
            return await self.app(scope, downstream_receive, send)
        if not gid:
            return await self.app(scope, downstream_receive, send)
        if not await self._storage_gate.acquire():
            return await JSONResponse({"detail": "Database busy; retry shortly."}, status_code=503,
                                      headers={"Retry-After": "2"})(scope, receive, send)
        lookup = asyncio.create_task(asyncio.to_thread(store.get, gid))
        try:
            try:
                row = await asyncio.shield(lookup)
            except (sqlite3.OperationalError, PoolTimeout, TooManyRequests) as error:
                from database.resilience import unavailable
                if not unavailable(error):
                    raise
                return await JSONResponse({"detail": "Database busy; retry shortly."}, status_code=503,
                                          headers={"Retry-After": "2"})(scope, receive, send)
            except RuntimeError as error:
                if "can't start new thread" not in str(error).lower():
                    raise
                return await JSONResponse({"detail": "Database busy; retry shortly."}, status_code=503,
                                          headers={"Retry-After": "2"})(scope, receive, send)
        finally:
            if lookup.done():
                self._storage_gate.release()
            else:
                def release_when_done(finished):
                    try:
                        finished.exception()
                    except asyncio.CancelledError:
                        pass
                    self._storage_gate.release()
                lookup.add_done_callback(release_when_done)
        if not row or not row["active_bot_id"] or row["lease_until"] <= time.time():
            return await self.app(scope, downstream_receive, send)
        try:
            authorization = request.headers.get("authorization", "")
            supplied = authorization[7:] if authorization.lower().startswith("bearer ") else ""
            verify_api_key(request, HTTPAuthorizationCredentials(scheme="Bearer", credentials=supplied) if supplied else None)
            from api.trusted_actor import authorize_sensitive
            from utils.signed_claims import issue, worker_actor_key
            authorize_sensitive(request)
            manager = getattr(get_bot(), "custom_bots", None)
            worker = manager.workers.get(gid) if manager else None
            if row["active_bot_id"] == "switching" or row["status"] != "active" or worker is None or worker.process.returncode is not None:
                raise HTTPException(503, "Bot handover in progress. Try again shortly.")
            if body is None:
                body = await request.body()
            headers = {key: value for key, value in request.headers.items()
                       if key.lower() not in ("host", "content-length", "connection", "transfer-encoding")}
            # Workers accept only the same private API key; browser credentials never reach them.
            headers["authorization"] = "Bearer " + os.getenv("DASHBOARD_API_KEY", "")
            claim = getattr(request.state, "trusted_actor", None)
            if claim:
                from utils.security_keys import require_key
                import base64, hashlib, hmac, secrets
                forwarded = dict(claim, iat=int(time.time()), exp=int(time.time())+30, jti=secrets.token_hex(16))
                payload = base64.urlsafe_b64encode(json.dumps(forwarded, separators=(",", ":")).encode()).decode().rstrip("=")
                secret = worker_actor_key(gid, worker.runtime_id)
                mac = hmac.new(secret.encode(), ("cloudtix:actor:v1."+payload).encode(), hashlib.sha256).digest()
                headers["x-cloudtix-actor"] = payload + "." + base64.urlsafe_b64encode(mac).decode().rstrip("=")
            response = await worker.call(request.method, "/api/v1/" + path, params=request.query_params, content=body, headers=headers)
            retained = {key: value for key, value in response.headers.items()
                        if key.lower() in ("content-type", "content-disposition", "retry-after", "x-content-type-options")}
            return await Response(response.content, status_code=response.status_code, headers=retained)(scope, receive, send)
        except HTTPException as exc:
            return await JSONResponse({"detail": exc.detail}, status_code=exc.status_code)(scope, receive, send)
        except httpx.HTTPError:
            # Do not replay a possibly completed write through the main bot.
            return await JSONResponse({"detail": "The custom bot is reconnecting. Try again shortly."}, status_code=503)(scope, receive, send)
