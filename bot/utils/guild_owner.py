"""CloudTIX server ownership, separate from Discord's immutable owner identity."""
import asyncio
from contextlib import contextmanager
from pathlib import Path
import sqlite3
import threading
import time

import discord

DB_PATH = 'db/guild_dashboard_access.db'
_records = {}
_lock = threading.RLock()


@contextmanager
def connection():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=15)
    db.row_factory = sqlite3.Row
    try:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS guild_ownership (guild_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL, updated_at INTEGER NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS guild_ownership_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, previous_id INTEGER NOT NULL, user_id INTEGER NOT NULL, actor TEXT NOT NULL, changed_at INTEGER NOT NULL)')
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def initialize():
    with _lock, connection() as db:
        fresh = {int(row['guild_id']): dict(row) for row in db.execute('SELECT * FROM guild_ownership')}
        _records.clear()
        _records.update(fresh)


def record(guild_id):
    with _lock:
        return dict(_records.get(int(guild_id), {}))


def owner_id(guild):
    saved = record(getattr(guild, 'id', 0))
    # A departure restores inheritance, including later Discord owner changes.
    assigned = saved.get('user_id') if saved.get('actor') != 'member-left' else None
    return int(assigned or getattr(guild, 'owner_id', 0) or 0)


def is_owner(guild, user_id):
    if guild is None or not str(user_id).isdigit():
        return False
    return int(user_id) in {int(getattr(guild,'owner_id',0) or 0), owner_id(guild)}


def is_assigned(guild, user_id):
    if guild is None:
        return False
    saved = record(guild.id)
    return saved.get('actor') != 'member-left' and str(user_id) == str(saved.get('user_id', ''))


class StaleOwnership(ValueError):
    pass


def assign(guild_id, discord_owner_id, user_id, actor, expected_version):
    with _lock, connection() as db:
        row = db.execute('SELECT * FROM guild_ownership WHERE guild_id=?', (int(guild_id),)).fetchone()
        version = int(row['version']) if row else 0
        if version != expected_version:
            raise StaleOwnership('Die Zuständigkeit wurde inzwischen geändert. Bitte neu laden.')
        previous = int(row['user_id']) if row and row['actor'] != 'member-left' else int(discord_owner_id)
        if previous == int(user_id):
            return False
        now = int(time.time())
        data = dict(guild_id=int(guild_id), user_id=int(user_id), version=version+1, actor=str(actor), updated_at=now)
        db.execute('INSERT INTO guild_ownership VALUES(:guild_id,:user_id,:version,:actor,:updated_at) ON CONFLICT(guild_id) DO UPDATE SET user_id=excluded.user_id,version=excluded.version,actor=excluded.actor,updated_at=excluded.updated_at', data)
        db.execute('INSERT INTO guild_ownership_audit(guild_id,previous_id,user_id,actor,changed_at) VALUES(?,?,?,?,?)', (int(guild_id),previous,int(user_id),str(actor),now))
    # Publish only after the transaction has committed successfully.
    with _lock:
        if data['version'] >= int(_records.get(int(guild_id), {}).get('version', 0)):
            _records[int(guild_id)] = data
    return True


async def member_left(member):
    saved = record(member.guild.id)
    if int(saved.get('user_id', 0)) != member.id:
        return
    try:
        await asyncio.to_thread(assign, member.guild.id, member.guild.owner_id, member.guild.owner_id,
                                'member-left', int(saved['version']))
    except StaleOwnership:
        pass


async def recipient(bot, guild):
    # Cross-process notification reads use the persisted assignment immediately.
    await asyncio.to_thread(initialize)
    user_id = owner_id(guild)
    member = getattr(guild,'owner',None) if user_id == guild.owner_id else None
    if member is None:
        member = getattr(guild,'get_member',lambda _:None)(user_id)
    if member is None and user_id != guild.owner_id:
        try:
            member = await guild.fetch_member(user_id)
        except discord.NotFound:
            await member_left(type('Departed', (), {'id': user_id, 'guild': guild})())
            user_id = int(guild.owner_id)
    return member or bot.get_user(user_id) or await bot.fetch_user(user_id)


async def notify_transfer(member, guild):
    from utils.panels import Panel
    from utils.links import guild_dashboard_url
    from utils.emoji import TICK, ZPEOPLE
    from utils import guild_locale
    en = guild_locale.language(guild.id) != 'de'
    title = 'CloudTIX server ownership' if en else 'CloudTIX-Serverzuständigkeit'
    text = (f'{TICK} You are now the CloudTIX owner for **{discord.utils.escape_markdown(guild.name)}**.\n'
            'You can manage this server in the dashboard and receive its owner notifications.') if en else (
            f'{TICK} Du bist jetzt der CloudTIX-Inhaber für **{discord.utils.escape_markdown(guild.name)}**.\n'
            'Du kannst diesen Server im Dashboard verwalten und erhältst seine Inhaber-Benachrichtigungen.')
    url = guild_dashboard_url(guild.id)
    buttons = [discord.ui.Button(label='Dashboard',url=url,style=discord.ButtonStyle.link,emoji=ZPEOPLE)] if url else []
    view = Panel(title,text,accent=0x737373,buttons=buttons)
    view._cloudtix_guild_id = guild.id
    view._university_dm_custom_copy = True
    await send_notification(member,guild,view=view,allowed_mentions=discord.AllowedMentions.none())


async def send_notification(recipient, guild, *args, **kwargs):
    from utils import guild_locale
    view = kwargs.get('view')
    if view is not None:
        view._cloudtix_guild_id = guild.id
    with guild_locale.scope(guild.id):
        return await recipient.send(*args, **kwargs)
