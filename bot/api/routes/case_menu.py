"""Verified guild grants for Case-Menü; global approvals require premium.manage."""
import discord
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from pydantic import BaseModel, ConfigDict, Field
from api.dependencies import get_bot, run_on_bot_loop
from api.routes.claudex import actor, require_admin
from utils import server_beta, case_menu_store as store, rp_store, rp_assistant, guild_modules, bot_permissions

router = APIRouter()


class Approval(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    guild_id: str
    approved: bool
    actor: str | None = None


class Settings(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    enabled: bool = False
    channel_id: str | None = None
    channel_mode: Literal['combined','separate'] = 'combined'
    kick_channel_id: str | None = None
    ban_channel_id: str | None = None
    kicks: bool = True
    bans: bool = True
    dm_kick_text: str = Field(default='', max_length=1000)
    dm_ban_text: str = Field(default='', max_length=1000)
    actor: str | None = None


async def approvals(user, bot, data=None):
    require_admin(user)
    if data:
        try: await server_beta.approve(data.guild_id,user,data.approved)
        except ValueError as error: raise HTTPException(400,str(error)) from None
    rows = await server_beta.listing()
    for row in rows:
        guild = bot.get_guild(int(row['guild_id']))
        row['name'] = guild.name if guild else ''
    return {'servers': rows, 'applications': 'coming_soon', 'features': ['case-menu']}


@router.get('/admin/servers')
async def admin_list(request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(approvals(actor(request),bot))


@router.post('/admin/servers')
async def admin_approve(data: Approval, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(approvals(actor(request),bot,data))


async def state(bot, gid, user, config=None, offset=0):
    guild = bot.get_guild(gid)
    if not guild: raise HTTPException(404,'Server unavailable.')
    access = await server_beta.access(gid)
    rp = await rp_store.settings(gid)
    rp_enabled = rp['enabled'] and guild_modules.is_enabled(gid,'rp-assistant')
    if config:
        if not access['eligible']: raise HTTPException(403,'Active server Premium and official server Beta approval required.')
        value = config.model_dump(exclude={'actor'})
        if value['enabled']:
            if not rp_enabled: raise HTTPException(409,'Enable the RP assistant first.')
            if not any(s['kind']=='logs' for s in rp_assistant.readable_sources(guild,rp)):
                raise HTTPException(409,'Configure at least one readable, trusted RP log source first.')
            if not guild_modules.is_enabled(gid,'case-menu'): raise HTTPException(409,'Enable the Case menu module first.')
            if not value['kicks'] and not value['bans']: raise HTTPException(400,'Select Kick and/or Ban.')
        fields=['channel_id'] if value['channel_mode']=='combined' else [key+'_channel_id' for key in ('kick','ban') if value[key+'s']]
        for key in ('channel_id','kick_channel_id','ban_channel_id'):
            if value[key]:
                try: server_beta.guild_id(value[key])
                except ValueError: raise HTTPException(400,'Invalid case channel.') from None
        if value['enabled']:
            for key in fields:
                cid=value[key]
                if not cid:raise HTTPException(400,'Select a case channel for each enabled action type.')
                channel = guild.get_channel(int(cid))
                if not isinstance(channel,discord.TextChannel) or not bot_permissions.allows(guild,'view_channel','send_messages','embed_links',channel=channel):
                    raise HTTPException(400,'Select a text channel where CloudTIX can post case panels.')
                if cid in {rp.get('query_channel_id'), *(s['channel_id'] for s in rp['sources'])}:
                    raise HTTPException(400,'Choose a case channel separate from RP queries and sources.')
        await store.configure(gid,value,user)
    result = {**access, 'rp_enabled': rp_enabled, 'applications': 'coming_soon',
        'module_enabled': guild_modules.is_enabled(gid,'case-menu')}
    if not access['eligible']: return result
    return {**result, 'settings': await store.settings(gid), 'records': await store.entries(gid,offset),
        'channels': [{'id':str(c.id),'name':c.name} for c in guild.text_channels if bot_permissions.allows(guild,'view_channel','send_messages','embed_links',channel=c)]}


@router.get('/{guild_id}')
async def overview(guild_id: int, request: Request, offset: int=Query(0,ge=0,le=100000), bot=Depends(get_bot)):
    return await run_on_bot_loop(state(bot,guild_id,actor(request),offset=offset))


@router.put('/{guild_id}')
async def configure(guild_id: int, data: Settings, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(state(bot,guild_id,actor(request),data))
