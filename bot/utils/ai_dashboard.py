"""Guild-scoped MCP settings. Only named handlers can run, never an arbitrary URL."""
import time
from fastapi import HTTPException
from utils import guild_modules, guild_settings, feature_audit, ticket_settings


def booleans(keys):
    return dict.fromkeys(keys.split(), "bool")


MODE = ["reset", "continue"]
FIELDS = {
    "giveaways": {"prize":200,"channel":"channel","winners":[1,20],"duration":[1,86400],
                  "heading":200,"description":2000,"button_text":80,"button_emoji":32,
                  "image_url":"url","color":[0,0xffffff]},
    "counting": {
        **booleans("enabled require_alternate delete_wrong allow_chat react_success save_record"),
        "channel": "channel", "current": [0, 2147483647], "mode": MODE,
        "wrong_number_mode": MODE + [None], "double_post_mode": MODE + [None],
        "milestone_every": [0, 10000], "success_emoji": 64,
    },
    "welcome": {"channel": "channel", "message": 2000, "title": 256, "footer_text": 2048,
                "author_name": 256, "welcome_type": ["simple", "embed"], "auto_delete_duration": [0, 86400]},
    "tickets": {"channel": "channel", "name": 100, "panel_type": ["button", "dropdown"],
                "embed_title": 256, "embed_description": 4000, "select_placeholder": 150,
                "ticket_welcome_title": 256, "ticket_welcome_message": 1900, "ticket_created_message": 1900,
                "embed_image_url": "url", "embed_thumbnail_url": "url",
                "settings": "ticket_settings", "categories": "ticket_categories"},
    "leveling": {"channel": "channel", "min_xp": [1, 1000], "max_xp": [1, 1000],
                 "cooldown_seconds": [1, 86400], "announce_mode": ["channel", "dm", "off"],
                 "level_message": 1000, "delete_after": [0, 86400], "command_delete_after": [0, 86400],
                 "embed_color": [0, 0xffffff], "card_style": ["image", "text"],
                 **booleans("thumbnail_enabled delete_command_message stack_roles")},
    "music": {"channel": "channel", "volume": [1, 100], "idle_seconds": [30, 3600],
              "autostart_playlist": [1, 2147483647], **booleans("progress ai_music stay_forever autostart")},
    "tracking":{"channel":"channel"},
    "sticky":{"channel":"channel","message":1900, "delay_seconds":[1,300],"trigger_count":[1,100],
              "auto_delete_after":[0,86400],**booleans("enabled ignore_bots ignore_commands")},
    "discord-control":{"enabled":"bool","channel":"channel","team_role_ids":"roles","sticky_title":80,
                       "sticky_text":500,"review_title":80,"review_text":500},
    "verification":{"channel":"channel","verified_role_ids":"roles","panel_title":256,"panel_text":1900,"panel_footer":500,
                    "button_label":80,"success_text":1000,"dm_success_text":1000,"blacklist_title":256,
                    "blacklist_text":1900,"min_account_age_days":[0,3650],"verify_timeout_minutes":[0,1440],
                    "captcha_choices":[2,10],**booleans("enabled dm_on_success dm_on_delete delete_messages "
                    "security_math security_browser security_captcha security_anti_vpn blacklist_custom_message")},
    "joindm":{"enabled":"bool","title":256,"message":1900,"colour":[0,0xffffff],"footer":1000,
              "delay_seconds":[0,3600],"min_account_days":[0,3650]},
    "leave":{"enabled":"bool","channel":"channel","message":2000,"leave_type":["simple","embed"],
             "leave_auto_delete_duration":[0,86400],"leave_image_enabled":"bool"},
    "nightmode":{"enabled":"bool","start_hour":[0,23],"end_hour":[0,23],"channels":"channels"},
    "autorole":{"bots":"roles","humans":"roles"},
    "behaviour": {s.key: {"bool":"bool", "choice":list(s.choices), "number":[s.minimum, s.maximum or 2147483647],
                          "text":1000}[s.kind] for s in guild_settings.SETTINGS if s.key not in ("dj_role","mod_log_channel")},
}
ACTIONS = {"send_panel": "tickets", "create_panel": "tickets", "send_rules": "counting"}


TICKET_CATEGORY_FIELDS = {"category": "current name", "name": 80, "emoji": 128, "button_style": [1, 4],
    "staff_roles": "roles", "ticket_welcome_title": 256, "ticket_welcome_message": 1900,
    "settings": "ticket_settings", "remove": "true deletes a category without open tickets"}


def catalog():
    """Only field metadata, never a server's settings."""
    from api.routes.dashboard_ai import CONNECT_MODULES
    return {"fields":FIELDS, "giveaways":{"actions":GIVEAWAY_ACTIONS,"duration":"minutes","id":"message ID string","request_id":"stable create key"}, "extra_actions":{**ACTIONS,"send_panel":["tickets","verification"]},"ticket_settings":ticket_settings.DEFAULTS,"ticket_categories":{"item":TICKET_CATEGORY_FIELDS,
            "note":"Send categories alone as a list of patches. null in settings restores the default or inherits"},"publish_to":"Optional channel name or ID for send_panel or send_rules", "switches":sorted(CONNECT_MODULES)}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Dashboard: "+message)


def validate(module, changes):
    check(isinstance(changes, dict) and changes and not changes.keys()-FIELDS[module].keys(), "Check fields against catalog")
    for key, v in changes.items():
        spec = FIELDS[module][key]
        if spec == "bool":
            valid = type(v) is bool
        elif spec in ("channels","roles"):
            valid = isinstance(v,list) and 1<=len(v)<=25 and all(isinstance(n,str) and 0<len(n.strip())<=100 for n in v)
        elif spec == "url":
            valid = isinstance(v,str) and len(v)<=500 and (not v or v.startswith("https://"))
        elif spec == "ticket_settings":
            valid = isinstance(v,dict) and bool(v) and "@" not in str(v)
        elif spec == "ticket_categories":
            valid = isinstance(v,list) and 1<=len(v)<=25 and all(isinstance(x,dict) for x in v)
        elif spec == "channel":
            valid = isinstance(v,str) and 0 < len(v.strip()) <= 100
        elif isinstance(spec, int):
            valid = isinstance(v,str) and len(v)<=spec and (bool(v.strip()) or key=="success_emoji")
            if valid and key!="success_emoji":
                valid = "@" not in v and "\x00" not in v
        elif spec and type(spec[0]) is int:
            valid = type(v) is int and spec[0] <= v <= spec[1]
        else:
            valid = v in spec
        check(valid, "Invalid "+key)


def channel_for(guild, member, identifier, voice=False, send=False):
    channels = guild.voice_channels if voice else guild.text_channels
    target = next((c for c in channels if str(c.id)==str(identifier)), None)
    check(target is not None, "Channel unavailable", 404)
    for who in (member,guild.me):
        perms = target.permissions_for(who)
        check(perms.view_channel and (not send or perms.send_messages), "Channel permission denied",403)
    return target


def panel_for(panels, selector):
    from api.routes.dashboard_ai import _normal
    if selector.startswith("#"):
        hits = [p for p in panels if p.get("channel_name") and _normal(p["channel_name"])==_normal(selector)]
        check(len(hits)==1,"Choose a channel with exactly one ticket panel",422)
        return hits[0]
    hits = [p for p in panels if not selector or str(p["panel_id"])==selector or
            _normal(p["name"])==_normal(selector)]
    check(len(hits)==1, "Select a unique ticket panel by name",422)
    return hits[0]


def merge_ticket_settings(current, patch, category=False):
    """Patch only the sent keys. None drops the key: default or inherited."""
    try:
        return ticket_settings.validate({k:v for k,v in {**(current or {}),**patch}.items() if v is not None}, category=category)
    except (ValueError, TypeError, AttributeError):
        check(False,"Invalid ticket settings")


def ticket_category_ops(guild, panel, patches):
    """Resolve category names to IDs and complete rows before anything is written."""
    from api.routes.dashboard_ai import _normal, _unique
    result = []
    for patch in patches:
        check(not patch.keys()-TICKET_CATEGORY_FIELDS.keys(),"Check category fields against catalog")
        selector = patch.get("category")
        check(isinstance(selector,str) and bool(selector.strip()),"Provide the current category name")
        hits = [c for c in panel["categories"] if c["name"]==selector] or \
               [c for c in panel["categories"] if _normal(c["name"])==_normal(selector)]
        check(len(hits)==1,"Select a unique ticket category by name",422)
        current = hits[0]
        check(all(o["category_id"]!=current["category_id"] for o in result),"Use one patch per category")
        op = {"category_id":current["category_id"],"before":current["name"]}
        if "remove" in patch:
            check(patch["remove"] is True and patch.keys()=={"category","remove"},"Send remove alone")
            check(not current.get("open_tickets"),"Category still has open tickets",409)
            result.append(dict(op,remove=True))
            continue
        check(len(patch)>1,"No category changes")
        data = {k:v for k,v in current.items() if k!="open_tickets"}
        for key, value in patch.items():
            if key=="category":
                continue
            if key=="button_style":
                check(type(value) is int and 1<=value<=4,"Invalid button_style")
            elif key=="staff_roles":
                check(isinstance(value,list) and 1<=len(value)<=25 and all(isinstance(n,str) and n.strip() for n in value),"Invalid staff_roles")
                value = [n if n.isdecimal() and len(n)>=17 else _unique(guild.roles,n) for n in value]
                for rid in value:
                    role = guild.get_role(int(rid))
                    check(role and not role.is_default(),"Unknown team role",422)
            elif key=="settings":
                check(isinstance(value,dict) and value and "@" not in str(value),"Invalid ticket settings")
                value = merge_ticket_settings(current.get("settings"),value,True)
            else:
                check(isinstance(value,str) and len(value)<=TICKET_CATEGORY_FIELDS[key] and "@" not in value
                      and "\x00" not in value and (key!="name" or bool(value.strip())),"Invalid "+key)
                value = value.strip()
            data[key] = value
        result.append(dict(op,data=data))
    removed = sum(bool(o.get("remove")) for o in result)
    check(removed<len(panel["categories"]),"Keep at least one category")
    return result


async def ticket_panel(guild, member, panel_id):
    from api.routes import tickets
    data = await tickets.get_panels(guild.id,str(member.id))
    panel = next((p for p in data["panels"] if str(p["panel_id"])==str(panel_id)),None)
    check(panel is not None,"Panel changed. Refresh first",409)
    return panel, data


async def apply_ticket_categories(guild, member, op):
    from api.routes import tickets
    gid, pid = guild.id, int(op["panel_id"])
    panel,_ = await ticket_panel(guild,member,pid)
    # Resolve again: names, rows and open tickets may have changed since approval.
    steps = ticket_category_ops(guild,panel,op["changes"]["categories"])
    check(steps==op["category_ops"],"Categories changed. Refresh first",409)
    for step in steps:
        if step.get("remove"):
            await tickets.delete_category(gid,step["category_id"])
        else:
            await tickets.upsert_category(gid,pid,dict(step["data"],actor=str(member.id)))
    panel,_ = await ticket_panel(guild,member,pid)
    saved = {c["category_id"]:c for c in panel["categories"]}
    for step in steps:
        row = saved.get(step["category_id"])
        done = row is None if step.get("remove") else bool(row) and all(row.get(k)==v for k,v in step["data"].items())
        check(done,"Category save not verified. Check Premium",409)
    op["verified"] = True
    return {"categories":[c["name"] for c in panel["categories"]],"verified":True}


def channel_key(module):
    return "channel" if module=="counting" else "channel_id"


async def snapshot(module, guild, member, bot):
    from api.routes import extras, guilds, leveling, music, tickets
    gid = guild.id
    if module=="behaviour":
        values = await guild_settings.load(gid,force=True)
        return {k:values.get(k) for k in FIELDS[module]}
    if module=="tickets":
        data = await tickets.get_panels(gid,str(member.id))
        panels = []
        for p in data["panels"]:
            if p.get("channel_id"):
                channel = guild.get_channel(int(p["channel_id"]))
                if not channel or not channel.permissions_for(member).view_channel:
                    continue
            panels.append({**{k:p.get(k) for k in ("staff_roles","ticket_questions","settings","posted","embed_color","embed_image_url","embed_thumbnail_url")},
                           "category_settings":[{k:v for k,v in c.items() if k not in ("category_id","open_tickets")} for c in p["categories"]],
                           **{k:p.get(k) for k in FIELDS[module] if k!="channel"},
                           "channel_name":getattr(channel,"name",None) if p.get("channel_id") else None,
                           "panel_id":str(p["panel_id"]), "channel_id":str(p["channel_id"]) if p.get("channel_id") else None,
                           "categories":[c["name"] for c in p["categories"]]})
        return {"open_tickets":data["open_tickets"], "panels":panels}
    if module=="sticky":
        rows = (await extras.get_sticky(gid,bot))["entries"]
        return {"entries":[{k:v for k,v in row.items() if k in FIELDS[module] or k in ("channel_id","channel_name")}
                for row in rows if (ch:=guild.get_channel(int(row["channel_id"]))) and ch.permissions_for(member).view_channel]}
    if module=="verification":
        from api.routes import verify
        db = await verify.db_manager.get_connection(verify.store.DB_PATH)
        info = await verify.store.get_settings(db,gid)
        info["channel_id"] = info.get("verification_channel_id")
    elif module=="discord-control":
        from api.routes import discord_control
        info = (await discord_control.perform(bot,gid,str(member.id)))["settings"]
    elif module=="joindm":
        from api.routes import memberperks
        info = await memberperks.get_joindm(gid,bot)
    elif module=="autorole":
        cfg = await guilds.get_guild_autorole(gid)
        info = {"bots":cfg.bots,"humans":cfg.humans}
    elif module=="tracking":
        info = {"channel_id":(await guilds.get_guild_tracking(gid)).channel_id}
    elif module=="nightmode":
        info = await extras.get_nightmode(gid,bot)
        info["channels"] = [str(c.id) for c in guild.text_channels if str(c.id) in info["channels"]
                            and c.permissions_for(member).view_channel]
    elif module=="leave":
        from utils import greet_extras
        info = await greet_extras.get(gid)
        info.update(channel_id=info["leave_channel_id"],enabled=info["leave_enabled"],message=info["leave_message"])
    elif module=="welcome":
        cfg = await guilds.get_guild_welcome(gid)
        card = cfg.embed_data
        info = {"welcome_type":cfg.welcome_type, "message":cfg.welcome_message, "channel_id":cfg.channel_id,
                "auto_delete_duration":cfg.auto_delete_duration}
        if cfg.welcome_type=="embed" and card:
            info.update(message=card.description or cfg.welcome_message, title=card.title,
                        footer_text=card.footer_text, author_name=card.author_name)
    elif module=="counting":
        data = await extras.get_counting(gid,bot)
        info = {k:data.get(k) for k in (*FIELDS[module],"next_number","high_score","last_user_name","warnings")}
    elif module=="music":
        info = await music.store.get_settings(await music._db(),gid)
    else:
        info = await leveling.store.get_settings(await leveling._db(),gid)
    key = channel_key(module)
    result = {k:v for k,v in info.items() if k in FIELDS[module] or k==key or module=="counting"}
    if module=="music" and not any(str(c.id)==str(info.get(key)) for c in guild.voice_channels):
        result.update(channel=None, channel_id=None, warnings=["Voice channel missing or unavailable"])
    elif info.get(key):
        target = channel_for(guild,member,info[key],module=="music")
        result[key] = str(target.id)
        result["channel_name"] = target.name
    result["module_enabled"] = await guild_modules.get_enabled(gid,module)
    return result


async def prepare(bot, device, args, *, execute_giveaway=False):
    from api.routes.dashboard_ai import _unique
    actor,gid = device.owner
    guild = bot.get_guild(gid)
    check(guild and guild.me,"Server unavailable",404)
    member = await guild.fetch_member(int(actor))
    check(member.guild_permissions.manage_guild and device.expires>time.monotonic(),"Manage Server required",403)
    action = args.get("action")
    module = args.get("module")
    if module=="giveaways":
        return await giveaway(bot,device,guild,member,args,execute_giveaway)
    if action=="copy_panel" and module=="tickets":
        check(set(args)=={"action","module","source","panel"} and all(isinstance(args[k],str) and args[k].strip() for k in ("source","panel")),"Choose source and target")
        panels = (await snapshot(module,guild,member,bot))["panels"]
        source,target = (panel_for(panels,args[k]) for k in ("source","panel"))
        check(source!=target,"Choose different panels")
        copied = {k:source[k] for k in FIELDS["tickets"]
                  if k not in ("name","channel","embed_image_url","embed_thumbnail_url","settings","categories")
                  and source.get(k) and target.get(k)!=source[k]}
        check(copied,"No populated settings differ")
        args = dict(module=module,action="update",panel=target["panel_id"],changes=copied)
        action = "update"
    publish = (action=="send_panel" and module in ("verification","tickets")) or (action=="send_rules" and module=="counting")
    if publish:
        args=args.copy()
        destination=args.pop("channel",None)
        if isinstance(args.get("changes"),dict) and set(args["changes"])=={"channel"}:
            check(destination is None,"Choose one destination")
            destination=args.pop("changes")["channel"]
        check(destination is None or isinstance(destination,str) and bool(destination.strip()),"Choose a destination")
    check(isinstance(action,str) and not args.keys()-{"module","action","changes","panel"},"Invalid action")
    check(isinstance(module,str) and module in FIELDS,"Unknown module")
    check(publish or action in ("read","update") or ACTIONS.get(action)==module,"Unsupported action")
    if action=="read":
        check(not args.get("changes"),"Use update for changes")
        return await snapshot(module,guild,member,bot)
    changes = args.get("changes",{})
    if action in ("update","create_panel"):
        validate(module, changes)
    else:
        check(changes=={},"Save changes separately before publishing")
    op = dict(type="dashboard",action=action,module=module,changes=changes.copy())
    check("panel" not in args or (module=="tickets" and action!="create_panel"), "Unexpected panel")
    if module=="tickets" and action!="create_panel":
        selector = args.get("panel","")
        check(isinstance(selector,str),"Invalid panel")
        panel = panel_for((await snapshot(module,guild,member,bot))["panels"],selector)
        op.update(panel=panel["name"], panel_id=panel["panel_id"], previous_channel=panel["channel_id"])
        if "settings" in changes:
            op["changes"]["settings"] = merge_ticket_settings(panel.get("settings"),changes["settings"])
        if "categories" in changes:
            check(set(changes)=={"categories"},"Send categories separately")
            row,_ = await ticket_panel(guild,member,panel["panel_id"])
            op["category_ops"] = ticket_category_ops(guild,row,changes["categories"])
    if module=="sticky":
        check("channel" in changes and "message" in changes,"Provide channel and sticky message")
    if action=="create_panel":
        check("name" in changes and not changes.keys()-{"channel","name"},"Create with name and optional channel")
    for key, names in changes.items():
        spec = FIELDS[module][key]
        if spec in ("channels","roles"):
            options = guild.roles if spec=="roles" else [c for c in guild.text_channels if c.permissions_for(member).view_channel]
            op["changes"][key] = [n if n.isdecimal() and len(n)>=17 else _unique(options,n) for n in names]
    if "channel" in changes:
        visible = guild.voice_channels if module=="music" else guild.text_channels
        visible = [c for c in visible if c.permissions_for(member).view_channel and c.permissions_for(guild.me).view_channel]
        name = changes["channel"]
        op["channel_id"] = name if name.isdecimal() and len(name)>=17 else _unique(visible,name)
        channel_for(guild,member,op["channel_id"],module=="music")
    elif publish:
        if destination:
            channels=[c for c in guild.text_channels if all(c.permissions_for(m).view_channel for m in (member,guild.me))]
            cid=destination if destination.isdecimal() else _unique(channels,destination)
            op["explicit"]=True
        elif module=="tickets":
            cid=op["previous_channel"]
        else:
            cid=(await snapshot(module,guild,member,bot)).get(channel_key(module))
        check(cid,"Choose a destination channel")
        target=channel_for(guild,member,cid,send=True)
        op.update(channel_id=str(target.id),name="#"+target.name)

    return op


async def apply(bot, device, op):
    from api.routes import extras, guilds, leveling, music, tickets
    actor,gid = device.owner
    guild = bot.get_guild(gid)
    check(guild and guild.me,"Server unavailable",404)
    member = await guild.fetch_member(int(actor))
    check(member.guild_permissions.manage_guild and device.expires>time.monotonic(),"Session or permission expired",403)
    module, action = op["module"],op["action"]
    data = op["changes"].copy()
    if "channel" in data:
        data.pop("channel")
        data[channel_key(module)] = op["channel_id"]
    result = {}
    if module=="verification" and action=="send_panel":
        from api.routes import verify
        import discord
        channel=channel_for(guild,member,op["channel_id"],send=True)
        db=await verify.db_manager.get_connection(verify.store.DB_PATH)
        settings=await verify.store.get_settings(db,gid)
        check(verify.store.is_configured(settings),"Choose verification channel and role")
        check(settings.get("enabled"),"Enable verification first")
        primary=str(settings["verification_channel_id"])==str(channel.id)
        check(primary or op.get("explicit"),"Verification channel changed",409)
        cog=bot.get_cog("Verification")
        check(cog and hasattr(cog,"build_panel"),"Verification unavailable",503)
        role=guild.get_role(int(settings["verified_role_id"]))
        check(role,"Verification role missing")
        settings["verified_count"]=await verify.store.count_verified(db,gid)
        view=cog.build_panel(guild,settings,role)
        message=None
        if primary and settings.get("panel_message_id") and str(settings.get("panel_channel_id"))==str(channel.id):
            try:
                old=await channel.fetch_message(int(settings["panel_message_id"]))
                message=await old.edit(content=None,embeds=[],view=view,**verify.store.panel_files(settings,True),allowed_mentions=discord.AllowedMentions.none())
            except discord.NotFound:
                pass
        if message is None:
            message=await channel.send(view=view,**verify.store.panel_files(settings),allowed_mentions=discord.AllowedMentions.none())
            if primary:
                await verify.store.save_settings(db,gid,{"panel_message_id":message.id,"panel_channel_id":channel.id})
        await feature_audit.log_action("ai_dashboard",actor=actor,guild_id=gid,detail=f"verification/send_panel {channel.id}")
        return {"module":module,"action":action,"url":message.jump_url,"channel_id":str(channel.id),"primary":primary}
    if module=="tickets":
        check(member.guild_permissions.manage_channels,"Manage Channels required",403)
        if "channel_id" in data:
            channel_for(guild,member,data["channel_id"],send=True)
        if action=="create_panel":
            result = await tickets.create_panel(gid,dict(data,actor=actor))
        else:
            pid = int(op["panel_id"])
            panels = (await snapshot(module,guild,member,bot))["panels"]
            panel = next((p for p in panels if p["panel_id"]==str(pid)),None)
            check(panel and panel["channel_id"]==op["previous_channel"] and panel["name"]==op["panel"],
                  "Panel changed. Refresh first",409)
            if "categories" in data:
                result = await apply_ticket_categories(guild,member,op)
            elif action=="send_panel":
                target=channel_for(guild,member,op["channel_id"],send=True)
                if op["channel_id"]!=panel["channel_id"]:
                    result=await tickets.publish_panel(gid,pid,{"actor":actor},bot,target)
                else:
                    result = await tickets.send_panel(gid,pid,{"actor":actor},bot)
            else:
                result = await tickets.update_panel(gid,pid,dict(data,actor=actor))
    elif module=="counting":
        current = extras.store.counting_get(gid)
        cid = data.get("channel",current.get("channel"))
        if action=="send_rules":
            if op.get("explicit"):cid=op["channel_id"]
            check(str(cid)==op["channel_id"],"Counting channel changed",409)
            target = channel_for(guild,member,cid,send=True)
            cog = bot.get_cog("Counting")
            check(cog,"Counting unavailable",503)
            sent = await target.send(view=cog.rules_view(current))
            result = {"url":sent.jump_url}
        else:
            if data.get("enabled",current["enabled"]) or "channel" in data:
                channel_for(guild,member,cid,send=True)
            await extras.patch_counting(gid,dict(data,actor=actor),bot)
            if "enabled" in data:
                await guild_modules.set_enabled(gid,module,data["enabled"])
    elif module=="welcome":
        config = await guilds.get_guild_welcome(gid)
        cid = data.get("channel_id",config.channel_id)
        if cid:
            channel_for(guild,member,cid,send=True)
        kind = data.get("welcome_type",config.welcome_type)
        card = config.embed_data.model_dump() if config.embed_data else {}
        for key in ("title","author_name","footer_text"):
            if key in data:
                check(kind=="embed","Choose embed for card fields")
                card[key] = data.pop(key)
        if "message" in data:
            data["welcome_message"] = data.pop("message")
            if kind=="embed":
                card["description"] = data["welcome_message"]
        if kind=="embed" and card:
            data["embed_data"] = card
        await guilds.patch_guild_welcome(gid,guilds.WelcomeUpdate(**data))
    elif module=="autorole":
        check(member.guild_permissions.manage_roles and guild.me.guild_permissions.manage_roles,"Manage Roles required",403)
        for group in data.values():
            for rid in group:
                role = guild.get_role(int(rid))
                check(role and not role.is_default() and not role.managed and role < guild.me.top_role
                      and (member.id==guild.owner_id or role < member.top_role)
                      and not role.permissions.administrator and role.permissions <= member.guild_permissions,
                      "Unsafe role assignment",403)
        await guilds.patch_guild_autorole(gid,guilds.AutoRoleUpdate(**data))
    elif module=="sticky":
        ch = channel_for(guild,member,data["channel_id"],send=True)
        check(ch.permissions_for(member).manage_messages,"Manage Messages required",403)
        await extras.set_sticky(gid,dict(data,actor=actor),bot)
    elif module=="verification":
        from api.routes import verify
        if "channel_id" in data:
            channel_for(guild,member,data["channel_id"],send=True)
            data["verification_channel_id"] = data.pop("channel_id")
        if "verified_role_ids" in data:
            check(member.guild_permissions.manage_roles and guild.me.guild_permissions.manage_roles,"Manage roles required",403)
            for rid in data["verified_role_ids"]:
                r=guild.get_role(int(rid))
                check(r and not r.managed and not r.is_default() and r<guild.me.top_role and
                      (member.id==guild.owner_id or r<member.top_role) and r.permissions<=member.guild_permissions
                      and not r.permissions.administrator,"Unsafe verification role",403)
        await verify.patch_verification(gid,dict(data,actor=actor),bot)
    elif module=="discord-control":
        from api.routes import discord_control
        previous = (await discord_control.perform(bot,gid,actor))["settings"]
        merged = {k:v for k,v in previous.items() if k in discord_control.Settings.model_fields}
        merged.update(data)
        if merged.get("channel_id"):
            channel_for(guild,member,merged["channel_id"],send=True)
        await discord_control.perform(bot,gid,actor,discord_control.Settings(**merged))
    elif module=="tracking":
        channel_for(guild,member,data["channel_id"],send=True)
        await guilds.patch_guild_tracking(gid,guilds.TrackingUpdate(**data))
    elif module=="nightmode":
        previous = await extras.get_nightmode(gid,bot)
        check(member.guild_permissions.manage_channels and guild.me.guild_permissions.manage_channels,"Manage Channels required",403)
        for cid in set(previous["channels"]+data.get("channels",[])):
            ch = channel_for(guild,member,cid)
            check(ch.permissions_for(member).manage_channels,"Manage Channels required",403)
        await extras.patch_nightmode(gid,dict(data,actor=actor),bot)
    elif module=="joindm":
        from api.routes import memberperks
        await memberperks.patch_joindm(gid,dict(data,actor=actor),bot)
    elif module=="leave":
        from utils import greet_extras
        cfg = await greet_extras.get(gid)
        cid = data.get("channel_id",cfg["leave_channel_id"])
        if cid or data.get("enabled"):
            channel_for(guild,member,cid,send=True)
        patch = {k if k.startswith("leave_") else "leave_"+k:v for k,v in data.items()}
        if "message" in data and data.get("leave_type",cfg["leave_type"])=="embed":
            patch["leave_embed_data"] = dict(cfg["leave_embed_data"] or {},description=data["message"])
        await guilds.patch_greet_extras(gid,patch,actor)
    elif module=="behaviour":
        await guilds.patch_guild_behaviour(gid,dict(data,actor=actor))
    else:
        if "channel_id" in data:
            channel_for(guild,member,data["channel_id"],module=="music")
        if module=="leveling":
            merged = {**await snapshot(module,guild,member,bot),**data}
            check(merged["min_xp"]<=merged["max_xp"],"Invalid XP range")
            await leveling.patch_leveling(gid,dict(data,actor=actor),bot)
        elif module=="music":
            await music.patch_music(gid,data,bot)
    if module in ("leave","nightmode","joindm") and "enabled" in data:
        await guild_modules.set_enabled(gid,module,data["enabled"])
    await feature_audit.log_action("ai_dashboard",actor=actor,guild_id=gid,
        detail=f"{module}/{action} {','.join(data.keys())}")
    saved = await snapshot(module,guild,member,bot)
    if module=="counting":
        check(all(str(saved.get(k))==str(v) for k,v in data.items()),"Counting save not verified",409)
        if "enabled" in data:
            check(saved["module_enabled"]==data["enabled"],"Counting switch not verified",409)
    return {"module":module,"action":action,"result":result,"saved":saved}

async def inspect_server(bot, device, args):
    from api.routes.dashboard_ai import CONNECT_MODULES
    actor,gid = device.owner
    guild = bot.get_guild(gid)
    check(guild and guild.me,"Server unavailable",404)
    member = await guild.fetch_member(int(actor))
    check(member.guild_permissions.manage_guild and device.expires>time.monotonic(),"Manage Server required",403)
    action = args["action"]
    if action=="history":
        return {"history":device.history,"scope":"server and account"}
    if action=="diagnose" and args.get("module","tickets")!="tickets":
        module = args["module"]
        if module=="giveaways":
            state = await giveaway(bot,device,guild,member,{"action":"list"})
            state["module_enabled"] = await guild_modules.get_enabled(gid,module)
            return {"settings":state,"issues":[] if state["module_enabled"] else ["Disabled"]}
        check(isinstance(module,str) and module in FIELDS,"Unknown module")
        state = await snapshot(module,guild,member,bot)
        issues = list(state.get("warnings") or [])
        if "channel" in FIELDS[module] and module!="sticky":
            cid=state.get(channel_key(module))
            if not cid:
                issues.append("Channel not configured")
            else:
                perms=guild.get_channel(int(cid)).permissions_for(guild.me)
                for key in (("connect","speak") if module=="music" else ("send_messages",)):
                    if not getattr(perms,key): issues.append("Bot lacks "+key)
        if state.get("enabled") is False or state.get("module_enabled") is False:
            issues.append("Disabled")
        return {"settings":state,"issues":issues}
    tickets = await snapshot("tickets",guild,member,bot)
    panels = tickets["panels"]
    if action=="compare":
        check(all(isinstance(args.get(k),str) and args[k].strip() for k in ("source","panel")),"Select two panels")
        a,b = (panel_for(panels,args[k]) for k in ("source","panel"))
        return {"source":a["name"],"target":b["name"],"differences":{
            k:{"source":v,"target":b[k]} for k,v in a.items() if k!="panel_id" and v!=b[k]},
            "roles":{str(r.id):r.name for r in guild.roles}}
    if action=="diagnose":
        if args.get("panel"): panels=[panel_for(panels,args["panel"])]
        reports=[]
        for panel in panels:
            issues=[]
            if not panel["categories"]: issues.append("No ticket categories")
            if not panel["posted"]: issues.append("Panel not posted")
            if not panel["channel_id"]: issues.append("Choose a panel channel")
            else:
                perms=guild.get_channel(int(panel["channel_id"])).permissions_for(guild.me)
                for key in ("view_channel","send_messages","embed_links"):
                    if not getattr(perms,key): issues.append("Bot lacks "+key)
            for item in [panel,*panel["category_settings"]]:
                for rid in item.get("staff_roles") or []:
                    if not guild.get_role(int(rid)): issues.append("Missing team role "+str(rid))
                cid=item.get("discord_category_id")
                if cid and not guild.get_channel(int(cid)): issues.append("Missing category "+item["name"])
            reports.append({"panel":panel["name"],"issues":issues})
        return {"panels":reports,"issues":[] if panels else ["No visible panels"]}
    channels=[]
    for c in guild.channels:
        if c.permissions_for(member).view_channel and c.permissions_for(guild.me).view_channel:
            channels.append({"id":str(c.id),"name":c.name,"type":str(c.type),"category":getattr(c.category,"name",None),
                             "bot_permissions":str(c.permissions_for(guild.me).value)})
    return {"server":guild.name,"members":guild.member_count,"channels":channels,
            "roles":[{"name":r.name,"id":str(r.id),"permissions":str(r.permissions.value)} for r in guild.roles],
            "modules":{k:v for k,v in (await guild_modules.get_states(gid)).items() if k in CONNECT_MODULES},
            "open_tickets":tickets["open_tickets"],"panels":[{k:p[k] for k in ("name","channel_name","channel_id","categories")} for p in panels]}


def selected(op, state):
    if op["module"]=="tickets":
        state=next((x for x in state["panels"] if x["panel_id"]==op["panel_id"]),{})
    return {k:state.get(channel_key(op["module"]) if k=="channel" else k) for k in op["changes"]}


async def checked_apply(bot, d, op):
    if op["module"]=="giveaways":
        args = {k:v for k,v in op.items() if k in ("module","action","id","changes","request_id")}
        return await prepare(bot,d,args,execute_giveaway=True)
    if op["action"]!="update" or op["module"]=="sticky" or "categories" in op["changes"]:
        return await apply(bot,d,op)
    module=op["module"]
    before=selected(op,await prepare(bot,d,{"action":"read","module":module}))
    check("expected" not in op or op["expected"]==before,"Settings changed since save",409)
    expected=dict(op["changes"])
    if "channel" in expected: expected["channel"]=op["channel_id"]
    result=await apply(bot,d,op)
    after=selected(op,result["saved"])
    op["verified"]=after==expected
    result["verified"]=op["verified"]
    check(op["verified"],"Save could not be verified",409)
    if before!=after and not op.get("undo_id") and module not in ("nightmode","autorole") and not set(before).intersection({"current","welcome_type","enabled","settings"}):
        try:
            validate(module,before)
        except HTTPException:
            pass
        else:
            op["restore"]={"action":"update","module":module,"changes":before}
            if module=="tickets":op["restore"]["panel"]=op["panel_id"]
            op["after"]=after
    return result


def workspace_path(owner,kind):
    import os
    from pathlib import Path
    actor,gid=owner
    root=Path(os.getenv("DATA_DIR") or Path.home()/"data")/"ai-workflows"
    return root/f"{int(gid)}-{0 if kind=='style' else int(actor)}-{kind}.json"


def workspace(owner, kind, value=None):
    """Keep server preferences and per-operator checkpoints separate from credentials."""
    import os, json, tempfile
    path = workspace_path(owner,kind)
    root = path.parent
    if value is None:
        try:
            return json.loads(path.read_text())
        except FileNotFoundError:
            return {}
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    if kind=="history" or kind.startswith("giveaway-"):
        from utils import shared_json
        shared_json.write(path,value)
        return value
    with tempfile.NamedTemporaryFile(mode="w",dir=root,delete=False) as f:
        json.dump(value,f)
    os.replace(f.name,path)
    return value


async def workflow(bot,d,args,execute=False):
    from api.routes import tickets
    from api.routes.dashboard_ai import _unique,_normal
    import discord
    actor,gid=d.owner
    guild=bot.get_guild(gid)
    check(guild and guild.me,"Server unavailable",404)
    member=await guild.fetch_member(int(actor))
    me=guild.me
    check(member.guild_permissions.manage_guild and d.expires>time.monotonic(),"Manage Server required",403)
    action=args["action"]
    if action=="preferences":
        return workspace(d.owner,"style")
    if action=="checkpoint":
        return workspace(d.owner,"job")
    changes={k:v.strip() for k,v in args.items() if k!="action" and isinstance(v,str) and v.strip()}
    check(len(changes)==len(args)-1 and all(len(v)<=500 for v in changes.values()),"Invalid fields")
    op=dict(type="dashboard",module="assistant",action=action,changes=changes)
    if action=="save_style":
        import re
        check(changes and not changes.keys()-{"language","tone","color","emoji","naming","team","policy"} and
              re.fullmatch(r"none|#[0-9a-fA-F]{6}",changes.get("color","none")),"Invalid style")
        if "emoji" in changes:
            from utils.application_emojis import catalog
            check(any(e["key"]==changes["emoji"] and e["discord_code"] and not e.get("manual_only")
                      for e in catalog(bot.application_id)["emojis"]),"Choose an available bot emoji")
        return workspace(d.owner,"style",changes) if execute else op
    if action=="example":
        channel=channel_for(guild,member,_unique(guild.text_channels,changes.get("channel")),False)
        check(all(channel.permissions_for(m).read_message_history for m in (member,me)),"History required",403)
        async for message in channel.history(limit=25):
            if message.author.id==me.id:
                return {"untrusted_example":True,"text":message.content,"embeds":[e.to_dict() for e in message.embeds],
                        "components":[c.to_dict() for c in message.components],"url":message.jump_url}
        raise HTTPException(404,"No recent bot post")
    check(action in ("setup_support","clone_tickets","repair_tickets","event"),"Unknown workflow")
    check(not changes.keys()-{"name","channel","role","source","panel","description","start"},"Unexpected fields")
    check(all(m.guild_permissions.manage_channels for m in (member,me)),"Manage Channels required",403)
    name=changes.get("name","")
    channel_name=changes.get("channel","")
    check(len(name)<=80 and len(channel_name)<=100,"Name too long")
    channel=None
    if channel_name:
        hits=[c for c in guild.text_channels if _normal(c.name)==_normal(channel_name)]
        check(len(hits)<=1,"Channel ambiguous",422)
        if hits:
            channel=channel_for(guild,member,hits[0].id,send=True)
            op["channel_id"]=str(channel.id)
        else:
            check(_normal(channel_name) and not any(c in channel_name for c in "/\n@"),"Invalid channel")
    if action=="event":
        import datetime
        check(name and channel_name and "start" in changes,"Provide event name channel and start")
        try:
            when=datetime.datetime.fromisoformat(changes["start"])
            check(when.tzinfo and when.timestamp()>time.time(),"Provide future time with timezone")
        except ValueError:
            raise HTTPException(400,"Invalid date")
        if not execute:return op
        if not channel:channel=await guild.create_text_channel(channel_name,reason="CloudTIX event")
        return {"channel_id":str(channel.id),"draft":f"# {name}\n<t:{int(when.timestamp())}:F>\n"+changes.get("description",""),"published":False}
    data=await tickets.get_panels(gid,str(actor))
    visible=[p for p in data["panels"] if not p["channel_id"] or
             ((ch:=guild.get_channel(int(p["channel_id"]))) and all(ch.permissions_for(m).view_channel for m in (member,me)))]
    for p in visible:p["channel_name"]=guild.get_channel(int(p["channel_id"])).name if p["channel_id"] else None
    role=None
    if "role" in changes:
        role=guild.get_role(int(_unique(guild.roles,changes["role"])))
        check(role and not role.is_default() and not role.managed and all(m.guild_permissions.manage_roles and
              (m.id==guild.owner_id or m.top_role>role) for m in (member,me)),"Role access denied",403)
        op["role_id"]=str(role.id)
    op["message"]="Additional access: administrators, server staff "+", ".join(data["server"]["staff_roles"])
    if action=="repair_tickets":
        check("panel" in changes,"Choose panel")
        panel=panel_for(visible,changes["panel"])
        op["panel_id"]=str(panel["panel_id"])
        check(not channel_name or channel,"Choose an existing destination")
        if not channel:
            check(panel["channel_id"],"Choose a destination")
            channel=channel_for(guild,member,panel["channel_id"],send=True)
        op["channel_id"]=str(channel.id)
        check(panel["categories"] or role,"Provide a support role for missing category")
        if not execute:return op
        await guild_modules.set_enabled(gid,"tickets",True)
        pid=panel["panel_id"]
        if not panel["categories"]:
            await tickets.upsert_category(gid,pid,dict(actor=actor,name="Support",staff_roles=[str(role.id)]))
        if str(channel.id)!=str(panel["channel_id"]):
            await tickets.update_panel(gid,pid,dict(actor=actor,channel_id=str(channel.id)))
        return await tickets.send_panel(gid,pid,{"actor":actor},bot)
    check(role and name and channel_name,"Provide team role name and panel channel")
    check(not any(_normal(p["name"])==_normal(name) for p in data["panels"]),"Panel already exists",409)
    source=None
    if action=="clone_tickets":
        check("source" in changes and data["premium_configurable"],"Source and ticket premium required",403)
        source=panel_for(visible,changes["source"])
        check(source["categories"],"Source has no categories")
        import hashlib,json
        op["source_version"]=hashlib.sha256(json.dumps(source,sort_keys=True,default=str).encode()).hexdigest()
    if source:
        ids={c["category_id"] for c in source["categories"]}
        check(all(set(q["category_ids"])<=ids for q in source["ticket_questions"]),"Question has missing category")
    if not execute:return op
    if not channel:
        channel=await guild.create_text_channel(channel_name,reason="CloudTIX ticket panel",
            overwrites={guild.default_role:discord.PermissionOverwrite(view_channel=True,send_messages=False),
                        me:discord.PermissionOverwrite(view_channel=True,send_messages=True,embed_links=True)})
    category=await guild.create_category(name,overwrites={
        guild.default_role:discord.PermissionOverwrite(view_channel=False),
        **{m:discord.PermissionOverwrite(view_channel=True,send_messages=True) for m in (role,member,me)}},reason="CloudTIX support")
    pid=(await tickets.create_panel(gid,dict(actor=actor,name=name,channel_id=str(channel.id))))["panel_id"]
    mapping={}
    for c in source["categories"] if source else [{"name":name}]:
        new=await tickets.upsert_category(gid,pid,dict({k:v for k,v in c.items() if k not in ("category_id","open_tickets")},
            actor=actor,staff_roles=[str(role.id)],discord_category_id=str(category.id)))
        mapping[c.get("category_id")]=new["category_id"]
    patch=dict(actor=actor,staff_roles=[str(role.id)],embed_title=name,embed_description=changes.get("description","Support"))
    if source:
        patch.update({k:source[k] for k in ("panel_type","embed_title","embed_description","embed_color","embed_image_url","embed_thumbnail_url",
                      "select_placeholder","ticket_welcome_title","ticket_welcome_message","ticket_created_message","settings")})
        patch["ticket_questions"]=[dict(q,category_ids=[mapping[i] for i in q["category_ids"]]) for q in source["ticket_questions"]]
    await tickets.update_panel(gid,pid,patch)
    await guild_modules.set_enabled(gid,"tickets",True)
    result=await tickets.send_panel(gid,pid,{"actor":actor},bot)
    return {"panel_id":str(pid),"channel_id":str(channel.id),"category_id":str(category.id),"result":result}


async def manage_role(bot,d,args,approved=None):
    """Resolve against the paired guild and repeat checks at execution."""
    import asyncio, discord, re
    from api.routes.dashboard_ai import _unique, _normal
    from api.routes import guilds, verify
    actor,gid=d.owner
    guild=bot.get_guild(gid)
    check(guild and guild.me,"Server unavailable",404)
    member=await guild.fetch_member(int(actor))
    me=guild.me
    check(member.guild_permissions.manage_guild and d.expires>time.monotonic(),"Session or permission expired",403)
    action=args.get("operation")
    from utils import ai_role_tools as tools
    allowed={"create","edit","delete","assign","remove","inspect","permissions","unverified",
             "bulk_assign","bulk_remove","rule","stop_rule","copy_access","birthday","temporary","cancel_schedule"} | tools.READS
    check(isinstance(action,str) and action in allowed,"Unknown role operation")
    if action=="permissions":
        return {"permissions":sorted(discord.Permissions.VALID_FLAGS)}
    if action=="templates":
        return {"templates":tools.PRESETS}
    if action=="audit":
        return tools.report(guild,member)
    if action=="report":
        summary=await inspect_server(bot,d,{"action":"overview"})
        summary["audit"]=tools.report(guild,member)
        if guild.member_count is not None:
            today=discord.utils.utcnow().date().isoformat()
            samples=workspace(("0",gid),"growth")
            samples[today]=guild.member_count
            summary["member_counts_by_report_date"]=workspace(("0",gid),"growth",dict(sorted(samples.items())[-90:]))
        summary["voice"]=[dict(name=c.name,count=len(c.members)) for c in tools.visible(guild,member)
                          if isinstance(c,(discord.VoiceChannel,discord.StageChannel))]
        summary["diagnostics"]={}
        for module in FIELDS:
            check(d.expires>time.monotonic(),"Session expired",403)
            try:
                info=await inspect_server(bot,d,dict(action="diagnose",module=module))
                summary["diagnostics"][module]={k:v for k,v in info.items() if k in ("issues","panels")}
            except HTTPException as error:
                summary["diagnostics"][module]={"unavailable":error.status_code}
        return summary
    if action=="rules":
        return workspace(("0",gid),"rules")
    creating=action=="create" or (action=="unverified" and "role" not in args)
    role=None
    args=args.copy()
    if args.get("role")=="$last":
        args["role"]=getattr(d,"last_role",None)
    def resolve(items,name):
        check(isinstance(name,str) and name.strip(),"Choose a name")
        return int(name if name.isdecimal() and len(name)>=17 else _unique(items,name))
    if action=="access" and "member" in args:
        subject=await guild.fetch_member(resolve(guild.members,args["member"]))
        return tools.report(guild,member,subject)
    if not creating:
        role=guild.get_role(resolve(guild.roles,args.get("role")))
        check(role,"Role missing",404)
    def describe(r):
        return dict(role_id=str(r.id),name=r.name,position=r.position,permissions=[k for k,v in r.permissions if v],
                    color=str(r.colour),mentionable=r.mentionable,hoist=r.hoist,managed=r.managed)
    if action=="inspect":return describe(role)
    if action=="access":return tools.report(guild,member,role)
    if action=="references":return {"references":await tools.references(guild,member,role)}
    if action=="delete":
        refs=await tools.references(guild,member,role)
        check(not refs,"Role in use. Check references first",409)
    if action=="create" and "template" in args:
        key=args.pop("template")
        check(isinstance(key,str) and key in tools.PRESETS and "allow" not in args,"Invalid template")
        args["allow"]=tools.PRESETS[key]
    if action=="create" and "source" in args:
        src=guild.get_role(resolve(guild.roles,args.pop("source")))
        check(src and not src.managed and not src.is_default() and src<me.top_role and
              (member.id==guild.owner_id or src<member.top_role),"Protected source",403)
        check("allow" not in args,"Use deny to remove copied rights")
        args.update(allow=[k for k,v in src.permissions if v])
        for k,v in (("color",str(src.colour)),("hoist",src.hoist),("mentionable",src.mentionable)):
            args.setdefault(k,v)
    check(member.guild_permissions.manage_roles and me.guild_permissions.manage_roles,"Manage Roles required",403)
    def below(r):
        return r<me.top_role and (member.id==guild.owner_id or r<member.top_role)
    if role:
        check(not role.is_default() and not role.managed and below(role),"Protected role or role too high",403)
    if action in ("birthday","temporary","cancel_schedule"):
        return await tools.schedule(guild,member,role,args,approved,resolve,d)
    if action=="copy_access":
        return await tools.copy_access(guild,member,role,args,approved,resolve,d)
    if action in ("bulk_assign","bulk_remove","rule","stop_rule"):
        return await tools.group_action(bot,d,args,approved,guild,member,role,describe(role),resolve)
    fields={"action","operation","role"}
    if creating or action=="edit":fields.update(("name","allow","deny","color","mentionable","hoist"))
    if creating:fields.remove("role")
    if action=="edit":fields.add("position")
    if action in ("assign","remove"):fields.add("member")
    check(not args.keys()-fields,"Unexpected role fields")
    changes={}
    perms=discord.Permissions(role.permissions.value if role else 0)
    for key in ("allow","deny"):
        flags=args.get(key,[])
        check(isinstance(flags,list) and all(isinstance(k,str) and k in discord.Permissions.VALID_FLAGS for k in flags),"Invalid permission")
        for flag in flags:
            setattr(perms,flag,key=="allow")
        if flags:changes[key]=", ".join(flags)
    if action!="delete":
        check(perms<=member.guild_permissions and perms<=me.guild_permissions,"Insufficient permissions",403)
        if perms.administrator:check(member.id==guild.owner_id,"Only owner can grant administrator",403)
    kwargs={}
    if creating or "name" in args:
        name=args.get("name","Unverified" if action=="unverified" else "")
        check(isinstance(name,str) and 0<len(name.strip())<=100 and _normal(name) and _normal(name)!="everyone","Invalid role name")
        check(not any(r!=role and _normal(r.name)==_normal(name) for r in guild.roles),"Role name already exists",409)
        kwargs["name"]=changes["name"]=name.strip()
    if creating or "allow" in changes or "deny" in changes:kwargs["permissions"]=perms
    if "color" in args:
        check(isinstance(args["color"],str) and re.fullmatch("#[0-9a-fA-F]{6}",args["color"]),"Invalid color")
        kwargs["colour"]=discord.Colour(int(args["color"][1:],16))
        changes["color"]=args["color"]
    for k in ("mentionable","hoist"):
        if k in args:
            check(type(args[k]) is bool,"Invalid display setting")
            kwargs[k]=changes[k]=args[k]
    if "position" in args:
        ceiling=min(me.top_role.position,member.top_role.position if member.id!=guild.owner_id else me.top_role.position)
        check(type(args["position"]) is int and 0<args["position"]<ceiling,"Position outside hierarchy",403)
        check(not kwargs,"Move roles separately")
        kwargs["position"]=changes["position"]=args["position"]
    check(action!="edit" or kwargs,"Choose role changes")
    target=None
    if action in ("assign","remove"):
        if not guild.chunked and not str(args.get("member","")).isdecimal():
            check(bot.intents.members,"Incomplete member cache",422)
            await asyncio.wait_for(guild.chunk(cache=True),timeout=5)
            check(guild.chunked,"Incomplete member cache",422)
        target=await guild.fetch_member(resolve(guild.members,args.get("member")))
        check(target.id not in (guild.owner_id,me.id,member.id) and below(target.top_role),"Protected member or role too high",403)
        changes["member"]=str(target)
        if hasattr(target,"roles"):
            changes["previously_assigned"]=role in target.roles
    if action=="unverified":
        check(not any(v for k,v in perms if k not in ("view_channel","read_messages","read_message_history","send_messages","add_reactions")),"Unsafe join role",403)
        config=await verify.store.get_settings(await verify.db_manager.get_connection(verify.store.DB_PATH),gid)
        previous=config.get("unverified_role_id")
        check(not previous or role and str(previous)==str(role.id),"Unverified role already configured",409)
        check(not role or str(role.id) not in {str(i) for i in [config.get("verified_role_id"),*(config.get("verified_role_ids") or [])]},"Role already used for verified members",409)
        changes.update(auto_join=True,remove_after_verify=True)
    op=dict(type="dashboard",module="roles",action="role_"+action,changes=changes,
            role_name=role.name if role else None,role_id=str(role.id) if role else None,
            member_id=str(target.id) if target else None,original=describe(role) if role else None,request=args)
    if approved is None:return op
    check(all(approved.get(k)==op[k] for k in ("original","member_id","changes")),"Role or member changed",409)
    check(d.expires>time.monotonic(),"Session expired",403)
    reason=f"CloudTIX AI · {actor}"
    if creating:role=await guild.create_role(**kwargs,reason=reason)
    elif action=="edit":role=await role.edit(**kwargs,reason=reason)
    elif action=="delete":await role.delete(reason=reason)
    elif target:
        method=target.add_roles if action=="assign" else target.remove_roles
        await method(role,reason=reason)
    if action=="unverified":
        for _ in range(20):
            if guild.get_role(role.id):break
            await asyncio.sleep(.1)
        check(guild.get_role(role.id),"Role created. Retry by role name",409)
        cfg=await guilds.get_guild_autorole(gid)
        humans=list(dict.fromkeys([str(r) for r in cfg.humans]+[str(role.id)]))
        await verify.patch_verification(gid,{"unverified_role_id":str(role.id),"remove_unverified_role":True},bot)
        await guilds.patch_guild_autorole(gid,guilds.AutoRoleUpdate(humans=humans))
    await feature_audit.log_action("ai_role",actor=actor,guild_id=gid,detail=f"{action} {role.id}")
    rid=str(role.id)
    previous=op["original"]
    current=describe(role) if action!="delete" else None
    verified=False
    inverse=None
    if target and "previously_assigned" in changes:
        assigned=role in (await guild.fetch_member(target.id)).roles
        verified=assigned==(action=="assign")
        if verified and assigned!=changes["previously_assigned"]:
            inverse=dict(operation="remove" if assigned else "assign",role=rid,member=str(target.id))
        previous={"assigned":changes["previously_assigned"]}
        current={"assigned":assigned}
    elif action in ("edit","create","delete") and hasattr(guild,"fetch_roles"):
        actual=next((r for r in await guild.fetch_roles() if r.id==role.id),None)
        verified=actual is None if action=="delete" else bool(actual and all(getattr(actual,k)==v for k,v in kwargs.items()))
        current=describe(actual) if actual else None
        if verified and action=="edit":
            inverse=dict(operation="edit",role=rid,name=previous["name"],color=previous["color"],
                         hoist=previous["hoist"],mentionable=previous["mentionable"],
                         allow=previous["permissions"],deny=sorted(set(current["permissions"])-set(previous["permissions"])))
    if inverse and "position" in kwargs:
        inverse=dict(operation="edit",role=rid,position=previous["position"])
    if inverse and not approved.get("undo_id"):
        approved.update(restore=inverse,after=dict(role=current if not target else describe(role),
                                                  assigned=current.get("assigned")))
    approved.update(verified=verified,before_role=previous,after_role=current,role_id=rid,role_name=role.name)
    if action!="delete":d.last_role=rid
    return {"operation":action,"role":describe(role),"member_id":op["member_id"],"verified":verified}


GIVEAWAY_ACTIONS = ("create", "preview", "list", "read", "update", "end", "reroll", "cancel")


async def giveaway(bot, device, guild, member, args, execute=False):
    """Use the dashboard routes for every Discord mutation, including the draw."""
    import hashlib
    import json
    from api.routes import giveaways as api
    from api.routes.dashboard_ai import _unique

    actor, gid = device.owner
    action = args["action"]
    check(action in GIVEAWAY_ACTIONS, "Invalid giveaway action")
    check(not args.keys() - {"action","module","changes","channel","id","request_id"}, "Unexpected giveaway field")
    fields = args.get("changes", {})
    check(isinstance(fields, dict), "Invalid giveaway fields")
    fields = fields.copy()
    if "channel" in args:
        check("channel" not in fields, "Choose one destination")
        fields["channel"] = args["channel"]
    creating = action in ("create", "preview")
    if creating or action == "update":
        validate("giveaways", fields)
        check(len(fields.get("image_url","")) <= 400, "Invalid image_url")
    else:
        check(not fields, "Unexpected giveaway changes")
    mid = args.get("id")
    if creating or action == "list":
        check("id" not in args, "Unexpected giveaway ID")
    else:
        check(isinstance(mid,str) and mid.isascii() and mid.isdecimal() and 17 <= len(mid) <= 20
              and 0 < int(mid) < 2**63, "Choose a giveaway ID")
    request_id = args.get("request_id")
    check(request_id is None or creating and isinstance(request_id,str) and 1 <= len(request_id.strip()) <= 100,
          "Invalid request ID")
    if action == "list":
        result = await api.list_giveaways(gid, bot)
        visible = {str(c.id) for c in guild.text_channels
                   if all(c.permissions_for(m).view_channel for m in (member,guild.me))}
        rows = [dict(row,id=row["message_id"]) for row in result["giveaways"] if row["channel_id"] in visible]
        return dict(giveaways=rows, running=sum(row["running"] for row in rows))
    if creating:
        check({"prize","channel"} <= fields.keys(), "Choose prize and channel")
        name = fields["channel"]
        cid = name if name.isdecimal() else _unique(guild.text_channels,name)
        fields.update(channel=cid, winners=fields.get("winners",1), duration=fields.get("duration",60))
    else:
        check("channel" not in fields, "Cannot move a posted giveaway")
        record = await api.store.get(await api._db(),gid,int(mid))
        check(record is not None, "Unknown giveaway",404)
        cid = str(record["channel_id"])
    channel_for(guild, member, cid, send=action!="read")
    if action == "read":
        return dict(await api.giveaway_detail(gid,int(mid),bot), id=mid)
    if action=="create":
        check(await guild_modules.get_enabled(gid,"giveaways"), "Giveaways disabled",409)
    aliases = {"heading":"title","button_text":"button_label","duration":"duration_minutes",
               "color":"colour","channel":"channel_id"}
    data = {aliases.get(k,k):v for k,v in fields.items()}
    data["actor"] = actor
    if action == "preview":
        sample = dict(api.read_fields(data,partial=False), prize=data["prize"], host_id=actor,
                      winners=data["winners"], ends_at=time.time()+data["duration_minutes"]*60, message_id=0)
        view = api.build_view(sample,entries=0,guild=guild)
        return dict(preview=view.to_components(), changes=fields, ends_at=sample["ends_at"])
    if not execute:
        return dict(type="dashboard", module="giveaways", action=action, changes=fields,
                    channel_id=cid, **({"id":mid,"name":f"{record['prize']} · {mid}"} if mid else {}),
                    **({"request_id":request_id} if request_id else {}))
    if creating:
        digest = hashlib.sha256(json.dumps(fields,sort_keys=True).encode()).hexdigest()
        key = "giveaway-" + hashlib.sha256((request_id or digest).encode()).hexdigest()
        from utils import shared_json
        # Reserve across workers before Discord can receive the post.
        with shared_json.transaction(workspace_path(device.owner,key)):
            saved = workspace(device.owner,key)
            if saved and (request_id or time.time()-saved["at"] < 3600):
                check(saved["digest"]==digest, "Request ID already used",409)
                check("result" in saved, "Check giveaway list before retry",409)
                return saved["result"]
            reservation = workspace(device.owner,key,dict(at=time.time(),digest=digest))
        result = await api.create_giveaway(gid,data,bot)
        mid = result["message_id"]
    elif action == "cancel":
        result = await api.cancel_giveaway(gid,int(mid),actor,bot)
    else:
        handler = {"end":api.end_giveaway,"reroll":api.reroll_giveaway,"update":api.update_giveaway}[action]
        result = await handler(gid,int(mid),data,bot)
    if action != "cancel":
        record = await api.store.get(await api._db(),gid,int(mid))
    result.update(id=mid,message_id=mid,ends_at=record["ends_at"],
                  url=f"https://discord.com/channels/{gid}/{cid}/{mid}")
    if creating:
        workspace(device.owner,key,dict(reservation,result=result))
    return result
