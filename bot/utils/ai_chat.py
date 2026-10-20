"""Shared text chat: bounded user history, provider timeouts and spam limits."""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import logging
import os
import re
from pathlib import Path
import time
from urllib.parse import quote
from utils import guild_modules

import discord
import aiohttp
import aiosqlite

DB_PATH = "db/ai_chat.db"
SETTINGS_PATH = "db/ai_data.db"
COOLDOWN = 10
MAX_INPUT = 2000
MAX_TURNS = 20
RETENTION = 30 * 86400
_schema_lock = asyncio.Lock()
_slots = asyncio.Semaphore(4)
_inflight: set[int] = set()
_settings = {}
_notices = {}
log = logging.getLogger(__name__)


class ChatError(ValueError):
    def __init__(self, message):
        super().__init__(message)


@asynccontextmanager
async def connection():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(DB_PATH, timeout=20) as db:
        async with _schema_lock:
            await db.executescript("""
                CREATE TABLE IF NOT EXISTS chat_turns (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL, channel_id INTEGER NOT NULL,
                    role TEXT NOT NULL, content TEXT NOT NULL, created_at REAL NOT NULL);
                CREATE INDEX IF NOT EXISTS chat_scope ON chat_turns(guild_id,user_id,channel_id,id);
                CREATE INDEX IF NOT EXISTS chat_age ON chat_turns(created_at);
                CREATE TABLE IF NOT EXISTS chat_limits (user_id INTEGER PRIMARY KEY,next_at REAL NOT NULL);
            """)
            await db.commit()
        yield db


async def channel_settings(guild_id):
    cached = _settings.get(guild_id)
    if cached and cached[0] > time.monotonic():
        return dict(cached[1])
    Path(SETTINGS_PATH).parent.mkdir(parents=True, exist_ok=True)
    async with _schema_lock, aiosqlite.connect(SETTINGS_PATH, timeout=20) as db:
        await db.execute("CREATE TABLE IF NOT EXISTS chatbot_settings(guild_id INTEGER PRIMARY KEY,enabled INTEGER DEFAULT 0,chatbot_channel_id INTEGER)")
        async with db.execute("PRAGMA table_info(chatbot_settings)") as cursor:
            columns = {row[1] for row in await cursor.fetchall()}
        for name, definition in {"commands_enabled":"INTEGER DEFAULT 1", "cooldown_seconds":"INTEGER DEFAULT 10", "history_pairs":"INTEGER DEFAULT 10", "personality":"TEXT DEFAULT ''"}.items():
            if name not in columns:
                await db.execute(f"ALTER TABLE chatbot_settings ADD COLUMN {name} {definition}")
        async with db.execute("SELECT enabled,chatbot_channel_id,commands_enabled,cooldown_seconds,history_pairs,personality FROM chatbot_settings WHERE guild_id=?", (guild_id,)) as cursor:
            row = await cursor.fetchone()
        await db.commit()
    result = {"enabled": bool(row and row[0]), "channel_id": str(row[1]) if row and row[1] else None,
        "commands_enabled": bool(row[2]) if row else True, "cooldown_seconds": row[3] if row else 10,
        "history_pairs": row[4] if row else 10, "personality": (row[5] or "") if row else ""}
    _settings[guild_id] = (time.monotonic() + 30,result)
    return dict(result)


async def save_settings(guild_id, config):
    await channel_settings(guild_id)
    async with aiosqlite.connect(SETTINGS_PATH, timeout=20) as db:
        await db.execute("""INSERT INTO chatbot_settings(guild_id,enabled,chatbot_channel_id,commands_enabled,cooldown_seconds,history_pairs,personality)
            VALUES (?,?,?,?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET enabled=excluded.enabled,
            chatbot_channel_id=excluded.chatbot_channel_id,commands_enabled=excluded.commands_enabled,
            cooldown_seconds=excluded.cooldown_seconds,history_pairs=excluded.history_pairs,personality=excluded.personality""",
            (guild_id,int(config["enabled"]),int(config["channel_id"]) if config["channel_id"] else None,
             int(config["commands_enabled"]),config["cooldown_seconds"],config["history_pairs"],config["personality"]))
        await db.commit()
    _settings.pop(guild_id,None)
    return await channel_settings(guild_id)


async def configure_channel(guild_id, channel_id, enabled):
    await channel_settings(guild_id)
    # The legacy command only changes its channel fields, preserving advanced
    # dashboard options even if both are edited around the same time.
    async with aiosqlite.connect(SETTINGS_PATH,timeout=20) as db:
        await db.execute("""INSERT INTO chatbot_settings(guild_id,enabled,chatbot_channel_id) VALUES (?,?,?)
            ON CONFLICT(guild_id) DO UPDATE SET enabled=excluded.enabled,chatbot_channel_id=excluded.chatbot_channel_id""",
            (guild_id,int(enabled),channel_id))
        await db.commit()
    _settings.pop(guild_id,None)


async def _reserve(user_id, cooldown=COOLDOWN):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        async with db.execute("SELECT next_at FROM chat_limits WHERE user_id=?",(user_id,)) as cursor:
            row=await cursor.fetchone()
        now=time.time()
        if row and row[0]>now:
            raise ChatError(f"Please wait {max(1,int(row[0]-now)+1)} seconds before sending another AI message.")
        await db.execute("INSERT OR REPLACE INTO chat_limits VALUES (?,?)",(user_id,now+cooldown))
        await db.execute("DELETE FROM chat_limits WHERE next_at<?",(now-86400,))
        await db.commit()


async def _provider(messages):
    groq = os.getenv("GROQ_API_KEY", "").strip()
    google = os.getenv("GOOGLE_API_KEY", "").strip()
    timeout = aiohttp.ClientTimeout(total=35,connect=10)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        if groq:
            async with session.post("https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization":f"Bearer {groq}"},
                    json={"model":os.getenv("AI_CHAT_MODEL","llama-3.3-70b-versatile"),"messages":messages,"max_tokens":1000,"temperature":.7}) as response:
                if response.status!=200:
                    log.warning("AI chat provider returned HTTP %s",response.status)
                    raise ChatError("The AI provider is unavailable or its quota is exhausted. Please try again later.")
                data=await response.json()
                result=data["choices"][0]["message"]["content"]
        elif google:
            model=quote(os.getenv("AI_CHAT_GEMINI_MODEL","gemini-2.5-flash"),safe=".-_")
            contents=[{"role":"model" if message["role"]=="assistant" else "user","parts":[{"text":message["content"]}]} for message in messages if message["role"]!="system"]
            body={"system_instruction":{"parts":[{"text":"\n".join(message["content"] for message in messages if message["role"]=="system")}]},"contents":contents,"generationConfig":{"maxOutputTokens":1000}}
            async with session.post(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",headers={"x-goog-api-key":google},json=body) as response:
                if response.status!=200:
                    log.warning("AI chat provider returned HTTP %s",response.status)
                    raise ChatError("The AI provider is unavailable or its quota is exhausted. Please try again later.")
                data=await response.json()
                result="\n".join(part.get("text","") for part in data.get("candidates",[])[0].get("content",{}).get("parts",[]) if not part.get("thought"))
        else:
            raise ChatError("AI chat is not configured. The bot owner must set GROQ_API_KEY or GOOGLE_API_KEY on the server.")
    if not isinstance(result,str) or not result.strip():
        raise ChatError("The AI provider returned no text. Please try again.")
    return result.strip()[:6000]


async def answer(guild_id,user_id,channel_id,text,*,personality="",automatic=False):
    config = await channel_settings(guild_id)
    if not guild_modules.is_enabled(guild_id,"ai-chat") or (not automatic and not config["commands_enabled"]):
        raise ChatError("AI chat commands are disabled on this server.")
    text=text.strip()
    if not text or len(text)>MAX_INPUT:
        raise ChatError("Please send between 1 and 2000 characters.")
    if not os.getenv("GROQ_API_KEY") and not os.getenv("GOOGLE_API_KEY"):
        raise ChatError("AI chat is not configured. The bot owner must set GROQ_API_KEY or GOOGLE_API_KEY on the server.")
    if user_id in _inflight:
        raise ChatError("Your previous AI message is still being processed.")
    _inflight.add(user_id)
    try:
        await _reserve(user_id,config["cooldown_seconds"])
        if _slots.locked():
            raise ChatError("AI chat is busy. Please try again in a moment.")
        async with _slots:
            async with connection() as db:
                await db.execute("DELETE FROM chat_turns WHERE created_at<?",(time.time()-RETENTION,))
                await db.commit()
                async with db.execute("SELECT role,content FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? ORDER BY id DESC LIMIT ?",(guild_id,user_id,channel_id,config["history_pairs"]*2)) as cursor:
                    history=[{"role":row[0],"content":row[1]} for row in reversed(await cursor.fetchall())]
            # Keep complete recent pairs; other users/channels are never read.
            while sum(len(item["content"]) for item in history)>18000:
                history=history[2:]
            from utils.guild_locale import language as server_language
            chosen_language = "German" if server_language(guild_id) == "de" else "English"
            system="You are CloudTIX, a helpful Discord assistant. Be concise and honest about uncertainty. You can only provide text; do not claim to have moderated users, changed settings or accessed private Discord data."
            personality = "\n".join(filter(None,[config["personality"],personality]))
            if personality:
                system+="\nRequested conversational style: "+str(personality)[:2000]
            system += f"\nReply only in {chosen_language}, the selected server language. Preserve names and code. Do not change language to match the user or the requested style."
            try:
                response=await _provider([{"role":"system","content":system},*history,{"role":"user","content":text}])
            except (aiohttp.ClientError,asyncio.TimeoutError,KeyError,IndexError,TypeError,ValueError) as error:
                if isinstance(error,ChatError): raise
                log.warning("AI chat failed: %s",type(error).__name__)
                raise ChatError("The AI service could not answer. Please try again later.") from error
            async with connection() as db:
                now=time.time()
                await db.executemany("INSERT INTO chat_turns(guild_id,user_id,channel_id,role,content,created_at) VALUES (?,?,?,?,?,?)",[(guild_id,user_id,channel_id,"user",text,now),(guild_id,user_id,channel_id,"assistant",response,now)])
                await db.execute("DELETE FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? AND id NOT IN (SELECT id FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? ORDER BY id DESC LIMIT ?)",(guild_id,user_id,channel_id,guild_id,user_id,channel_id,config["history_pairs"]*2))
                await db.commit()
            return response
    finally:
        _inflight.discard(user_id)


async def clear(guild_id,user_id):
    if user_id in _inflight:
        raise ChatError("Your previous AI message is still being processed.")
    async with connection() as db:
        await db.execute("DELETE FROM chat_turns WHERE guild_id=? AND user_id=?",(guild_id,user_id))
        await db.commit()


async def send(channel,text,*,reply_to=None):
    # Keep long model answers valid and suppress every generated mention.
    for start in range(0,len(text),1900):
        kwargs={"allowed_mentions":discord.AllowedMentions.none()}
        if start==0 and reply_to is not None:
            await reply_to.reply(text[start:start+1900],mention_author=False,**kwargs)
        else:
            await channel.send(text[start:start+1900],**kwargs)


def allow_notice(user_id):
    """Automatic channels should not answer every message in a spam burst."""
    now=time.monotonic()
    if _notices.get(user_id,0)>now:
        return False
    if len(_notices)>5000:
        for key in [key for key,expiry in _notices.items() if expiry<=now]:
            _notices.pop(key,None)
    _notices[user_id]=now+COOLDOWN
    return True


def error_text(error, language):
    text=str(error)
    if not str(language).startswith("de"):
        return text
    wait=re.fullmatch(r"Please wait ([0-9]+) seconds before sending another AI message\.",text)
    if wait:
        return f"Bitte warte {wait[1]} Sekunden, bevor du eine weitere KI-Nachricht sendest."
    return {
        "AI chat commands are disabled on this server.": "KI-Chat-Befehle sind auf diesem Server deaktiviert.",
        "Your previous AI message is still being processed.": "Deine vorherige KI-Nachricht wird noch verarbeitet.",
        "Please send between 1 and 2000 characters.": "Bitte sende zwischen 1 und 2000 Zeichen.",
        "AI chat is busy. Please try again in a moment.": "Der KI-Chat ist ausgelastet. Bitte versuche es gleich erneut.",
        "AI chat is not configured. The bot owner must set GROQ_API_KEY or GOOGLE_API_KEY on the server.": "Der KI-Chat ist noch nicht eingerichtet. Der Bot-Inhaber muss GROQ_API_KEY oder GOOGLE_API_KEY auf dem Server setzen.",
        "The AI provider is unavailable or its quota is exhausted. Please try again later.": "Der KI-Anbieter ist nicht erreichbar oder sein Kontingent ist aufgebraucht. Bitte versuche es später erneut.",
        "The AI provider returned no text. Please try again.": "Der KI-Anbieter hat keinen Text zurückgegeben. Bitte versuche es erneut.",
        "The AI service could not answer. Please try again later.": "Der KI-Dienst konnte nicht antworten. Bitte versuche es später erneut.",
    }.get(text,text)
