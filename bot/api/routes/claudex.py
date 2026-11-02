"""Verified dashboard access to tenant-scoped Claudex and credit reviews."""
import asyncio
import time
import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from api.dependencies import get_bot, run_on_bot_loop
from utils import ai_chat, claudex_store as store, claudex_knowledge as knowledge, claudex_diagnostics as diagnostics, dashboard_roles, guild_locale

router = APIRouter()
_imports = asyncio.Semaphore(2)
_next_import = {}
_probe_lock = asyncio.Lock()
_next_probe = {}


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


def require_admin(user):
    # No guild-scoped role can review global grants. Check independently of BFF.
    if not dashboard_roles.is_owner(user) and not any(
            not assignment.guild_ids and 'premium.manage' in dashboard_roles.ROLES_BY_KEY[assignment.role_key].permissions
            for assignment in dashboard_roles.get_assignments(user) if assignment.role_key in dashboard_roles.ROLES_BY_KEY):
        raise HTTPException(403, 'Global premium.manage permission required.')


async def review(user, request_id=None, data=None):
    require_admin(user)
    if request_id:
        try:
            await store.decide(request_id, user, data.get('approve'), data.get('amount', 0), data.get('note', ''))
        except (ValueError, TypeError): raise HTTPException(409, 'Invalid or already reviewed request.') from None
    return {'requests': await store.requests()}


async def provider_test(user, language='de', run=False):
    require_admin(user)
    if not isinstance(language,str) or language not in {'de','en'}:raise HTTPException(400, 'Choose de or en.')
    if not run:
        return {'configured':ai_chat.ticket_ai.api_key_configured(), 'recent':await diagnostics.recent(language)}
    now=time.monotonic()
    if _probe_lock.locked() or ai_chat._provider_lock.locked():return diagnostics.detail('busy',language)
    if _next_probe.get(user,0)>now:
        return diagnostics.detail('test_cooldown',language,retry_after=max(1,int(_next_probe[user]-now)+1))
    if len(_next_probe)>1000:_next_probe.clear()
    _next_probe[user]=now+15
    started=time.monotonic()
    from utils import claudex_safety as policy
    prompt='Schreibe einen kurzen freundlichen Begrüßungssatz.' if language=='de' else 'Write one short, friendly greeting.'
    async with _probe_lock:
        try:
            answer=await ai_chat._provider([{'role':'system','content':policy.system_prompt(store.DEFAULTS,language)}, {'role':'user','content':prompt}])
            answer,safe=ai_chat.finalize_response(answer,language)
            if not safe:raise ai_chat.ProviderFailure('unsafe_response')
            result={'ok':True,'code':'AI_OK','message':'KI-Verbindung erfolgreich.' if language=='de' else 'AI connection successful.', 'answer':answer[:500]}
        except ai_chat.ProviderFailure as error:
            result=diagnostics.detail(error.code,language,error.http_status,error.retry_after)
            try:result['reference']=await diagnostics.record(None,error.code,error.http_status,error.retry_after)
            except Exception:pass
        except Exception:
            result=diagnostics.detail('invalid_response',language)
            try:result['reference']=await diagnostics.record(None,'invalid_response')
            except Exception:pass
    return {**result,'duration_ms':round((time.monotonic()-started)*1000),'checked_at':time.time(),'credits_charged':0}


@router.get('/admin/test')
async def test_state(request: Request, language: str='de'):
    return await run_on_bot_loop(provider_test(actor(request),language))


@router.post('/admin/test')
async def test_run(data: dict, request: Request):
    user=actor(request)
    # The BFF injects its verified actor into JSON bodies. It is never the
    # authority here; bind it to the signed claim before accepting the body.
    if set(data)-{'language','actor'} or 'actor' in data and str(data['actor'])!=user:
        raise HTTPException(400, 'Only the test language can be selected.')
    return await run_on_bot_loop(provider_test(user,data.get('language','de'),run=True),timeout=25)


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
