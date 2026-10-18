"""Restore orphaned ticket rows from bot-authored Discord evidence only."""
import asyncio
from datetime import datetime, timezone
import logging
import re
import time

from utils import ticket_notify

log = logging.getLogger(__name__)
OPEN = {'t_close', 't_claim', 't_tools', 't_request', 't_lock', 't_unlock', 't_unclaim'}
CLOSED = {'c_reopen', 'c_delete'}


def message_data(message):
    texts, controls = [], set()
    def walk(component):
        if component.get('content'):
            texts.append(str(component['content']))
        if component.get('custom_id'):
            controls.add(component['custom_id'])
        for child in component.get('components', []):
            walk(child)
    for component in getattr(message, 'components', []):
        walk(component.to_dict())
    for embed in getattr(message, 'embeds', []):
        texts.extend((embed.title or '', embed.description or ''))
        texts.extend(f'**{field.name}**\n{field.value}' for field in embed.fields)
    return '\n'.join(texts), controls


def save(cog, guild_id, channel_id, creator_id, number, category_name,
         discord_category_id, created_at, closed_at):
    def write():
        db = cog.db.conn
        # A concurrent creation/recovery always wins over reconstructed data.
        if db.execute('SELECT 1 FROM open_tickets WHERE channel_id=?', (channel_id,)).fetchone():
            return
        categories = db.execute('SELECT category_id,name,discord_category_id FROM ticket_categories WHERE guild_id=?', (guild_id,)).fetchall()
        matches = [row for row in categories if category_name and row['name'] == category_name]
        if len(matches) != 1:
            matches = [row for row in categories if discord_category_id and row['discord_category_id'] == discord_category_id]
        category_id = matches[0]['category_id'] if len(matches) == 1 else None
        db.execute('INSERT OR IGNORE INTO guild_configs(guild_id) VALUES(?)', (guild_id,))
        db.execute('INSERT INTO open_tickets(channel_id,ticket_number,guild_id,creator_id,category_db_id,created_at,closed_at,is_locked,is_claimed) VALUES(?,?,?,?,?,?,?,0,0)',
            (channel_id,number,guild_id,creator_id,category_id,created_at,closed_at))
        db.execute('INSERT OR IGNORE INTO ticket_workflow(channel_id,last_activity,priority) VALUES(?,?,?)', (channel_id,time.time(),'normal'))
        db.execute('INSERT INTO user_ticket_counts(guild_id,user_id,ticket_count) VALUES(?,?,(SELECT COUNT(*) FROM open_tickets WHERE guild_id=? AND creator_id=? AND closed_at IS NULL)) ON CONFLICT(guild_id,user_id) DO UPDATE SET ticket_count=excluded.ticket_count',
            (guild_id,creator_id,guild_id,creator_id))
    cog.db.snapshot(write)


async def recover(cog, interaction):
    from utils.ticket_interactions import defer, read_state, storage
    guild, channel = interaction.guild, interaction.channel
    if not guild or not channel or getattr(getattr(channel, 'guild', None), 'id', None) != guild.id:
        return None
    bot_id = getattr(getattr(cog.bot, 'user', None), 'id', None)
    if not bot_id or not hasattr(channel, 'history'):
        return None
    await defer(interaction, ephemeral=True, thinking=True)
    locks = getattr(cog, '_recovery_locks', None)
    if locks is None:
        locks = cog._recovery_locks = {}
    lock = locks.setdefault(channel.id, asyncio.Lock())
    try:
        async with asyncio.timeout(15), lock:
            current = await storage(interaction, read_state, cog, guild.id, channel.id)
            if current:
                return current
            messages = {}
            for oldest, limit in ((True, 50), (False, 100)):
                async for message in channel.history(limit=limit, oldest_first=oldest):
                    if message.author.id == bot_id:
                        messages[message.id] = message
            # Include the signed interaction's source message, never its text
            # supplied as a command argument or an ordinary member's message.
            source = getattr(interaction, 'message', None)
            if getattr(getattr(source, 'author', None), 'id', None) == bot_id:
                messages[source.id] = source
            evidence, latest = None, None
            for message in sorted(messages.values(), key=lambda item:item.id):
                text, controls = message_data(message)
                if controls & (OPEN | CLOSED):
                    latest = (message, bool(controls & CLOSED))
                if not controls & OPEN:
                    continue
                creator = re.search(r'(?:\*\*)?(?:Creator|Ersteller|Created by)(?:\*\*)?\s*[:：]?\s*<@!?(\d+)>', text, re.I)
                case = re.search(r'\bT-(\d+)-(\d+)\b', text)
                number = re.search(r'Ticket\s*#\s*(\d+)', text, re.I)
                if case and int(case[1]) != guild.id:
                    continue
                if creator and (case or number):
                    category = re.search(r'\*\*(?:Category|Kategorie)\*\*\s*\n([^\n]+)', text, re.I)
                    evidence = (int(creator[1]), int(case[2] if case else number[1]), category[1].strip() if category else '', message)
                    break
            if evidence is None:
                # Older greetings have fewer fields. The persisted notify row
                # independently identifies the creator; action controls still
                # have to be present on an authentic message in this channel.
                notify = await ticket_notify.get_state(channel.id) if latest else None
                if not notify or int(notify['guild_id']) != guild.id:
                    return None
                evidence = (int(notify['creator_id']), None, '', latest[0])
            # Determine state from the newest authentic action card, including
            # a close/reopen cycle after the initial greeting.
            latest = max(((message, bool(message_data(message)[1] & CLOSED))
                for message in messages.values() if message_data(message)[1] & (OPEN | CLOSED)),
                key=lambda item:item[0].id, default=None)
            creator_id, number, category_name, initial = evidence
            created = getattr(initial, 'created_at', None) or getattr(channel, 'created_at', None) or datetime.now(timezone.utc)
            closed = (getattr(latest[0], 'created_at', None) or datetime.now(timezone.utc)).isoformat() if latest and latest[1] else None
            await storage(interaction, save, cog, guild.id, channel.id, creator_id, number,
                category_name, getattr(channel, 'category_id', None), created.isoformat(), closed)
            log.info('Recovered orphaned ticket channel=%s guild=%s from bot-authored evidence', channel.id, guild.id)
            return await storage(interaction, read_state, cog, guild.id, channel.id)
    finally:
        # A lock may have waiters; removing it would allow concurrent writers.
        # Keep it only while another recovery is waiting to acquire it.
        if not lock.locked() and not getattr(lock, '_waiters', None):
            locks.pop(channel.id, None)


async def resolve_state(interaction, cog, guild_id, channel_id):
    from utils.ticket_interactions import read_state, storage
    state = await storage(interaction, read_state, cog, guild_id, channel_id)
    if state is None and channel_id == getattr(interaction.channel, 'id', None) and guild_id == getattr(interaction.guild, 'id', None):
        state = await recover(cog, interaction)
    return state
