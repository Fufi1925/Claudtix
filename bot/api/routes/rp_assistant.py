"""Manager/OWNER_IDS API for the Premium RP assistant; no provider secrets."""
import asyncio
import re
import discord
from fastapi import APIRouter,Depends,HTTPException,Query,Request
from pydantic import BaseModel,ConfigDict,Field,field_validator
from api.dependencies import get_bot
from api.routes.absences import authorize
from utils import rp_store as store,rp_assistant as service,rp_parser as parser,rp_scan,rp_identities,ticket_ai,guild_locale

router=APIRouter()
ID=re.compile(r'^[1-9][0-9]{16,19}$')
EVENTS={'event','shift_start','shift_end','pause_start','pause_end','uprank','downrank','team_join','team_leave'}

def failure(gid,code,status=400):return HTTPException(status,service.text(gid,code))

def snowflake(value):
    if not ID.fullmatch(str(value)) or int(value)>2**63-1:raise ValueError('Invalid Discord ID')
    return value

class Mapping(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    action:str=Field(default='Action',min_length=1,max_length=100)
    author:str=Field(default='Author',min_length=1,max_length=100)
    target:str=Field(default='Target',min_length=1,max_length=100)
    event_map:dict[str,str]=Field(default_factory=dict,max_length=30)
    @field_validator('event_map')
    @classmethod
    def valid_events(cls,value):
        if any(not k.strip() or len(k)>500 or v not in EVENTS for k,v in value.items()):raise ValueError('Invalid event mapping')
        return value

class Source(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    channel_id:str
    kind:str
    sender_ids:list[str]=Field(default_factory=list,max_length=20)
    sender_policy:str='ids'
    mapping:Mapping=Field(default_factory=Mapping)
    @field_validator('channel_id')
    @classmethod
    def valid_id(cls,v):return snowflake(v)
    @field_validator('sender_ids')
    @classmethod
    def valid_senders(cls,v):return list(dict.fromkeys(snowflake(i) for i in v))
    @field_validator('kind')
    @classmethod
    def valid_kind(cls,v):
        if v not in {'control','knowledge','logs'}:raise ValueError('Invalid source type')
        return v
    @field_validator('sender_policy')
    @classmethod
    def valid_policy(cls,v):
        if v not in {'ids','channel_webhooks'}:raise ValueError('Invalid sender policy')
        return v

class Settings(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    enabled:bool=False
    team_role_ids:list[str]=Field(default_factory=list,max_length=20)
    query_channel_id:str|None=None
    sources:list[Source]=Field(default_factory=list,max_length=20)
    use_shifts:bool=True
    use_absences:bool=True
    use_team_updates:bool=True
    actor:str|None=None
    @field_validator('team_role_ids')
    @classmethod
    def valid_roles(cls,v):return list(dict.fromkeys(snowflake(i) for i in v))
    @field_validator('query_channel_id')
    @classmethod
    def valid_channel(cls,v):return snowflake(v) if v is not None else None

class Action(BaseModel):
    model_config=ConfigDict(extra='forbid')
    actor:str|None=None
    action:str='resume'

class Correction(BaseModel):
    model_config=ConfigDict(extra='forbid')
    actor:str|None=None
    roblox:str=Field(min_length=1,max_length=200)

async def access(bot,gid,request,locked=False):
    actor=request.headers.get('x-firewall-actor','')
    # Resolve owner authority from the bot's configured IDs, never a browser
    # body, query parameter or the forwarded owner flag. Other modules keep
    # their existing manager-only authorization.
    if ID.fullmatch(actor) and int(actor)<=2**63-1 and service.feature_gates.is_owner(int(actor)):
        uid=int(actor)
        guild=bot.get_guild(gid)
        if guild is None:
            raise HTTPException(404,'Server nicht verfügbar.' if guild_locale.language(gid)=='de' else 'Server unavailable.')
    else:
        guild,uid=await authorize(bot,gid,request)
    premium=await asyncio.to_thread(service.feature_gates.can_configure_premium_guild,gid)
    if not premium and not locked:raise failure(gid,'premium',403)
    return guild,uid,premium

@router.get('/{guild_id}')
async def overview(guild_id:int,request:Request,section:str=Query('profiles',pattern='^(profiles|events|knowledge|audit|scan)$'),offset:int=Query(0,ge=0,le=100000),query:str=Query('',max_length=100),bot=Depends(get_bot)):
    guild,_,premium=await access(bot,guild_id,request,locked=True)
    if not premium:return {'premium':False,'language':guild_locale.language(guild_id)}
    config=await store.settings(guild_id)
    data=await store.rows(guild_id,'rp_'+section,25,offset,query.strip()) if section!='scan' else {'items':[],'total':0}
    if section=='profiles':data=await rp_identities.page(guild_id,25,offset,query.strip())
    cursors=await store.rows(guild_id,'rp_cursors',200)
    cog=bot.get_cog('RPAssistant')
    automatic=await rp_identities.status(guild_id)
    automatic['active']=bool(config['enabled'] and service.premium(guild_id) and service.guild_modules.is_enabled(guild_id,'rp-assistant') and cog and cog.owns(guild_id))
    scan_sources,scan_status=rp_scan.snapshot(guild,config,cursors['items'],available=bool(cog and cog.owns(guild_id)),automatic=automatic)
    readable={s['channel_id'] for s in service.readable_sources(guild,config)}
    problem=service.channel_problem(guild,guild.get_channel(int(config['query_channel_id'])) if config['query_channel_id'] else None,config)
    return dict(premium=True,language=guild_locale.language(guild_id),settings=config,records=data,cursors=scan_sources,scan=scan_status,automatic_sources=[automatic],
        ai_configured=ticket_ai.api_key_configured(),channel_safe=problem is None,channel_problem=service.problem_text(guild_id,problem) if problem else '',
        source_warnings=[s['channel_id'] for s in config['sources'] if s['channel_id'] not in readable],
        channels=[{'id':str(c.id),'name':c.name} for c in guild.text_channels if guild.me and c.permissions_for(guild.me).view_channel],
        roles=[{'id':str(r.id),'name':r.name} for r in guild.roles if not r.is_default() and not r.managed])

@router.put('/{guild_id}')
async def save(guild_id:int,data:Settings,request:Request,bot=Depends(get_bot)):
    guild,uid,_=await access(bot,guild_id,request)
    value=data.model_dump(exclude={'actor'})
    for source in value['sources']:
        if source['sender_policy']=='ids':source.pop('sender_policy')
        elif source['kind']!='logs':raise HTTPException(400,'Webhook-Modus nur für Logquellen.' if guild_locale.language(guild_id)=='de' else 'Webhook mode is only available for log sources.')
    if any(not (role:=guild.get_role(int(r))) or role.is_default() or role.managed for r in value['team_role_ids']):
        raise failure(guild_id,'team_setup')
    cids=[s['channel_id'] for s in value['sources']]
    if len(set(cids))!=len(cids) or value['query_channel_id'] in cids:raise failure(guild_id,'source_overlap')
    for source in value['sources']:
        channel=guild.get_channel(int(source['channel_id']))
        if not isinstance(channel,discord.TextChannel):raise failure(guild_id,'channel_missing')
        if source['kind']=='logs' and source.get('sender_policy','ids')=='ids' and not source['sender_ids']:raise HTTPException(400,service.problem_text(guild_id,('source_sender',channel.name)))
    if value['enabled']:
        channel=guild.get_channel(int(value['query_channel_id'])) if value['query_channel_id'] else None
        problem=service.channel_problem(guild,channel,value)
        if problem:raise HTTPException(400,service.problem_text(guild_id,problem))
        readable={s['channel_id'] for s in service.readable_sources(guild,value)}
        for source in value['sources']:
            if source['channel_id'] not in readable:
                raise HTTPException(400,service.problem_text(guild_id,('source_access',guild.get_channel(int(source['channel_id'])).name)))
        if not ticket_ai.api_key_configured():raise failure(guild_id,'ai_setup')
        if not getattr(bot.intents,'message_content',False):raise failure(guild_id,'message_content')
    previous=await store.settings(guild_id)
    await store.save(guild_id,value,uid)
    cog=bot.get_cog('RPAssistant')
    if cog:
        await cog.load(guild_id)
        if value['enabled'] and not previous['enabled'] and cog.owns(guild_id):await cog.control_scan(guild_id,'resume')
    return {'settings':value}

@router.post('/{guild_id}/scan')
async def scan(guild_id:int,data:Action,request:Request,bot=Depends(get_bot)):
    if data.action not in {'start','pause','resume','restart'}:raise HTTPException(400,'Invalid action')
    guild,uid,_=await access(bot,guild_id,request,locked=data.action=='pause')
    config=await store.settings(guild_id)
    cog=bot.get_cog('RPAssistant')
    if not cog:raise HTTPException(503,service.text(guild_id,'busy'))
    if data.action!='pause':
        if not cog.owns(guild_id):raise failure(guild_id,'busy',503)
        if not service.premium(guild_id):raise failure(guild_id,'premium',403)
        if not config['enabled'] or not service.guild_modules.is_enabled(guild_id,'rp-assistant'):raise failure(guild_id,'disabled')
        readable={s['channel_id'] for s in service.readable_sources(guild,config)}
        for source in config['sources']:
            if source['channel_id'] not in readable:
                channel=guild.get_channel(int(source['channel_id']))
                raise HTTPException(400,service.problem_text(guild_id,('source_access',channel.name if channel else source['channel_id'])))
    await cog.control_scan(guild_id,data.action)
    await store.audit(guild_id,uid,'scan_'+data.action)
    cursors=await store.rows(guild_id,'rp_cursors',200)
    rows,status=rp_scan.snapshot(guild,config,cursors['items'],automatic=await rp_identities.status(guild_id))
    return {'status':data.action,'scan':status,'cursors':rows}

@router.put('/{guild_id}/profiles/{user_id}')
async def correct(guild_id:int,user_id:str,data:Correction,request:Request,bot=Depends(get_bot)):
    guild,uid,_=await access(bot,guild_id,request)
    try:snowflake(user_id)
    except ValueError:raise HTTPException(400,'Invalid Discord ID') from None
    try:await service.find_target(guild,user_id)
    except service.RPError:raise failure(guild_id,"ambiguous",400) from None
    candidate=parser.control_identity(data.roblox)
    if candidate is None:raise failure(guild_id,'roblox')
    try:profile=await service.resolve(candidate)
    except service.RPError:raise failure(guild_id,'roblox',502) from None
    try:await store.correct(guild_id,user_id,profile,uid)
    except ValueError:raise HTTPException(409,"Roblox-Zuordnung bereits vorhanden." if guild_locale.language(guild_id)=="de" else "Roblox account is already linked.") from None
    return {'profile':profile}

@router.post('/{guild_id}/profiles/{user_id}/remove')
async def remove(guild_id:int,user_id:str,data:Action,request:Request,bot=Depends(get_bot)):
    _,uid,_=await access(bot,guild_id,request)
    try:snowflake(user_id)
    except ValueError:raise HTTPException(400,'Invalid Discord ID') from None
    await store.forget(guild_id,user_id,uid)
    return {'removed':True}

@router.get('/{guild_id}/sources/{channel_id}/sample')
async def sample(guild_id:int,channel_id:str,request:Request,bot=Depends(get_bot)):
    guild,_,_=await access(bot,guild_id,request)
    config=await store.settings(guild_id)
    source=next((s for s in config['sources'] if s['channel_id']==channel_id and s['kind']=='logs'),None)
    if source is None:raise HTTPException(404,'Source not found')
    channel=guild.get_channel(int(channel_id))
    if source not in service.readable_sources(guild,config):raise failure(guild_id,'channel',403)
    result=[]
    try:
        async with asyncio.timeout(6):
            async for message in channel.history(limit=20):
                if not parser.trusted_log_message(message,source):continue
                for embed in message.embeds[:5]:
                    parsed=parser.webhook_observation(embed,source['mapping']) if source.get('sender_policy')=='channel_webhooks' else parser.parse_embed(embed,source['mapping'])
                    result.append({'message_id':str(message.id),'sender_id':str(message.webhook_id or message.author.id),
                        'fields':parser.embed_payload(embed)['fields'],'parsed':parsed})
                if len(result)>=5:break
    except (TimeoutError,discord.HTTPException):raise failure(guild_id,'busy',502) from None
    return {'samples':result[:5]}
