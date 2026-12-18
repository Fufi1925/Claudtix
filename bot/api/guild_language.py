"""Server-language context and localisation of recognised stock API fields."""
import asyncio
import json
import re
import sys

from utils import guild_i18n, guild_locale

_module_count = -1
_defaults = set()
_patterns = []


def stock_values():
    global _module_count, _defaults, _patterns
    if _module_count == len(sys.modules): return _defaults, _patterns
    values = {"Welcome", "Goodbye", "Bewerbungen", "Wofür möchtest du dich bewerben?", "Wofuer moechtest du dich bewerben?", "Wähle unten aus, wofür du dich bewerben möchtest."}
    def collect(value):
        if isinstance(value, str) and value.strip(): values.add(value)
        elif isinstance(value, dict):
            for child in value.values(): collect(child)
        elif isinstance(value, (list, tuple)):
            for child in value: collect(child)
    for name, module in tuple(sys.modules.items()):
        if module is None or not name.startswith(("utils.", "api.routes.", "cogs.")): continue
        for key, value in tuple(vars(module).items()):
            if key in {"DEFAULTS", "WELCOME_TEXT", "GOODBYE_TEXT"} or key.startswith("DEFAULT_"):
                collect(value)
    _defaults = values | {guild_i18n.translate(value, language) for value in values for language in ("en", "de")}
    _patterns = []
    for value in _defaults:
        parts = re.split(r"(\{[A-Za-z_][A-Za-z0-9_.]*\})", value)
        if len(parts) > 1 and len(re.sub(r"\{[^}]+\}", "", value)) > 12:
            _patterns.append(re.compile("^" + "".join(".*?" if part.startswith("{") and part.endswith("}") else re.escape(part) for part in parts) + "$", re.S))
    _module_count = len(sys.modules)
    return _defaults, _patterns


def localize_defaults(value, language):
    known, patterns = stock_values()
    # User/server identity and submitted form values are never translated.
    text_keys = {"text", "content", "message", "description", "title", "footer", "button_label", "embed_title", "embed_description", "panel_text", "panel_title", "panel_footer", "welcome_message", "leave_message", "dm_message", "success_text", "dm_success_text", "placeholder", "label", "effect", "hint", "detail"}
    def walk(node, parent=""):
        if isinstance(node, list): return [walk(child, parent) for child in node]
        if not isinstance(node, dict): return node
        out = {}
        for key, child in node.items():
            if isinstance(child, str) and key in {"embed_data", "leave_embed_data"}:
                try:
                    card = json.loads(child)
                    child = json.dumps(walk(card), ensure_ascii=False)
                except (ValueError, TypeError): pass
            elif isinstance(child, str) and (key in text_keys or parent in {"text_defaults", "preview"}):
                if key == "detail" or child in known or any(pattern.fullmatch(child) for pattern in patterns): child = guild_i18n.translate(child, language)
            elif isinstance(child, (list, dict)):
                child = walk(child, key)
            if isinstance(child, str) and key in {"image", "url"}:
                child = guild_i18n.banner(child, language)
            out[key] = child
        return out
    return walk(value)


class GuildLanguageMiddleware:
    def __init__(self, app): self.app = app

    async def __call__(self, scope, receive, send):
        from api.custom_bot_routing import GUILD_SCOPES
        parts = scope.get("path", "").removeprefix("/api/v1").strip("/").split("/")
        gid = int(parts[1]) if len(parts) > 1 and parts[0] in GUILD_SCOPES and parts[1].isdigit() else None
        if scope["type"] == "http" and (parts[:2] == ["verify", "oauth"] or parts[:2] in (["admin", "member-action"], ["admin", "quick-action"])):
            from starlette.requests import Request
            body = await Request(scope, receive).body()
            try:
                data = json.loads(body)
                if isinstance(data, dict) and str(data.get("guild_id", "")).isdigit(): gid = int(data["guild_id"])
            except (ValueError, TypeError): pass
            original_receive, replayed = receive, False
            async def replay():
                nonlocal replayed
                if not replayed:
                    replayed = True
                    return {"type": "http.request", "body": body, "more_body": False}
                return await original_receive()
            receive = replay
        if scope["type"] != "http" or not gid:
            return await self.app(scope, receive, send)
        start, chunks, size, active = None, [], 0, False
        async def localized_send(message):
            nonlocal start, size, active
            if message["type"] == "http.response.start":
                headers = dict(message.get("headers", []))
                active = (scope["method"] == "GET" or message.get("status", 200) >= 400) and b"application/json" in headers.get(b"content-type", b"") and b"content-encoding" not in headers
                if active: start = message; return
            if active and message["type"] == "http.response.body":
                chunks.append(message.get("body", b"")); size += len(chunks[-1])
                if size > 2_000_000:
                    active = False; await send(start)
                    for chunk in chunks: await send({"type": "http.response.body", "body": chunk, "more_body": True})
                    chunks.clear()
                    if not message.get("more_body", False): await send({"type": "http.response.body", "body": b""})
                    return
                if message.get("more_body", False): return
                raw = b"".join(chunks)
                try:
                    raw = json.dumps(await asyncio.to_thread(localize_defaults, json.loads(raw), guild_locale.language(gid)), ensure_ascii=False, separators=(",", ":")).encode()
                except (ValueError, TypeError): pass
                start = {**start, "headers": [(key, value) for key, value in start.get("headers", []) if key != b"content-length"] + [(b"content-length", str(len(raw)).encode())]}
                await send(start); await send({**message, "body": raw}); return
            await send(message)
        with guild_locale.scope(gid):
            # Absence copy is authored in both languages explicitly. Preserve
            # server-authored titles/text verbatim, including words such as
            # "Abmelden" that the generic website catalogue means as sign-out.
            await self.app(scope, receive, send if parts[0] in {"absences", "rp-assistant", "case-menu", "nicknames", "discord-control"} else localized_send)
