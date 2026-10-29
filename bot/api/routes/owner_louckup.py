"""Separate from the old lookup. Every data request requires owner + step-up."""
from __future__ import annotations
import hmac
import os
import time
import asyncio
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from api.dependencies import get_bot, run_on_bot_loop
from utils import owner_louckup as store, user_lookup
from utils import owner_oauth, lookup_activity
from utils.lookup_public_sources import github_profiles


def service_guard(authorization: str = Header(default='')):
    key = os.getenv('DASHBOARD_API_KEY', '')
    if not key or not hmac.compare_digest(authorization.encode(), ('Bearer ' + key).encode()):
        raise HTTPException(401, 'Unauthorized')


router = APIRouter(dependencies=[Depends(service_guard)])


def owner_guard(request: Request):
    actor = request.headers.get('x-louckup-actor', '')
    binding = request.headers.get('x-louckup-session', '')
    claim = getattr(request.state, 'trusted_actor', None) or {}
    if claim.get('service') != 'bff' or claim.get('actor') != actor or actor not in store.owner_ids():
        raise HTTPException(403, 'Owner access required')
    if len(binding) != 64 or any(c not in '0123456789abcdef' for c in binding):
        raise HTTPException(401, 'Dashboard session required')
    return actor, binding


@router.get('/status')
async def status(request: Request):
    actor, binding = owner_guard(request)
    expires = store.grant_expires(actor, binding, request.headers.get('x-louckup-grant', ''))
    return {'configured': store.authenticator_key() is not None, 'unlocked': bool(expires), 'expires_at': expires}


@router.post('/unlock')
async def unlock(data: dict, request: Request):
    actor, binding = owner_guard(request)
    try:
        return store.unlock(actor, binding, str(data.get('code', '')))
    except store.AuthError as error:
        raise HTTPException(error.status, error.reason, headers={'Retry-After': str(error.retry)} if error.retry else None)


@router.post('/lock')
async def lock(request: Request):
    owner_guard(request)
    store.lock(request.headers.get('x-louckup-grant', ''))
    return {'unlocked': False}


@router.post('/oauth-snapshot')
async def snapshot(data: dict):
    # Server-to-server only. The browser proxy does not expose this action.
    try:
        owner_oauth.capture(data)
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(400, 'Invalid OAuth snapshot')
    await lookup_activity.note(str((data.get('user') or {}).get('id', '')), 'oauth_authorized', 'verification' if data.get('source') == 'verification' else 'dashboard', method='oauth', scopes=str(data.get('scope') or '').split())
    return {'recorded': True}


@router.get('/users/{user_id}')
async def lookup(user_id: str, request: Request, bot=Depends(get_bot)):
    actor, binding = owner_guard(request)
    if not store.grant_expires(actor, binding, request.headers.get('x-louckup-grant', '')):
        raise HTTPException(403, 'Two-factor authentication required')
    if not store.valid_id(user_id):
        raise HTTPException(400, 'Invalid Discord ID')
    try:
        data = await asyncio.wait_for(run_on_bot_loop(user_lookup.lookup(bot, user_id, details=True)), timeout=15)
    except asyncio.TimeoutError:
        raise HTTPException(504, 'lookup_timeout')
    # Explicit allowlist: no database dump, private messages or OAuth credentials.
    profile = {key: data.get(key) for key in ('user_id', 'found', 'username', 'display_name', 'avatar', 'is_bot', 'created_at',
               'global_name', 'discriminator', 'banner', 'accent_color', 'public_flags', 'public_badges', 'is_system', 'fetched_from_discord',
               'avatar_decoration', 'avatar_decoration_sku_id', 'primary_guild')}
    profile['snowflake_created_at'] = ((int(user_id) >> 22) + 1420070400000) // 1000
    guild_fields = ('guild_id', 'guild_name', 'guild_icon', 'member_count', 'is_owner', 'is_admin', 'top_role', 'joined_at', 'roles',
                    'nickname', 'display_name', 'guild_avatar', 'premium_since', 'timeout_until', 'pending', 'permissions',
                    'permission_names', 'role_details', 'guild_created_at', 'guild_owner_id', 'channel_count', 'role_count')
    guilds = [{key: guild.get(key) for key in guild_fields} for guild in data['guilds']]
    ban = data.get('bot_ban')
    store.record_lookup(actor, user_id)
    oauth = store.oauth_snapshot(user_id)
    public_sources = await github_profiles(oauth)
    activity = await asyncio.to_thread(lookup_activity.report, user_id, guilds)
    dashboard = await asyncio.to_thread(store.login_summary, user_id)
    # Step-up may expire while Discord/public sources are being retrieved.
    if not store.grant_expires(actor, binding, request.headers.get('x-louckup-grant', '')):
        raise HTTPException(403, 'Two-factor authentication required')
    return {'profile': profile, 'bot': {'guilds': guilds, 'cached_member_data': True,
            'members_intent': bool(getattr(getattr(bot, 'intents', None), 'members', False)),
            'guilds_checked': len(bot.guilds),
            'ban': {key: ban.get(key) for key in ('reason', 'banned_at', 'banned_by')} if ban else None},
            'dashboard': dashboard, 'oauth': oauth, 'activity': activity,
            'public_sources': public_sources, 'retrieved_at': int(time.time())}
