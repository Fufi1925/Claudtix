"""Verified dashboard access to tenant-scoped Claudex and credit reviews."""
import asyncio
import time
import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from api.dependencies import get_bot, run_on_bot_loop
from utils import ai_chat, claudex_store as store, claudex_knowledge as knowledge, dashboard_roles, guild_locale

router = APIRouter()
_imports = asyncio.Semaphore(2)
_next_import = {}


def actor(request):
    claim = getattr(request.state, 'trusted_actor', None)
    if not claim or claim.get('service') != 'bff' or not str(claim.get('actor', '')).isdigit():
        raise HTTPException(401, 'Verified dashboard session required.')
    parts = request.url.path.removeprefix('/api/v1').split('/')
    if len(parts) > 2 and parts[2] != 'admin' and (claim.get('headers') or {}).get('x-dashboard-guild-access') != parts[2]:
        raise HTTPException(403, 'Verified server dashboard access required.')
    return str(claim['actor'])


async def perform(bot, guild_id, action, data=None, source_id=None, user=''):
    guild = bot.get_guild(guild_id)
    if not guild: raise HTTPException(404, 'Server unavailable.')
    data = data or {}
    try:
        if action != 'get': await ai_chat.require_premium(guild_id)
        if action == 'save': await ai_chat.configure(guild, data.get('config', {}))
        elif action == 'source':
            now = time.monotonic()
            if _next_import.get(guild_id, 0) > now: raise HTTPException(429, 'Please wait before importing another source.')
            _next_import[guild_id] = now + 15
            if len(_next_import) > 5000:
                for key, until in list(_next_import.items()):
                    if until < now: _next_import.pop(key, None)
            async with _imports: await knowledge.add(guild_id, data)
        elif action == 'remove': await store.remove_source(guild_id, source_id)
        elif action == 'request':
            from utils.claudex_safety import SECRET
            if SECRET.search(str(data.get('reason', '')) + str(data.get('feedback', ''))): raise ValueError('knowledge_unsafe')
            await store.request_credits(guild_id, guild.name, user, data.get('reason'), data.get('feedback'), data.get('amount'))
        return await ai_chat.dashboard_state(guild)
    except (ValueError, ai_chat.ChatError) as error:
        raise HTTPException(402 if str(error) == 'premium_required' else 409 if str(error) == 'request_decided' else 400,
            ai_chat.wording(str(error), guild_locale.language(guild_id))) from None
    except discord.HTTPException:
        raise HTTPException(502, ai_chat.wording('channel_permissions', guild_locale.language(guild_id))) from None


async def review(user, request_id=None, data=None):
    # No guild-scoped role can review global grants. Check independently of BFF.
    if not dashboard_roles.is_owner(user) and not any(
            not assignment.guild_ids and 'premium.manage' in dashboard_roles.ROLES_BY_KEY[assignment.role_key].permissions
            for assignment in dashboard_roles.get_assignments(user) if assignment.role_key in dashboard_roles.ROLES_BY_KEY):
        raise HTTPException(403, 'Global premium.manage permission required.')
    if request_id:
        try:
            await store.decide(request_id, user, data.get('approve'), data.get('amount', 0), data.get('note', ''))
        except (ValueError, TypeError): raise HTTPException(409, 'Invalid or already reviewed request.') from None
    return {'requests': await store.requests()}


@router.get('/admin/requests')
async def admin_requests(request: Request):
    return await run_on_bot_loop(review(actor(request)))


@router.post('/admin/requests/{request_id}/decision')
async def decision(request_id: str, data: dict, request: Request):
    return await run_on_bot_loop(review(actor(request), request_id, data))


@router.get('/{guild_id}')
async def state(guild_id: int, request: Request, bot=Depends(get_bot)):
    actor(request)
    return await run_on_bot_loop(perform(bot, guild_id, 'get'))


@router.patch('/{guild_id}')
async def save(guild_id: int, data: dict, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot, guild_id, 'save', data, user=actor(request)))


@router.post('/{guild_id}/sources')
async def source(guild_id: int, data: dict, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot, guild_id, 'source', data, user=actor(request)))


@router.delete('/{guild_id}/sources/{source_id}')
async def remove(guild_id: int, source_id: str, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot, guild_id, 'remove', source_id=source_id, user=actor(request)))


@router.post('/{guild_id}/requests')
async def request_credits(guild_id: int, data: dict, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot, guild_id, 'request', data, user=actor(request)))
