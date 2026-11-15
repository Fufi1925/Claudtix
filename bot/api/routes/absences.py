"""Guild-dashboard-authorized configuration and records for the absence panel."""
from utils import guild_owner
import asyncio
import re
import discord
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from api.dependencies import get_bot
from utils.absence_views import banner_options, error_text
from utils import absence_store as store, absence_roles, guild_locale, bot_permissions

router = APIRouter()
ID = re.compile(r"^[1-9][0-9]{16,19}$")


def tr(gid, de, en):
    return de if guild_locale.language(gid) == "de" else en


async def authorize(bot, gid, request):
    value = request.headers.get("x-firewall-actor", "")
    if not ID.fullmatch(value) or int(value) > 2**63-1:
        raise HTTPException(401, tr(gid,"Bitte melde dich an.","Please sign in."))
    guild = bot.get_guild(gid)
    if not guild: raise HTTPException(404, tr(gid,"Server nicht verfügbar.","Server unavailable."))
    uid = int(value)
    claim = getattr(request.state, "trusted_actor", None)
    # Only middleware-verified BFF assertions may attest the existing guild
    # dashboard grant. A browser header, body actor or global role is no proof.
    if (isinstance(claim, dict) and claim.get("service") == "bff"
            and claim.get("actor") == value
            and claim.get("path") == request.url.path and claim.get("method") == request.method
            and request.url.path.removeprefix("/api/v1").split("/")[1:3] == ["absences", str(gid)]
            and (claim.get("headers") or {}).get("x-dashboard-guild-access") == str(gid)):
        return guild, uid
    if not guild_owner.is_owner(guild, uid):
        member = guild.get_member(uid)
        if not member:
            try:
                async with asyncio.timeout(5): member = await guild.fetch_member(uid)
            except (discord.HTTPException, TimeoutError):
                raise HTTPException(403,tr(gid,"Die Serverrechte konnten nicht bestätigt werden.","Server permissions could not be verified.")) from None
        permissions = member.guild_permissions
        if member.bot or not (getattr(permissions, "administrator", False) or getattr(permissions, "manage_guild", False)):
            raise HTTPException(403,tr(gid,
                "Dein angemeldetes Konto benötigt Zugriff auf das Dashboard dieses Servers. Lass dir den Server-Dashboard-Zugang freigeben; zusätzliche Discord-Verwaltungsrechte sind dann nicht nötig.",
                "Your signed-in account needs access to this server's dashboard. Ask for server dashboard access; additional Discord management permissions are then unnecessary."))
    return guild, uid


def cog_for(bot, gid):
    cog = bot.get_cog("Absences")
    if not cog: raise HTTPException(503,tr(gid,"Das Abmeldesystem wird noch geladen.","The absence system is still loading."))
    return cog


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = False
    channel_id: str | None = None
    ask_reason: bool = True
    ask_duration: bool = True
    log_in_chat: bool = False
    show_banner: bool = True
    sync_shifts: bool = False
    absent_role_id: str | None = None
    panel_title: str = Field(default="", max_length=100)
    panel_text: str = Field(default="", max_length=1200)
    actor: str | None = None  # The BFF adds this; identity comes only from its header.


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    actor: str | None = None


class SpecialSettings(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    enabled: bool=False
    threshold_days: int=Field(default=3,ge=1,le=365)
    channel_id: str|None=None
    reviewer_role_ids: list[str]=Field(default_factory=list,max_length=5)
    allow_self_approval: bool=False
    require_rejection_reason: bool=False
    request_title: str=Field(default='',max_length=100)
    request_text: str=Field(default='',max_length=600)
    actor: str|None=None


def channels(guild):
    if not guild.me: return []
    return [c for c in guild.text_channels if bot_permissions.allows(guild,
        "view_channel", "send_messages", "attach_files", "embed_links", channel=c)]


@router.get("/{guild_id}")
async def overview(guild_id: int, request: Request, offset: int = Query(0,ge=0,le=100000), query: str = Query("",max_length=100), active_only: bool = False, bot=Depends(get_bot)):
    guild,_ = await authorize(bot,guild_id,request)
    data = await store.overview(guild_id,offset=offset,query=query.strip(),active_only=active_only)
    data.update(await banner_options(guild_id,data["settings"]))
    data["channels"] = [{"id":str(c.id),"name":c.name} for c in channels(guild)]
    data['roles']=absence_roles.choices(guild) if hasattr(guild,'roles') else []
    data['role_status']=await absence_roles.status(guild_id)
    from utils import absence_special_store as special
    data['special_supported']=True
    data['special_settings']=await special.settings(guild_id)
    data["language"] = guild_locale.language(guild_id)
    data["guild_name"] = guild.name
    data["members"] = {}
    ids = {r["user_id"] for r in data["entries"] + data["active"] + data["users"]}
    ids.update(r["actor_id"] for r in data["audit"] if ID.fullmatch(r["actor_id"]))
    for uid in ids:
        member = guild.get_member(int(uid))
        if member:
            data["members"][uid] = {"name":member.display_name}
    return data


@router.put("/{guild_id}")
async def save(guild_id: int, data: Settings, request: Request, bot=Depends(get_bot), background: BackgroundTasks = None):
    guild,actor = await authorize(bot,guild_id,request)
    value = data.model_dump(exclude={"actor"})
    if 'sync_shifts' not in data.model_fields_set:
        value['sync_shifts'] = (await store.settings(guild_id)).get('sync_shifts', False)
    if 'absent_role_id' not in data.model_fields_set:
        value['absent_role_id']=(await store.settings(guild_id)).get('absent_role_id')
    from utils import absence_special_store as special
    if (await special.settings(guild_id))['enabled'] and not value['ask_duration']:
        raise HTTPException(400,tr(guild_id,'Bei aktivierten Sonderabmeldungen muss die Dauer abgefragt werden.','Special absences require the duration field to stay enabled.'))
    if value['absent_role_id']:
        if not ID.fullmatch(value['absent_role_id']) or int(value['absent_role_id'])>2**63-1:
            raise HTTPException(400,tr(guild_id,'Wähle eine gültige Abwesenheitsrolle.','Choose a valid absence role.'))
        error=absence_roles.role_error(guild,guild.get_role(int(value['absent_role_id'])))
        if error:raise HTTPException(400,tr(guild_id,'Wähle eine normale Rolle unter der Bot-Rolle. Der Bot benötigt Rollen verwalten; Verwaltungs- und Moderationsrollen sind ausgeschlossen.','Choose an ordinary role below the bot role. The bot needs Manage Roles; management and moderation roles are excluded.'))
    if value["channel_id"] and (not ID.fullmatch(value["channel_id"]) or value["channel_id"] not in {str(c.id) for c in channels(guild)}):
        raise HTTPException(400,tr(guild_id,"Wähle einen Textkanal. Der Bot benötigt Kanal ansehen, Nachrichten senden, Links einbetten und Dateien anhängen.","Select a text channel where the bot may view, send messages, embed links and attach files."))
    if value["enabled"] and not value["channel_id"]:
        raise HTTPException(400,tr(guild_id,"Wähle zuerst einen Panel-Kanal.","Choose a panel channel first."))
    options = await banner_options(guild_id,value)
    if not value["show_banner"] and not options["banner_customizable"]:
        raise HTTPException(403,tr(guild_id,"Nur mit aktivem Server-Premium kannst du das Banner ausblenden.","Active server Premium is required to hide the banner."))
    if value["log_in_chat"] and not options["chat_log_customizable"]:
        raise HTTPException(403,tr(guild_id,"Nur mit aktivem Server-Premium kannst du den Chat-Log aktivieren.","Active server Premium is required to enable the chat log."))
    await store.save_settings(guild_id,value,actor)
    # The maintenance loop updates an existing panel after a configuration
    # change; saving never publishes a new message or moves a panel silently.
    cog = bot.get_cog("Absences")
    if cog:
        await cog.load(guild_id)
        if background is not None:background.add_task(cog.sync_roles,guild_id)
        else:await cog.sync_roles(guild_id)
    return {"settings":value,**options}


async def special_data(guild):
    from utils import absence_special_store as special
    result=await special.overview(guild.id)
    result['channels']=[{'id':str(c.id),'name':c.name} for c in channels(guild)]
    result['roles']=[{'id':str(role.id),'name':role.name} for role in reversed(getattr(guild,'roles',[])) if not role.is_default()]
    result['normal_channel_id']=(await store.settings(guild.id)).get('channel_id')
    result['guild_name']=guild.name
    return result


@router.get('/{guild_id}/special')
async def special_overview(guild_id:int,request:Request,bot=Depends(get_bot)):
    guild,_=await authorize(bot,guild_id,request)
    return await special_data(guild)


@router.put('/{guild_id}/special')
async def special_save(guild_id:int,data:SpecialSettings,request:Request,background:BackgroundTasks,bot=Depends(get_bot)):
    guild,actor=await authorize(bot,guild_id,request)
    config=data.model_dump(exclude={'actor'})
    roles=config['reviewer_role_ids']
    if len(set(roles))!=len(roles) or any(not ID.fullmatch(rid) or int(rid)>2**63-1 or not guild.get_role(int(rid)) or guild.get_role(int(rid)).is_default() for rid in roles):
        raise HTTPException(400,tr(guild_id,'Wähle bis zu fünf gültige Freigaberollen, ohne @everyone.','Choose up to five valid reviewer roles, excluding @everyone.'))
    if config['channel_id'] and config['channel_id'] not in {str(c.id) for c in channels(guild)}:
        raise HTTPException(400,tr(guild_id,'Wähle einen Freigabekanal mit den erforderlichen Bot-Rechten.','Choose an approval channel with the required bot permissions.'))
    if config['enabled'] and (not config['channel_id'] or not roles or not (await store.settings(guild_id)).get('channel_id')):
        raise HTTPException(400,tr(guild_id,'Wähle zuerst einen normalen Abmeldekanal, einen Freigabekanal und mindestens eine Freigaberolle.','Choose the regular absence channel, an approval channel and at least one reviewer role first.'))
    from utils import absence_special_store as special
    try:await special.save_settings(guild_id,config,actor)
    except store.Conflict as error:raise HTTPException(409,error_text(guild_id,error)) from None
    cog=bot.get_cog('Absences')
    if cog:
        await cog.load(guild_id)
        background.add_task(cog.sync_special,guild_id)
    return await special_data(guild)


@router.post("/{guild_id}/panel")
async def publish(guild_id: int, data: Action, request: Request, bot=Depends(get_bot)):
    guild,actor = await authorize(bot,guild_id,request)
    try:
        config = await store.settings(guild_id)
        if config["channel_id"] not in {str(c.id) for c in channels(guild)}:
            raise HTTPException(400,tr(guild_id,"Der Panel-Kanal fehlt oder der Bot hat dort nicht alle benötigten Rechte.","The panel channel is missing or the bot lacks the required permissions."))
        return {"panel":await cog_for(bot,guild_id).publish(guild,actor)}
    except store.Conflict as error:
        raise HTTPException(409,error_text(guild_id,error)) from None
    except (discord.HTTPException,TimeoutError):
        raise HTTPException(502,tr(guild_id,"Discord hat die Veröffentlichung nicht bestätigt. Prüfe den Kanal, bevor du erneut sendest.","Discord did not confirm publication. Check the channel before publishing again.")) from None


@router.post("/{guild_id}/entries/{entry_id}/end")
async def end(guild_id: int, entry_id: str, data: Action, request: Request, background: BackgroundTasks, bot=Depends(get_bot)):
    guild,actor = await authorize(bot,guild_id,request)
    cog = cog_for(bot,guild_id)
    try:
        row = await store.end(guild_id,actor,entry_id=entry_id)
        await cog.sync_shifts(guild_id, entry_id=row['id'])
        await cog.sync_roles(guild_id,user_id=row['user_id'])
    except store.Conflict as error:
        raise HTTPException(409,error_text(guild_id,error)) from None
    background.add_task(cog.deliver,guild.id)
    return row
