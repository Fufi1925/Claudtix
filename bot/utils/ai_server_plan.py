"""Named, reviewable server tasks. No arbitrary routes or commands."""
import asyncio
import time
from fastapi import HTTPException
from utils import ai_dashboard as ai, feature_audit, guild_modules
from utils.ai_dashboard import check


def validate_step(step):
    check(isinstance(step,dict),"Invalid server step")
    kind=step.get("kind")
    if kind in ("category","text","voice","role"):
        check(not step.keys()-{"kind","name","category","template"},"Unexpected resource field")
        for field in ("name",*(["category"] if "category" in step else [])):
            value=step.get(field)
            check(isinstance(value,str) and 0<len(value.strip())<=90 and not any(c in value for c in "/@\n\x00"),"Invalid resource name")
        check("category" not in step or kind in ("text","voice"),"Unexpected category")
        check("template" not in step or kind=="role" and step["template"] in ("support","moderator","senior","lead"),"Invalid role template")
    elif kind=="settings" and step.get("module")=="giveaways":
        check(set(step)=={"kind","module","changes","id"}, "Choose a giveaway ID and changes")
        ai.validate("giveaways",step["changes"])
    elif kind=="settings":
        module=step.get("module")
        check(isinstance(module,str) and module in ai.FIELDS and not step.keys()-{"kind","module","changes","panel"},"Unknown module")
        ai.validate(module,step.get("changes"))
        check(module!="tickets" or step.get("panel"),"Select ticket panel")
        check(module!="sticky" or step["changes"].get("channel"),"Select sticky channel")
    elif kind=="switch":
        from api.routes.dashboard_ai import CONNECT_MODULES
        check(set(step)=={"kind","module","enabled"} and isinstance(step["module"],str) and
              step["module"] in CONNECT_MODULES and type(step["enabled"]) is bool,"Invalid module switch")
    elif kind=="publish" and step.get("module")=="giveaways":
        check(not step.keys()-{"kind","module","changes","channel","request_id"}, "Invalid giveaway publisher")
        fields=step.get("changes")
        check(isinstance(fields,dict) and "prize" in fields and ("channel" in fields) != ("channel" in step),
              "Choose prize and one channel")
        ai.validate("giveaways",fields)
        check(len(fields.get("image_url",""))<=400,"Invalid image_url")
        if "request_id" in step:
            key=step["request_id"]
            check(isinstance(key,str) and 1<=len(key.strip())<=100,"Invalid request ID")
    elif kind=="publish":
        check(step.get("module") in ("tickets","verification","counting") and not step.keys()-{"kind","module","channel","panel"},"Invalid publisher")
    elif kind in ("setup_support","repair_tickets"):
        check(not step.keys()-{"kind","role","name","channel","panel","description","category","separate","types"} and
              all(isinstance(v,str) and 0<len(v.strip())<=500 for k,v in step.items() if k!="types"),"Invalid support settings")
        types=step.get("types",["Support"])
        check(kind=="setup_support" or "types" not in step,"Unexpected types")
        check(isinstance(types,list) and 1<=len(types)<=25 and all(isinstance(n,str) and 0<len(n.strip())<=80 for n in types),"Invalid ticket types")
        check({"name","channel","role"}<=step.keys() if kind=="setup_support" else "panel" in step,"Missing ticket fields")
    else:
        check(False,"Unsupported server step")


async def principal(bot,d):
    guild=bot.get_guild(d.owner[1])
    check(guild and guild.me,"Server unavailable",404)
    member=await guild.fetch_member(int(d.owner[0]))
    check(d.expires>time.monotonic() and member.guild_permissions.manage_guild,"Session or permission expired",403)
    return guild,member


def find(items,name):
    from api.routes.dashboard_ai import _normal
    check(_normal(name),"Invalid name")
    hits=[obj for obj in items if _normal(obj.name)==_normal(name)]
    check(len(hits)<=1,"Ambiguous resource name",422)
    return hits[0] if hits else None


async def prepare(bot,d,args):
    guild,actor=await principal(bot,d)
    steps=args.get("steps")
    check(isinstance(steps,list) and 1<=len(steps)<=24,"Choose one to twenty four steps")
    from api.routes.dashboard_ai import _normal, _unique
    planned = set()

    def reference(kind, name):
        check(isinstance(name,str) and bool(_normal(name)), "Invalid resource reference")
        if (kind,_normal(name)) in planned and not name.isdecimal():
            return
        if kind=="role":
            options=guild.roles
        else:
            channels={"voice":"voice_channels","category":"categories","text":"text_channels"}
            options=[c for c in getattr(guild,channels[kind],[])
                     if all(c.permissions_for(m).view_channel for m in (actor,guild.me))]
        if name.isdecimal() and len(name)>=17:
            check(any(str(obj.id)==name for obj in options),"Missing resource",422)
        else:
            _unique(options,name)

    support=[s for s in steps if isinstance(s,dict) and s.get("kind")=="setup_support"]
    check(len(support)<=1 or all(s.get("separate")=="yes" for s in support),"Use one support setup with types for several topics")
    for step in steps:
        validate_step(step)
        kind=step["kind"]
        for field,target in (("role","role"),("channel","text"),("category","category")):
            if field in step:
                if kind=="setup_support" and field in ("channel","category"):
                    planned.add((target,_normal(step[field])))
                else:
                    reference(target,step[field])
        module=step.get("module")
        if kind=="settings" and module=="giveaways":
            await ai.prepare(bot,d,dict(action="update",module=module,id=step["id"],changes=step["changes"]))
        for field,value in step.get("changes",{}).items():
            spec=ai.FIELDS[module][field]
            if spec=="channel":
                reference("voice" if module=="music" else "text",value)
            elif spec=="discord_category":
                if value is not None:
                    reference("category",value)
            elif spec=="statistics":
                for patch in value:
                    for name in [*([patch["role"]] if "role" in patch else []),*patch.get("roles",[]),*patch.get("exclude_roles",[])]:
                        reference("role",name)
                    if patch.get("channel"):
                        reference("voice",patch["channel"])
            elif spec in ("roles","channels","roles_or_none","channels_or_none","auto_roles"):
                for name in value:
                    reference("text" if spec.startswith("channels") else "role",name)
            elif spec=="auto_channel":
                if value is not None:
                    reference("text",value)
            elif spec=="role_panels":
                for patch in value:
                    for name in [item["role"] for item in patch.get("roles",[])]+patch.get("required_roles",[])+patch.get("blocked_roles",[]):
                        reference("role",name)
                    if "channel" in patch:
                        reference("text",patch["channel"])
            elif spec=="ticket_categories":
                for patch in value:
                    roles=patch.get("staff_roles",[])
                    check(isinstance(roles,list),"Invalid staff_roles")
                    for name in roles:
                        reference("role",name)
                    if "discord_category" in patch:
                        reference("category",patch["discord_category"])
        if kind in ("category","text","voice","role"):
            planned.add((kind,_normal(step["name"])))
    # Bind approval to the existing inventory, including changes to role permissions.
    import hashlib
    state=sorted((r.id,r.name,r.permissions.value,r.position) for r in guild.roles)
    channels=sorted((c.id,c.name,c.category_id,str(c.type)) for c in guild.channels)
    stamp=hashlib.sha256(repr((state,channels)).encode()).hexdigest()
    return dict(type="dashboard",module="server_plan",action="run_plan",changes={
        str(i+1):step for i,step in enumerate(steps)},stamp=stamp,steps=steps)


async def resource(bot,d,step,guild,actor):
    kind=step["kind"]
    name=step["name"].strip()
    if kind=="role":
        role=find(guild.roles,name)
        if role:
            check(not role.managed and not role.is_default(),"Protected existing role",403)
            return "existing",role.id
        args=dict(operation="create",name=name)
        if "template" in step:
            args["template"]=step["template"]
        op=await ai.manage_role(bot,d,args)
        result=await ai.manage_role(bot,d,args,op)
        check(result["verified"],"Role not verified",409)
        rid=int(result["role"]["role_id"])
        for _ in range(25):
            if guild.get_role(rid):return "created",rid
            await asyncio.sleep(.1)
        check(False,"Role created but cache pending",409)
    check(all(m.guild_permissions.manage_channels for m in (actor,guild.me)),"Manage channels required",403)
    parent=None
    if "category" in step:
        parent=find(guild.categories,step["category"])
        check(parent and all(parent.permissions_for(m).view_channel and parent.permissions_for(m).manage_channels
                             for m in (actor,guild.me)),"Category unavailable",403)
    existing=find(guild.channels,name)
    if existing:
        check(str(existing.type)==kind and existing.category==parent and
              all(existing.permissions_for(m).view_channel for m in (actor,guild.me)),"Channel conflict",409)
        return "existing",existing.id
    kwargs={"reason":f"CloudTIX MCP · {actor.id}"}
    if parent:kwargs["category"]=parent
    create={"text":guild.create_text_channel,"voice":guild.create_voice_channel,"category":guild.create_category}[kind]
    channel=await create(name,**kwargs)
    fresh=await guild.fetch_channel(channel.id)
    check(fresh.category_id==getattr(parent,"id",None) and str(fresh.type)==kind,"Channel not verified",409)
    return "created",fresh.id


async def execute(bot,d,op):
    steps=op["steps"]
    fresh=await prepare(bot,d,{"steps":steps})
    check(fresh["stamp"]==op["stamp"] and fresh["changes"]==op["changes"],"Server changed since review",409)
    reports=[]
    d.output={"steps":reports}
    for i,step in enumerate(steps):
        kind=step["kind"]
        report={"step":i+1,"kind":kind,"status":"failed"}
        reports.append(report)
        guild,actor=await principal(bot,d)
        if kind in ("role","text","voice","category"):
            status,rid=await resource(bot,d,step,guild,actor)
            report.update(id=str(rid),status=status)
        elif kind=="switch":
            module=step["module"]
            from api.routes.dashboard_ai import _execute
            await _execute(*d.owner,bot,[dict(type="set_module",module=module,enabled=step["enabled"])])
            check(await guild_modules.get_enabled(guild.id,module)==step["enabled"],"Switch not verified",409)
        elif kind in ("setup_support","repair_tickets"):
            args=dict(step)
            args["action"]=args.pop("kind")
            await ai.workflow(bot,d,args)
            await ai.workflow(bot,d,args,True)
        else:
            args={k:v for k,v in step.items() if k!="kind"}
            args["action"]="update" if kind=="settings" else ("send_rules" if args["module"]=="counting" else "send_panel")
            if kind=="publish" and args["module"]=="giveaways":
                args["action"]="create"
            item=await ai.prepare(bot,d,args)
            missing=False
            try:
                if kind=="settings" and item["module"]!="giveaways" and "channel_id" in item:
                    await ai.snapshot(item["module"],guild,actor,bot)
            except HTTPException as error:
                if not (error.status_code==404 and error.detail=="Dashboard: Channel unavailable"
                        and kind=="settings" and "channel_id" in item and item["module"] not in ("tickets","sticky")):
                    raise
                missing=True
            if missing:
                # A deleted previous channel cannot be snapshotted for undo.
                result=await ai.apply(bot,d,item)
                expected=dict(item["changes"],channel=item["channel_id"])
                check(ai.selected(item,result["saved"])==expected,"Repair not verified",409)
                item["verified"]=True
            else:
                result=await ai.checked_apply(bot,d,item)
            if item["module"]=="giveaways":
                report.update(id=result["id"], ends_at=result["ends_at"])
            if result.get("url"):report["url"]=result["url"]
            from api.routes.dashboard_ai import _record
            _record(d,[item],"applied")
        # Replaying a giveaway edit can reopen an ended draw or reset its clock.
        if kind in ("switch","category","role","text","voice") or (kind=="settings" and step["module"]!="giveaways"):
            saved=ai.workspace(d.owner,"blueprint")
            key="|".join(str(step.get(k,"")) for k in ("kind","name","module","panel"))
            if kind=="settings":
                step={**step,"changes":{**saved.get(key,{}).get("changes",{}),**step["changes"]}}
            if step.get("module")=="counting" and kind=="settings":
                step["changes"].pop("current",None)
                if not step["changes"]:
                    continue
            if step.get("module")=="server-stats" and kind=="settings" and {"statistics","role_counters"}&step["changes"].keys():
                # A removal is done once and must not be replayed by a later repair.
                for field in {"statistics","role_counters"}&step["changes"].keys():
                    kept=[p for p in step["changes"].pop(field) if "remove" not in p]
                    if kept:
                        step["changes"][field]=kept
                if not step["changes"]:
                    continue
            saved[key]=step
            ai.workspace(d.owner,"blueprint",saved)
        if report["status"]=="failed":report["status"]="applied"
        await feature_audit.log_action("ai_plan",actor=d.owner[0],guild_id=guild.id,detail=f"{i+1} {kind} {report['status']}")
    return {"steps":reports,"completed":len(reports)}


async def repair(bot,d):
    guild,actor=await principal(bot,d)
    saved=ai.workspace(d.owner,"blueprint")
    check(saved,"No saved plan for this server",409)
    resources=[]
    changes=[]
    for step in saved.values():
        validate_step(step)
        kind=step["kind"]
        module=step.get("module")
        if kind in ("role","category","text","voice"):
            if not find(guild.roles if kind=="role" else guild.channels,step["name"]):
                resources.append(step)
        elif kind=="switch":
            if await guild_modules.get_enabled(guild.id,module)!=step["enabled"]:
                changes.append(step)
        elif kind=="settings":
            try:
                item=await ai.prepare(bot,d,dict(action="update",**{k:v for k,v in step.items() if k!="kind"}))
                state=await ai.snapshot(module,guild,actor,bot)
            except HTTPException as error:
                if error.status_code==404 and error.detail=="Dashboard: Channel unavailable" or (resources and error.status_code==422):
                    changes.append(step)
                    continue
                raise
            expected=dict(item["changes"])
            if "channel" in expected:expected["channel"]=item["channel_id"]
            if module=="sticky":
                state=next((x for x in state["entries"] if str(x["channel_id"])==item["channel_id"]),{})
            if ai.selected(item,state)!=expected:
                changes.append(step)
    resources.sort(key=lambda x:x["kind"]!="category")
    check(len(resources+changes)<=24,"Too many repairs. Use smaller explicit plans",409)
    return {"steps":resources+changes}


async def test_guild_readiness(bot):
    """Check Discord connectivity on the project's test guild. Store no member data."""
    import logging
    from utils.system_self_test import TEST_SERVER_ID
    from utils.ai_role_tools import report
    guild=bot.get_guild(TEST_SERVER_ID)
    if guild is None or not guild.me:
        return
    try:
        roles,channels=await asyncio.wait_for(asyncio.gather(guild.fetch_roles(),guild.fetch_channels()),20)
        audit=report(guild,guild.me)
        ai.workspace(("0",TEST_SERVER_ID),"readiness",dict(at=int(time.time()),roles=len(roles),
                     channels=len(channels),issues=len(audit["channels"]),verified=any(r.id==guild.id for r in roles)))
    except Exception:
        logging.getLogger(__name__).exception("CloudTIX test guild readiness check failed")
