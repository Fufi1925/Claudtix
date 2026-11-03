"""Free Nicknames dashboard. Only the existing signed guild grant is required."""
import discord
import re
from fastapi import APIRouter,Depends,HTTPException,Query,Request
from pydantic import BaseModel,ConfigDict
from api.dependencies import get_bot,run_on_bot_loop
from api.routes.claudex import actor
from utils import nickname_store as store,nickname_service as service,bot_permissions,guild_modules

router=APIRouter()


def snowflake(value):
    if not re.fullmatch(r'[1-9][0-9]{16,19}',str(value)) or int(value)>2**63-1:raise ValueError('Invalid ID')


class Settings(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    enabled:bool=False
    channel_id:str|None=None
    show_list:bool=False
    actor:str|None=None


async def perform(bot,gid,user,config=None,remove=None,page=0):
    guild=bot.get_guild(gid)
    if not guild:raise HTTPException(404,'Server unavailable.')
    if config:
        if config.channel_id:
            try:snowflake(config.channel_id)
            except ValueError:raise HTTPException(400,'Invalid text channel ID.') from None
        if config.enabled:
            channel=guild.get_channel(int(config.channel_id)) if config.channel_id else None
            if not isinstance(channel,discord.TextChannel) or not bot_permissions.allows(guild,'view_channel','send_messages','embed_links',channel=channel):raise HTTPException(400,'Select a text channel where CloudTIX can publish the panel.')
            if not guild_modules.is_enabled(gid,'nicknames'):raise HTTPException(409,'Enable the Nicknames module first.')
        await store.configure(gid,config.enabled,config.channel_id,config.show_list,user)
        try:await service.reconcile(bot,gid,publish=True)
        except (discord.HTTPException,ValueError,TimeoutError) as error:
            state=await store.panel(gid)
            if state:await store.update_panel(gid,error='discord_'+str(error.status) if isinstance(error,discord.HTTPException) else 'channel',retry_at=0)
            raise HTTPException(502,'Settings saved, but the panel could not be updated. Check the selected channel and retry.') from None
    if remove is not None:
        try:snowflake(remove)
        except ValueError:raise HTTPException(400,'Invalid Discord user ID.') from None
        await store.remove(gid,remove)
    return {'settings':await store.settings(gid),'panel':await store.panel(gid),'records':await store.links(gid,page),
        'free':True,'module_enabled':guild_modules.is_enabled(gid,'nicknames'),
        'channels':[{'id':str(c.id),'name':c.name} for c in guild.text_channels if bot_permissions.allows(guild,'view_channel','send_messages','embed_links',channel=c)]}


@router.get('/{guild_id}')
async def overview(guild_id:int,request:Request,page:int=Query(0,ge=0,le=100000),bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot,guild_id,actor(request),page=page))


@router.put('/{guild_id}')
async def save(guild_id:int,data:Settings,request:Request,bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot,guild_id,actor(request),data),timeout=22)


@router.delete('/{guild_id}/links/{user_id}')
async def remove(guild_id:int,user_id:str,request:Request,bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot,guild_id,actor(request),remove=user_id))
