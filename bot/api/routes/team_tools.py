"""Guild-scoped settings and publication for activity, shifts and Discord AI chat."""

from utils.discord_choices import ordered_channels, ordered_roles
import asyncio
import os
import re
from utils.teamlist_media import image_url

import discord
from fastapi import APIRouter, Depends, HTTPException
from api.dependencies import get_bot, run_on_bot_loop
from utils import team_operations as store, ai_chat, guild_modules, feature_audit

router = APIRouter()
_locks = {}
KINDS = {"activity-check", "shifts", "ai-chat"}


def validate(guild, kind, data, current):
    if not isinstance(data,dict): raise ValueError("Ungültige Einstellungen.")
    config = dict(current)
    for key in current:
        if key in data: config[key] = data[key]
    channel_id = config.get("channel_id")
    if channel_id is not None and (not isinstance(channel_id,str) or not channel_id.isdigit() or
            not isinstance(guild.get_channel(int(channel_id)),discord.TextChannel)):
        raise ValueError("Bitte einen vorhandenen Textkanal auswählen.")
    if kind == "ai-chat":
        for key in ("enabled", "commands_enabled"):
            if not isinstance(config[key],bool): raise ValueError("Ungültiger Schalterwert.")
        for key,low,high in (("cooldown_seconds",10,300),("history_pairs",0,10)):
            if type(config[key]) is not int or not low <= config[key] <= high:
                raise ValueError("Cooldown: 10–300 Sekunden. Gesprächsverlauf: 0–10 Nachrichtenpaare.")
        if not isinstance(config["personality"],str) or len(config["personality"])>2000:
            raise ValueError("Der Gesprächsstil darf höchstens 2000 Zeichen enthalten.")
        if config["enabled"] and not channel_id: raise ValueError("Bitte einen vorhandenen Textkanal auswählen.")
    else:
        if kind == "shifts":
            value=config.get("log_channel_id")
            if value is not None:
                channel=guild.get_channel(int(value)) if isinstance(value,str) and value.isdigit() and len(value)<=20 else None
                if not isinstance(channel,discord.TextChannel):
                    raise ValueError("Bitte einen vorhandenen Textkanal für das Schichtprotokoll auswählen.")
                permissions=channel.permissions_for(guild.me) if guild.me else None
                if not permissions or not (permissions.administrator or (permissions.view_channel and permissions.send_messages and permissions.embed_links)):
                    raise ValueError("Der Bot benötigt im Schicht-Log-Kanal Kanal ansehen, Nachrichten senden und Links einbetten.")
        if not isinstance(config["role_ids"],list) or len(config["role_ids"])>25:
            raise ValueError("Bitte höchstens 25 Teamrollen auswählen.")
        for role_id in config["role_ids"]:
            if not isinstance(role_id,str) or not role_id.isdigit(): raise ValueError("Bitte vorhandene Teamrollen auswählen.")
            role = guild.get_role(int(role_id))
            if role is None or role.is_default() or role.managed: raise ValueError("Bitte vorhandene Teamrollen auswählen.")
        config["role_ids"] = list(dict.fromkeys(config["role_ids"]))
        if not isinstance(config["title"],str) or not config["title"].strip() or len(config["title"])>120:
            raise ValueError("Bitte einen Titel mit 1 bis 120 Zeichen eingeben.")
        config["title"] = config["title"].strip()
        if config["language"] not in ("de","en"): raise ValueError("Bitte Deutsch oder Englisch auswählen.")
        for key in ("message", "result_text"):
            if key in config and (not isinstance(config[key],str) or len(config[key])>1200):
                raise ValueError("Nachrichtentexte dürfen höchstens 1200 Zeichen enthalten.")
        config["image_url"]=image_url(config.get("image_url",""))
        if not isinstance(config["color"],str) or (config["color"] != "none" and not re.fullmatch(r"#[0-9a-fA-F]{6}",config["color"])):
            raise ValueError("Bitte eine gültige Hex-Farbe eingeben.")
        for key in ("confirm_label","on_label","off_label"):
            if key in config and (not isinstance(config[key],str) or len(config[key])>80):
                raise ValueError("Button-Texte dürfen höchstens 80 Zeichen enthalten.")
            if key in config:
                config[key]=config[key].strip()
                if any(ord(char)<32 for char in config[key]): raise ValueError("Button-Texte dürfen keine Steuerzeichen enthalten.")
        if kind=="activity-check":
            if not isinstance(config["result_roles_enabled"],bool): raise ValueError("Ungültiger Schalterwert.")
            if config["active_role_id"] and config["active_role_id"]==config["inactive_role_id"]:
                raise ValueError("Aktiv- und Inaktiv-Rolle müssen verschieden sein.")
            if config["result_roles_enabled"] and not (config["active_role_id"] or config["inactive_role_id"]):
                raise ValueError("Bitte mindestens eine Statusrolle auswählen.")
            for key in ("active_role_id","inactive_role_id"):
                value=config[key]
                if value is None: continue
                if not isinstance(value,str) or not value.isdigit(): raise ValueError("Bitte eine vorhandene Statusrolle auswählen.")
                role=guild.get_role(int(value))
                if config["result_roles_enabled"] and (not role or role.is_default() or role.managed or not guild.me or role>=guild.me.top_role):
                    raise ValueError("Statusrollen müssen unter der Bot-Rolle stehen und dürfen keine verwalteten Rollen sein.")
            if config["result_roles_enabled"] and not (guild.me and (guild.me.guild_permissions.administrator or guild.me.guild_permissions.manage_roles)):
                raise ValueError("Der Bot benötigt Rollen verwalten für die Statusrollen.")
        if kind == "activity-check" and (type(config["minutes"]) is not int or not 1<=config["minutes"]<=10080):
            raise ValueError("Die Dauer muss zwischen 1 und 10080 Minuten liegen.")
    if channel_id:
        channel = guild.get_channel(int(channel_id))
        permissions = channel.permissions_for(guild.me) if guild.me else None
        if not permissions or not (permissions.administrator or (permissions.view_channel and permissions.send_messages and
                (kind=="ai-chat" or (permissions.embed_links and permissions.read_message_history)))):
            raise ValueError("Der Bot benötigt Kanal ansehen, Nachrichten senden, Links einbetten und Nachrichtenverlauf anzeigen.")
    return config


async def state(guild,kind):
    if kind=="ai-chat": return await ai_chat.dashboard_state(guild)
    config = await ai_chat.channel_settings(guild.id) if kind=="ai-chat" else await store.settings(guild.id,kind)
    result = {"config":config, "channels":[{"id":str(c.id),"name":c.name} for c in ordered_channels(guild, "text_channels")],
        "roles":[{"id":str(r.id),"name":r.name,"assignable":bool(guild.me and r<guild.me.top_role)} for r in ordered_roles(guild) if not r.is_default() and not r.managed],
        "module_enabled":guild_modules.is_enabled(guild.id,kind)}
    if kind=="activity-check":
        async with store.connection() as db:
            async with db.execute("SELECT id,title,deadline,state,channel_id,message_id FROM activity_checks WHERE guild_id=? ORDER BY created_at DESC LIMIT 15",(guild.id,)) as cursor:
                rows=await cursor.fetchall()
        checks=[]
        for row in rows:
            yes,no=await store.result(row["id"])
            checks.append({**dict(row),"channel_id":str(row["channel_id"]),"message_id":str(row["message_id"]) if row["message_id"] else None,
                "responded":len(yes),"pending":len(no),"role_progress":await store.role_progress(row["id"])})
        result["checks"]=checks
    elif kind=="shifts":
        result["active"]=[{"user_id":str(row["user_id"]),"started_at":row["started_at"],"paused_at":row["paused_at"],
            "name":guild.get_member(row["user_id"]).display_name if guild.get_member(row["user_id"]) else str(row["user_id"])} for row in await store.active_shifts(guild.id)]
        async with store.connection() as db:
            async with db.execute("SELECT channel_id,message_id FROM shift_panels WHERE guild_id=?",(guild.id,)) as cursor:
                panel=await cursor.fetchone()
        result["panel"]={"channel_id":str(panel[0]),"message_id":str(panel[1])} if panel else None
    else:
        result["provider_configured"] = bool(os.getenv("GROQ_API_KEY") or os.getenv("GOOGLE_API_KEY"))
    return result


async def handle(bot,guild_id,kind,action,data=None,check_id=None,expected_digest=None):
    if kind not in KINDS: raise HTTPException(404,"Unknown team tool.")
    guild=bot.get_guild(guild_id)
    if guild is None: raise HTTPException(404,"Der Bot ist nicht auf diesem Server.")
    async with _locks.setdefault((guild_id,kind),asyncio.Lock()):
        try:
            if action=="get": return await state(guild,kind)
            data=data or {}
            if action=="save":
                current=await ai_chat.channel_settings(guild_id) if kind=="ai-chat" else await store.settings(guild_id,kind)
                if expected_digest is not None:
                    from utils.configuration_review import digest
                    if digest(current) != expected_digest:
                        raise HTTPException(409,"Settings changed after review. Refresh the package.")
                config=data.get("config",{}) if kind=="ai-chat" else validate(guild,kind,data.get("config",{}),current)
                if kind=="ai-chat":
                    await ai_chat.require_premium(guild_id)
                    await ai_chat.configure(guild,config)
                else:
                    await store.save_settings(guild_id,kind,config,actor_id=data.get("actor"))
                    if kind=="shifts" and bot.get_cog("TeamOperations"):
                        bot.get_cog("TeamOperations")._next_reconcile.pop(guild_id,None)
                        await bot.get_cog("TeamOperations").refresh_panel(guild)
            else:
                if action not in {"report","cancel"} and not guild_modules.is_enabled(guild_id,kind): raise ValueError("Das Modul ist deaktiviert.")
                cog=bot.get_cog("TeamOperations")
                if cog is None: raise HTTPException(503,"Team-Funktionen werden gestartet. Bitte erneut versuchen.")
                if action=="publish" and kind in store.DEFAULTS:
                    config=validate(guild,kind,{},await store.settings(guild_id,kind))
                    channel=guild.get_channel(int(config["channel_id"])) if config["channel_id"] else None
                    if kind=="activity-check":
                        actor=str(data.get("actor",""))
                        if not actor.isdigit(): raise HTTPException(400,"Fehlende Benutzerkennung.")
                        await cog.publish_activity(guild,channel,int(actor),config)
                    else: await cog.publish_shift_panel(guild,channel,actor_id=data.get("actor"))
                elif kind=="activity-check" and action in {"end","cancel","report","retry-roles"}:
                    check=await store.get_check(check_id)
                    if not check or check["guild_id"]!=guild_id: raise HTTPException(404,"Check nicht gefunden.")
                    if action=="report":
                        yes,no=await store.result(check_id)
                        return {"responded":[str(uid) for uid in yes],"pending":[str(uid) for uid in no]}
                    if action=="end": await cog.request_finish(check)
                    elif action=="retry-roles":
                        async with store.lock(guild_id),store.connection() as db:
                            async with db.execute("SELECT state FROM activity_checks WHERE id=? AND guild_id=?",(check_id,guild_id)) as cursor:
                                current=await cursor.fetchone()
                            if not current or current[0]!="closed": raise ValueError("Bitte warte, bis die Auswertung abgeschlossen ist.")
                            cursor=await db.execute("UPDATE activity_role_actions SET status='pending',detail='' WHERE check_id=? AND status='failed'",(check_id,))
                            if not cursor.rowcount: raise ValueError("Es gibt keine fehlgeschlagenen Rollenänderungen.")
                            await db.execute("UPDATE activity_checks SET state='closing' WHERE id=?",(check_id,)); await db.commit()
                        await cog.request_finish(check)
                    else:
                        async with store.lock(guild_id),store.connection() as db:
                            cursor=await db.execute("UPDATE activity_checks SET state='cancelled' WHERE id=? AND guild_id=? AND state='open'",(check_id,guild_id))
                            if not cursor.rowcount: raise ValueError("Dieser Aktivitäts-Check ist bereits beendet.")
                            await db.commit()
                        channel=guild.get_channel(check["channel_id"])
                        if channel and check["message_id"]:
                            try:
                                message=await channel.fetch_message(check["message_id"])
                                if message.author.id==bot.user.id: await message.edit(view=None)
                            except discord.HTTPException: pass
                else: raise HTTPException(404,"Unknown action.")
            await feature_audit.log_action("team_tools_"+kind+"_"+action,guild_id=guild_id,actor=str(data.get("actor","")))
            return await state(guild,kind)
        except ValueError as error: raise HTTPException(400,str(error)) from error
        except discord.HTTPException as error: raise HTTPException(502,"Discord konnte diese Aktion nicht abschließen. Bitte Kanalrechte prüfen und erneut versuchen.") from error


@router.get("/{guild_id}/{kind}")
async def get(guild_id:int,kind:str,bot=Depends(get_bot)):
    return await run_on_bot_loop(handle(bot,guild_id,kind,"get"))


@router.patch("/{guild_id}/{kind}")
async def save(guild_id:int,kind:str,data:dict,bot=Depends(get_bot)):
    return await run_on_bot_loop(handle(bot,guild_id,kind,"save",data))


@router.post("/{guild_id}/{kind}/publish")
async def publish(guild_id:int,kind:str,data:dict,bot=Depends(get_bot)):
    return await run_on_bot_loop(handle(bot,guild_id,kind,"publish",data))


@router.post("/{guild_id}/activity-check/{check_id}/{action}")
async def check_action(guild_id:int,check_id:str,action:str,data:dict,bot=Depends(get_bot)):
    return await run_on_bot_loop(handle(bot,guild_id,"activity-check",action,data,check_id))
