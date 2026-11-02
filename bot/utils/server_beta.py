"""Server approvals are independent of legacy personal Premium applications.

Every new Beta feature must call access() at configuration AND execution time.
Neither owner/tester status nor a global rollout flag bypasses this gate.
"""
import asyncio
import re
import time
from utils import rp_store, feature_gates

ID = re.compile(r'^[1-9][0-9]{16,19}$')


def guild_id(value):
    value = str(value)
    if not ID.fullmatch(value) or int(value) > 2**63-1:
        raise ValueError('Invalid server ID.')
    return value


async def access(gid):
    async with rp_store.connection() as db:
        approved = bool(await (await db.execute('SELECT 1 FROM server_beta WHERE guild_id=?', (str(gid),))).fetchone())
    premium = await asyncio.to_thread(feature_gates.can_configure_premium_guild, int(gid))
    return {'approved': approved, 'premium': premium, 'eligible': approved and premium}


async def approve(gid, actor, enabled):
    gid = guild_id(gid)
    if type(enabled) is not bool:
        raise ValueError('Choose approve or revoke.')
    async with rp_store.connection() as db:
        if enabled:
            await db.execute('INSERT INTO server_beta VALUES(?,?,?) ON CONFLICT(guild_id) DO NOTHING', (gid, str(actor), time.time()))
        else:
            await db.execute('DELETE FROM server_beta WHERE guild_id=?', (gid,))
        await db.commit()
    await rp_store.audit(gid, actor, 'server_beta_approved' if enabled else 'server_beta_revoked')


async def listing():
    async with rp_store.connection() as db:
        rows = await (await db.execute('SELECT * FROM server_beta ORDER BY granted_at DESC LIMIT 1000')).fetchall()
    result = []
    for row in rows:
        item = dict(row)
        item['premium'] = await asyncio.to_thread(feature_gates.can_configure_premium_guild, int(item['guild_id']))
        result.append(item)
    return result
