"""Bounded, guild-scoped audio imports. Remote URLs never reach FFmpeg."""
from __future__ import annotations

import asyncio
import base64
import binascii
import ipaddress
import json
import os
import re
import shutil
import socket
import time
import uuid
from pathlib import Path

import aiohttp
from aiohttp.abc import AbstractResolver
from aiohttp.helpers import is_ip_address
from yarl import URL
import aiosqlite
from utils import feature_gates
from utils import support_queue as store

MAX_BYTES = 8 * 1024 * 1024
MAX_OUTPUT = 12 * 1024 * 1024
KINDS = {"open", "closed"}
BUILTINS = Path(__file__).resolve().parents[1] / "assets" / "audio"
ROOT = Path(os.environ.get("DATA_DIR") or "db") / "support_audio"
JOBS: dict[str, dict] = {}
TASKS: set[asyncio.Task] = set()
_slots = asyncio.Semaphore(2)
FORMATS = "mp3,wav,ogg,flac,aac,mov,matroska,webm"

class AudioError(ValueError):
    pass

def premium(guild_id, actor=None, *, configure=False):
    return feature_gates.has_premium_access(guild_id, actor, configure=configure)

def builtin(kind):
    return BUILTINS / ("support-waiting.mp3" if kind == "open" else "support-closed.mp3")

def custom_path(guild_id, metadata):
    ident = metadata.get("id", "") if isinstance(metadata, dict) else ""
    if not re.fullmatch(r"[a-f0-9]{32}", ident):
        return None
    return ROOT / str(int(guild_id)) / f"{ident}.ogg"

def selected(guild_id, record, kind):
    metadata = record.get(f"audio_{kind}") or {}
    path = custom_path(guild_id, metadata)
    if path and path.is_file() and premium(guild_id, metadata.get("actor")):
        return path
    return builtin(kind)

def info(guild_id, record, kind):
    metadata = record.get(f"audio_{kind}") or {}
    path = custom_path(guild_id, metadata)
    custom = bool(path and path.is_file())
    active = custom and premium(guild_id, metadata.get("actor"))
    return {"custom": custom, "active": active, "name": metadata.get("name") if custom else None,
            "duration": metadata.get("duration") if custom else None,
            "preview": f"/api/bot/supportqueue/{guild_id}/audio/{kind}" if custom else
                       ("/warteraum.mp3" if kind == "open" else "/support-closed.mp3"),
            "updated_at": metadata.get("updated_at")}

def public_address(value):
    ip = ipaddress.ip_address(value)
    if not ip.is_global or ip.is_multicast or ip.is_reserved:
        return False
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped or ip.sixtofour or ip.teredo:
            return False
        if ip in ipaddress.ip_network("64:ff9b::/96") or ip in ipaddress.ip_network("64:ff9b:1::/48"):
            return False
    return True

def check_url(raw):
    try:
        if len(raw) > 2048:
            raise ValueError()
        url = URL(raw)
        if url.scheme != "https" or not url.host or url.port != 443 or url.user is not None or url.password is not None:
            raise ValueError()
        host = url.host
        if "%" in host:
            raise AudioError("Adress-Zonen sind nicht erlaubt.")
        try:
            ipaddress.ip_address(host)
        except ValueError:
            if is_ip_address(host):
                raise AudioError("Ungültige oder nicht kanonische IP-Adresse.")
            if host.lower() in {"localhost", "metadata.google.internal"} or host.endswith(".local"):
                raise AudioError("Interne Adressen sind nicht erlaubt.")
        else:
            if not public_address(host):
                raise AudioError("Interne Adressen sind nicht erlaubt.")
        return url.with_fragment(None)
    except AudioError:
        raise
    except Exception:
        raise AudioError("Nutze einen direkten HTTPS-Audiolink ohne Zugangsdaten und ohne eigenen Port.") from None

class PublicResolver(AbstractResolver):
    async def resolve(self, host, port=443, family=socket.AF_INET):
        records = await asyncio.get_running_loop().getaddrinfo(host, port, family=family, type=socket.SOCK_STREAM)
        if not records or any(not public_address(r[4][0]) for r in records):
            raise AudioError("Die Audioquelle verweist auf eine interne oder reservierte Adresse.")
        # Return the verified addresses directly; no second, unvalidated DNS lookup.
        return [{"hostname": host, "host": r[4][0], "port": port, "family": r[0],
                 "proto": r[2], "flags": socket.AI_NUMERICHOST} for r in records]
    async def close(self):
        pass

async def download(raw, target):
    url = check_url(raw)
    connector = aiohttp.TCPConnector(resolver=PublicResolver(), use_dns_cache=False)
    timeout = aiohttp.ClientTimeout(total=35, connect=8, sock_read=10)
    async with aiohttp.ClientSession(connector=connector, timeout=timeout, trust_env=False,
                                    auto_decompress=False, cookie_jar=aiohttp.DummyCookieJar()) as session:
        for redirect in range(4):
            async with session.get(url, allow_redirects=False, headers={"Accept-Encoding": "identity"}) as response:
                if response.status in (301, 302, 303, 307, 308):
                    location = response.headers.get("Location", "")
                    url = check_url(str(url.join(URL(location))))
                    continue
                if response.status != 200:
                    raise AudioError("Die Audioquelle ist nicht direkt abrufbar (HTTP-Fehler).")
                content_type = response.headers.get("Content-Type", "").split(";")[0].lower()
                if content_type in {"text/html", "application/json", "application/javascript", "text/javascript"}:
                    raise AudioError("Der Link liefert keine Audiodatei.")
                if response.content_length and response.content_length > MAX_BYTES:
                    raise AudioError("Die Audiodatei darf höchstens 8 MiB groß sein.")
                size = 0
                with target.open("wb") as out:
                    async for chunk in response.content.iter_chunked(65536):
                        size += len(chunk)
                        if size > MAX_BYTES:
                            raise AudioError("Die Audiodatei darf höchstens 8 MiB groß sein.")
                        out.write(chunk)
                return
    raise AudioError("Der Audiolink leitet zu oft weiter.")

async def process(*args, timeout=30):
    # Arguments are passed directly, never through a shell. No user-supplied flags.
    proc = await asyncio.create_subprocess_exec(*args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
    try:
        out, _ = await asyncio.wait_for(proc.communicate(), timeout)
    except BaseException:
        if proc.returncode is None:
            try:
                proc.kill()
            except ProcessLookupError:
                pass
        await proc.wait()
        raise
    if proc.returncode:
        raise AudioError("Diese Datei kann nicht als Audiodatei verarbeitet werden.")
    return out

async def normalize(source, target):
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise AudioError("Auf dem Server fehlt FFmpeg. Bitte den aktuellen Container deployen.")
    restrictions = ["-max_alloc", "67108864", "-protocol_whitelist", "file,pipe", "-format_whitelist", FORMATS]
    raw = await process("ffprobe", "-v", "error", *restrictions, "-show_entries",
                        "format=duration:stream=codec_type", "-of", "json", str(source))
    try:
        details = json.loads(raw)
        duration = float(details["format"]["duration"])
        if not 0 < duration <= store.MAX_TRACK_SECONDS:
            raise ValueError()
        if not any(s.get("codec_type") == "audio" for s in details.get("streams", [])):
            raise ValueError()
    except (KeyError, TypeError, ValueError):
        raise AudioError("Benötigt wird eine Audiodatei mit maximal 10 Minuten Länge.") from None
    await process("ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-threads", "1", "-filter_threads", "1", *restrictions,
                  "-i", str(source), "-map", "0:a:0", "-vn", "-sn", "-dn", "-map_metadata", "-1",
                  "-t", "600", "-ac", "2", "-ar", "48000", "-c:a", "libopus", "-threads", "1", "-b:a", "96k",
                  "-fs", str(MAX_OUTPUT), "-y", str(target), timeout=60)
    if not target.is_file() or target.stat().st_size >= MAX_OUTPUT:
        raise AudioError("Die verarbeitete Audiodatei ist zu groß.")
    return round(duration, 2)

def start_import(guild_id, kind, data, actor):
    if kind not in KINDS:
        raise AudioError("Unbekannte Audiospur.")
    if not premium(guild_id, actor, configure=True):
        raise PermissionError("Eigene Audiodateien sind für Premium verfügbar.")
    now = time.time()
    for key in list(JOBS):
        if JOBS[key]["expires"] < now:
            JOBS.pop(key, None)
    if any(j["guild_id"] == guild_id and j["status"] in {"queued", "processing"} for j in JOBS.values()):
        raise AudioError("Auf diesem Server wird bereits eine Audiodatei verarbeitet.")
    if sum(j["status"] in {"queued", "processing"} for j in JOBS.values()) >= 8 or len(JOBS) >= 200:
        raise AudioError("Die Audioverarbeitung ist ausgelastet. Bitte später erneut versuchen.")
    raw = data.get("url")
    payload = None
    if raw:
        if not isinstance(raw, str):
            raise AudioError("Ungültiger Link.")
        check_url(raw)
    else:
        encoded = data.get("base64", "")
        if not isinstance(encoded, str) or len(encoded) > (MAX_BYTES + 2) // 3 * 4:
            raise AudioError("Die Datei darf höchstens 8 MiB groß sein.")
        try:
            payload = base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError):
            raise AudioError("Die Datei konnte nicht gelesen werden.") from None
        if not payload or len(payload) > MAX_BYTES:
            raise AudioError("Bitte eine Audiodatei bis 8 MiB auswählen.")
    ident = uuid.uuid4().hex
    name = re.sub(r"[^\w. ()\-]", "", str(data.get("name") or "Eigene Audiodatei")[:256])[:90]
    job = {"id": ident, "guild_id": guild_id, "kind": kind, "status": "queued", "expires": now + 900}
    JOBS[ident] = job
    task = asyncio.create_task(_import(job, raw, payload, name, str(actor or "")))
    TASKS.add(task)
    task.add_done_callback(TASKS.discard)
    return {"id": ident, "status": job["status"]}

async def _import(job, url, payload, name, actor):
    folder = ROOT / str(job["guild_id"])
    source = folder / f'{job["id"]}.input'
    target = folder / f'{job["id"]}.ogg'
    try:
        async with _slots:
            job["status"] = "processing"
            folder.mkdir(parents=True, exist_ok=True, mode=0o700)
            if url:
                await download(url, source)
            else:
                source.write_bytes(payload)
            duration = await normalize(source, target)
            if not premium(job["guild_id"], actor, configure=True):
                raise AudioError("Premium ist nicht mehr aktiv. Die bisherige Spur bleibt erhalten.")
            async with aiosqlite.connect(store.DB_PATH) as db:
                await store.ensure_schema(db)
                record = await store.get(db, job["guild_id"])
                old = custom_path(job["guild_id"], record.get('audio_' + job['kind']))
                await store.save(db, job["guild_id"], **{f'audio_{job["kind"]}': {
                    "id": job["id"], "name": name, "duration": duration,
                    "actor": actor, "updated_at": time.time()}})
            if old:
                try:
                    old.unlink(missing_ok=True)
                except OSError:
                    pass  # New audio is committed; a cleanup failure must not remove it.
            job["status"] = "done"
    except asyncio.CancelledError:
        target.unlink(missing_ok=True)
        job.update(status="error", error="Import abgebrochen. Bitte erneut versuchen.")
        raise
    except Exception as exc:
        target.unlink(missing_ok=True)
        job.update(status="error", error=str(exc) if isinstance(exc, AudioError) else
                   "Die Audioquelle konnte nicht sicher verarbeitet werden.")
    finally:
        try:
            source.unlink(missing_ok=True)
        except OSError:
            pass
