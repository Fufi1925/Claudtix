"""Guild-local role planning and permission reports for the MCP bridge."""
import discord
from utils.ai_dashboard import check
from utils import feature_audit

READS = {"audit", "access", "references", "rules", "templates", "report"}
PRESETS = {
    "support": ["read_message_history"],
    "moderator": ["manage_messages", "moderate_members"],
    "senior": ["manage_messages", "moderate_members", "kick_members"],
    "lead": ["manage_messages", "moderate_members", "kick_members", "ban_members"],
}
DANGEROUS = ("administrator", "manage_guild", "manage_roles", "manage_channels",
             "manage_webhooks", "ban_members", "kick_members", "moderate_members")


def visible(guild, actor):
    return [c for c in guild.channels if c.permissions_for(actor).view_channel
            and c.permissions_for(guild.me).view_channel]


def report(guild, actor, subject=None):
    channels = []
    for c in visible(guild, actor):
        if subject is not None:
            p = c.permissions_for(subject)
            if p.view_channel:
                channels.append(dict(name=c.name, id=str(c.id), type=str(c.type),
                                     allowed=[key for key, value in p if value]))
            continue
        issues = []
        public = c.permissions_for(guild.default_role)
        if public.view_channel and any(k in c.name.casefold() for k in ("staff", "team", "intern", "admin")):
            issues.append("Possibly public staff channel")
        if public.view_channel and public.manage_messages:
            issues.append("Everyone can manage messages")
        if not c.permissions_for(guild.me).send_messages and isinstance(c, discord.TextChannel):
            issues.append("Bot cannot send")
        if issues:
            channels.append(dict(name=c.name, id=str(c.id), issues=issues))
    if subject is not None:
        return dict(subject=str(subject.id), channels=channels, scope="Visible to operator and bot. Role view excludes other roles.")
    roles = []
    for r in guild.roles:
        flags = [k for k in DANGEROUS if getattr(r.permissions, k)]
        if flags or r >= guild.me.top_role:
            roles.append(dict(name=r.name, id=str(r.id), sensitive=flags, above_bot=r >= guild.me.top_role))
    return dict(roles=roles, channels=channels, bot_missing=[k for k in
                ("manage_roles","manage_channels","send_messages","embed_links")
                if not getattr(guild.me.guild_permissions,k)])


async def references(guild, actor, role):
    import asyncio
    from api.routes import verify
    from utils import autorole_store, reaction_role_store
    from utils.ai_dashboard import snapshot
    rid = str(role.id)
    data = await verify.store.get_settings(await verify.db_manager.get_connection(verify.store.DB_PATH), guild.id)
    auto = await asyncio.to_thread(autorole_store.load, guild.id)
    panels = await asyncio.to_thread(reaction_role_store.panels, guild.id)
    tickets = await snapshot("tickets", guild, actor, None)
    from utils.ai_dashboard import workspace
    refs=["role rule"] if rid in workspace(("0",guild.id),"rules") else []
    if any(k.startswith(rid+"-") for k in workspace(("0",guild.id),"schedules")):
        refs.append("scheduled role")
    refs += [key for key in ("verified_role_id","unverified_role_id") if str(data.get(key)) == rid]
    if rid in map(str, data.get("verified_role_ids") or []):
        refs.append("verified_role_ids")
    for group in ("humans","bots"):
        if rid in map(str, auto[group]):
            refs.append("autorole."+group)
    refs += ["role panel:"+(p["name"] or p["panel_id"]) for p in panels
             if any(rid == row["role_id"] for row in p["roles"]) or rid in p["required_roles"]+p["blocked_roles"]]
    for p in tickets["panels"]:
        if any(rid in map(str, item.get("staff_roles") or []) for item in [p,*p["category_settings"]]):
            refs.append("ticket:"+p["name"])
    refs.extend("channel:"+c.name for c in visible(guild,actor) if role in c.overwrites)
    return refs


def candidates(guild, actor, role, source, excluded, days, now, remove=False):
    check(guild.chunked, "Complete member list required", 409)
    check(type(days) is int and 0 <= days <= 3650, "Invalid number of days")
    result = []
    for m in guild.members:
        if m.bot or m.id in (actor.id, guild.owner_id) or (role in m.roles) != remove:
            continue
        if source and source not in m.roles or any(r in m.roles for r in excluded):
            continue
        if days and (not m.joined_at or (now-m.joined_at).days < days):
            continue
        if m.top_role >= guild.me.top_role or actor.id != guild.owner_id and m.top_role >= actor.top_role:
            continue
        result.append(str(m.id))
    return sorted(result)


def safe_auto(role):
    return not any(v for k,v in role.permissions if k not in {
        "view_channel","read_messages","read_message_history","send_messages","add_reactions"
    }) and not any(role in c.overwrites for c in role.guild.channels)


async def group_action(bot, device, args, approved, guild, actor, role, original, resolve):
    from utils.ai_dashboard import workspace, manage_role
    import time
    op=args["operation"]
    key=str(role.id)
    owner=("0",guild.id)
    rules=workspace(owner,"rules")
    changes={}
    ids=[]
    if op in ("rule","stop_rule"):
        check(not args.keys()-{"action","operation","role","days","messages","voice_minutes"},"Unexpected rule fields")
        changes["previous"]=rules.get(key)
        if op=="rule":
            check(not any(k.startswith(key+"-") for k in workspace(owner,"schedules")),"Role has schedules",409)
            days=args.get("days",0)
            messages=args.get("messages",0)
            voice=args.get("voice_minutes",0)
            check(all(type(n) is int and 0<=n<=limit for n,limit in
                      [(days,3650),(messages,10000000),(voice,43200)]) and any((days,messages,voice)),
                  "Choose a positive tenure or activity threshold")
            changes.update(messages=messages,voice_minutes=voice)
            check(safe_auto(role) and guild.chunked,"Requires complete member cache and basic role without channel overrides",409)
            changes.update(days=days,actor=str(actor.id),permissions=str(role.permissions.value))
        else:
            check(key in rules,"No such rule",404)
    else:
        check(not args.keys()-{"action","operation","role","source","exclude","days"},"Unexpected group fields")
        def lookup(name):
            r=guild.get_role(resolve(guild.roles,name))
            check(r,"Missing filter role",404)
            return r
        source=lookup(args["source"]) if "source" in args else None
        exclude=args.get("exclude",[])
        check(isinstance(exclude,list) and len(exclude)<=25,"Invalid exclusions")
        excluded=[lookup(x) for x in exclude]
        check(role.permissions<=actor.guild_permissions and role.permissions<=guild.me.guild_permissions
              and not role.permissions.administrator,"Insufficient permissions",403)
        ids=candidates(guild,actor,role,source,excluded,args.get("days",0),discord.utils.utcnow(),op=="bulk_remove")
        changes.update(count=len(ids),source=str(source.id) if source else None,exclude=[str(r.id) for r in excluded],
                       days=args.get("days",0),targets=ids[:50])
    step=dict(type="dashboard",module="roles",action="role_"+op,role_id=key,role_name=role.name,
              original=original,request=args,changes=changes)
    if approved is None:
        return step
    check(all(approved[k]==step[k] for k in ("original","changes","action","role_id")),"Group changed",409)
    check(device.expires>time.monotonic(),"Session expired",403)
    if op in ("rule","stop_rule"):
        if op=="rule":
            rules[key]={k:v for k,v in changes.items() if k!="previous"}
        else:
            del rules[key]
        workspace(owner,"rules",rules)
        approved["verified"]=workspace(owner,"rules")==rules
        await feature_audit.log_action("ai_role",actor=str(actor.id),guild_id=guild.id,detail=f"{op} {key}")
        return {"rules":rules,"verified":approved["verified"]}
    done=[]
    for mid in ids[:50]:
        fresh=await guild.fetch_member(int(mid))
        check((role in fresh.roles)==(op=="bulk_remove") and not fresh.bot and
              (not source or source in fresh.roles) and not any(r in fresh.roles for r in excluded)
              and (not changes["days"] or fresh.joined_at and (discord.utils.utcnow()-fresh.joined_at).days>=changes["days"]),
              "Member changed",409)
        request=dict(operation="assign" if op=="bulk_assign" else "remove",role=key,member=mid)
        single=await manage_role(bot,device,request)
        check(single["original"]==original,"Role changed",409)
        result=await manage_role(bot,device,request,single)
        check(result["verified"],"Membership not confirmed",409)
        done.append(mid)
        approved["after_role"]={"completed":done}
    approved["verified"]=True
    return {"completed":done,"remaining":len(ids)-len(done),"verified":True}


def voice_matches(gid, minutes, now):
    from contextlib import closing
    from utils import voice_stats_store as store
    from pathlib import Path
    if not Path(store.DB_PATH).is_file():
        return set()
    start=now-30*store.DAY
    with closing(store.connect()) as db:
        return {str(row[0]) for row in db.execute(
            """SELECT user_id FROM voice_stats_sessions
               WHERE guild_id=? AND end_ms>? AND start_ms<?
               GROUP BY user_id HAVING SUM(MIN(end_ms,?)-MAX(start_ms,?))>=?""",
            (gid,start,now,now,start,minutes*60000))}


async def eligible(guild, ids, rule):
    import asyncio, time
    if rule.get("messages"):
        from api.routes import leveling
        db=await leveling._db()
        async with db.execute("SELECT user_id FROM levels WHERE guild_id=? AND messages>=?",
                              (guild.id,rule["messages"])) as cursor:
            qualified={str(row[0]) for row in await cursor.fetchall()}
        ids=[i for i in ids if i in qualified]
    if rule.get("voice_minutes"):
        qualified=await asyncio.to_thread(voice_matches,guild.id,rule["voice_minutes"],int(time.time()*1000))
        ids=[i for i in ids if i in qualified]
    return ids


async def apply_rules(guild):
    from utils.ai_dashboard import workspace
    owner=("0",guild.id)
    if not guild.chunked or not guild.me or not guild.me.guild_permissions.manage_roles:
        return
    await apply_schedules(guild)
    for rid, rule in workspace(owner,"rules").items():
        role=guild.get_role(int(rid))
        actor=guild.get_member(int(rule["actor"]))
        if not role or not actor or role.managed or role.is_default():
            continue
        def valid():
            return (guild.get_member(actor.id) is actor and guild.get_role(role.id) is role and actor.guild_permissions.manage_roles and actor.guild_permissions.manage_guild
                    and role<guild.me.top_role and (guild.owner_id==actor.id or role<actor.top_role)
                    and str(role.permissions.value)==rule["permissions"] and safe_auto(role))
        if not valid():
            continue
        ids=candidates(guild,actor,role,None,[],rule["days"],discord.utils.utcnow())
        for mid in (await eligible(guild,ids,rule))[:25]:
            if workspace(owner,"rules").get(rid)!=rule or not valid():
                break
            target=guild.get_member(int(mid))
            if target and not target.bot and role not in target.roles and target.joined_at and (discord.utils.utcnow()-target.joined_at).days>=rule["days"] and target.top_role<guild.me.top_role and (actor.id==guild.owner_id or target.top_role<actor.top_role):
                await target.add_roles(role,reason="CloudTIX membership duration rule")
                await feature_audit.log_action("ai_role_rule",actor=str(actor.id),guild_id=guild.id,detail=f"{rid} {mid}")


async def copy_access(guild, actor, role, args, approved, resolve, device):
    """Copy one explicit overwrite. Never change hidden channels or synced children."""
    import time
    check(not args.keys()-{"action","operation","role","source","channel"},"Unexpected access fields")
    src=guild.get_role(resolve(guild.roles,args.get("source")))
    check(src and src!=role and not src.managed and not src.is_default() and
          src<guild.me.top_role and (actor.id==guild.owner_id or src<actor.top_role),"Protected source",403)
    channels=visible(guild,actor)
    cid=resolve(channels,args.get("channel"))
    c=next((x for x in channels if x.id==cid),None)
    check(c is not None and not isinstance(c,discord.CategoryChannel) and not c.permissions_synced,
          "Select a visible unsynced channel",403)
    check(src in c.overwrites and role not in c.overwrites,"Source missing or destination already configured",409)
    overwrite=c.overwrites_for(src)
    flags={k:v for k,v in overwrite if v is not None}
    for principal in (actor,guild.me):
        perms=c.permissions_for(principal)
        check(perms.manage_roles and all(getattr(perms,k) for k in flags),"Missing channel permissions",403)
    step=dict(type="dashboard",module="roles",action="role_copy_access",role_id=str(role.id),
              role_name=role.name,channel_id=str(cid),request=args,
              changes=dict(source=str(src.id),channel=c.name,**flags))
    if approved is None:
        return step
    check(all(approved[k]==v for k,v in step.items()),"Channel or role changed",409)
    check(device.expires>time.monotonic(),"Session expired",403)
    await c.set_permissions(role,overwrite=overwrite,reason=f"CloudTIX AI · {actor.id}")
    await feature_audit.log_action("ai_role",actor=str(actor.id),guild_id=guild.id,detail=f"copy_access {role.id} {cid}")
    fresh=await guild.fetch_channel(cid)
    approved["verified"]=fresh.overwrites_for(role)==overwrite
    approved["after_role"]=flags
    return {"verified":approved["verified"],"channel":str(cid),"role":str(role.id)}


async def schedule(guild, actor, role, args, approved, resolve, device):
    import time
    from datetime import datetime
    from utils.ai_dashboard import workspace
    owner=("0",guild.id)
    schedules=workspace(owner,"schedules")
    op=args["operation"]
    check(guild.chunked and safe_auto(role),"Requires a basic role and complete member list",409)
    fields={"action","operation","role","member"}
    if op=="birthday":
        fields.add("month_day")
    if op=="temporary":
        fields.add("minutes")
    check(not args.keys()-fields,"Unexpected schedule fields")
    target=guild.get_member(resolve(guild.members,args.get("member")))
    check(target and not target.bot and target.id not in (actor.id,guild.owner_id)
          and target.top_role<guild.me.top_role and (actor.id==guild.owner_id or target.top_role<actor.top_role),
          "Protected member",403)
    key=f"{role.id}-{target.id}"
    data=dict(actor=str(actor.id),permissions=str(role.permissions.value))
    if op=="birthday":
        day=args.get("month_day")
        try:
            check(isinstance(day,str) and len(day)==5,"Use MM-DD")
            datetime.strptime("2000-"+day,"%Y-%m-%d")
        except ValueError:
            check(False,"Invalid birthday")
        data["month_day"]=day
    elif op=="temporary":
        duration=args.get("minutes")
        check(type(duration) is int and 15<=duration<=525600,"Invalid duration")
        data["minutes"]=duration
    else:
        check(key in schedules,"No schedule",404)
        data["previous"]=schedules[key]
    if op!="cancel_schedule":
        check(key not in schedules and role not in target.roles,"Schedule or membership exists",409)
        check(str(role.id) not in workspace(owner,"rules"),"Role used by activity rule",409)
    step=dict(type="dashboard",module="roles",action="role_"+op,role_id=str(role.id),role_name=role.name,
              member_id=str(target.id),request=args,changes=dict(data,member=str(target)))
    if approved is None:
        return step
    check(all(approved[k]==v for k,v in step.items()),"Schedule changed",409)
    check(device.expires>time.monotonic(),"Session expired",403)
    if op=="cancel_schedule":
        del schedules[key]
    else:
        schedules[key]=data
        if op=="temporary":
            data["until"]=int(time.time())+60*duration
    workspace(owner,"schedules",schedules)
    approved["verified"]=workspace(owner,"schedules")==schedules
    await feature_audit.log_action("ai_schedule",actor=str(actor.id),guild_id=guild.id,detail=f"{op} {key}")
    if op=="temporary":
        await apply_schedules(guild,only=key)
    return {"schedule":schedules.get(key),"saved":approved["verified"]}


async def apply_schedules(guild,only=None):
    from utils.ai_dashboard import workspace
    owner=("0",guild.id)
    now=discord.utils.utcnow()
    for key,data in workspace(owner,"schedules").items():
        if only and key!=only:
            continue
        rid,mid=map(int,key.split("-"))
        role=guild.get_role(rid)
        target=guild.get_member(mid)
        actor=guild.get_member(int(data["actor"]))
        if not (actor and role and target and guild.me and guild.me.guild_permissions.manage_roles
                and actor.guild_permissions.manage_roles and actor.guild_permissions.manage_guild
                and not role.managed and not role.is_default() and safe_auto(role)
                and str(role.permissions.value)==data["permissions"]
                and not target.bot and target.id not in (actor.id,guild.owner_id)
                and role<guild.me.top_role and target.top_role<guild.me.top_role
                and (actor.id==guild.owner_id or role<actor.top_role and target.top_role<actor.top_role)):
            continue
        active=(now.timestamp()<data["until"] if "until" in data else now.strftime("%m-%d")==data["month_day"])
        if workspace(owner,"schedules").get(key)!=data:
            continue
        changed=False
        if active and role not in target.roles:
            await target.add_roles(role,reason="CloudTIX scheduled grant")
            changed=True
        elif not active and data.get("granted") and role in target.roles:
            await target.remove_roles(role,reason="CloudTIX scheduled expiry")
            changed=True
        if changed:
            current=await guild.fetch_member(target.id)
            if (role in current.roles)!=active:
                continue
        schedules=workspace(owner,"schedules")
        if schedules.get(key)==data:
            if not active and "until" in data:
                del schedules[key]
            elif changed or not active and data.get("granted"):
                schedules[key]["granted"]=active
            else:
                continue
            workspace(owner,"schedules",schedules)
        if changed:
            await feature_audit.log_action("ai_scheduled_role",actor=str(actor.id),guild_id=guild.id,detail=f"{key} active={active}")
