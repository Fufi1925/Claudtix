"""Read-only permission traces, role dependencies and reviewable configuration packages."""

from __future__ import annotations

import hashlib
import json
import time

import discord

from utils import operations_store as store, template_scan, team_operations as shifts

SUPPORT_FIELDS = {
    "channel_id",
    "enabled",
    "notify_channel_id",
    "schedule_enabled",
    "timezone",
    "opening_hours",
    "volume",
    "language",
    "room_name",
    "channel_prefix",
    "staff_role_id",
    "ping_role_id",
    "duty_only",
    "notes_enabled",
    "use_existing_channels",
    "support_category_id",
    "show_banner",
}


def digest(value):
    def canonical(item, key=""):
        if isinstance(item, dict):
            return {k: canonical(v, k) for k, v in item.items()}
        if isinstance(item, list):
            values = [canonical(v) for v in item]
            return sorted(values, key=str) if key == "role_ids" else values
        if key.endswith("_id") and (item is None or item == "" or str(item).isdigit()):
            return str(item) if item not in (None, "") else None
        return item

    return hashlib.sha256(
        json.dumps(canonical(value), sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def differences(before, after, path=""):
    result = []
    if isinstance(before, str) and isinstance(after, str):
        try:
            old_json, new_json = json.loads(before), json.loads(after)
            if isinstance(old_json, (dict, list)) and isinstance(
                new_json, (dict, list)
            ):
                return differences(old_json, new_json, path)
        except (ValueError, TypeError):
            pass
    if isinstance(before, list) and isinstance(after, list):
        for index in range(max(len(before), len(after))):
            result.extend(
                differences(
                    before[index] if index < len(before) else None,
                    after[index] if index < len(after) else None,
                    f"{path}[{index}]",
                )
            )
    elif isinstance(before, dict) and isinstance(after, dict):
        for key in sorted(before.keys() | after.keys()):
            result.extend(
                differences(before.get(key), after.get(key), f"{path}.{key}".strip("."))
            )
    elif before != after:
        result.append(
            {
                "path": path,
                "before": before,
                "after": after,
                "change": "add"
                if before is None
                else "remove"
                if after is None
                else "replace",
            }
        )
    return result


def contains_role(value, role_id):
    if isinstance(value, str):
        if value == str(role_id):
            return True
        try:
            decoded = json.loads(value)
        except (ValueError, TypeError):
            return False
        return decoded != value and contains_role(decoded, role_id)
    if isinstance(value, dict):
        return any(
            str(k) == str(role_id) or contains_role(v, role_id)
            for k, v in value.items()
        )
    if isinstance(value, list):
        return any(contains_role(v, role_id) for v in value)
    return type(value) is int and value == int(role_id)


async def role_impact(guild, role_ids):
    if not isinstance(role_ids, list) or len(role_ids) > 25:
        raise ValueError("Choose at most 25 roles.")
    blocks = await template_scan.scan_features(guild.id)
    result = []
    for rid in role_ids:
        role = guild.get_role(int(rid)) if str(rid).isdigit() else None
        if not str(rid).isdigit() or not 0 < int(rid) < 2**63:
            raise ValueError("Invalid role ID.")
        role_id = int(rid)
        references = [
            {"module": key, "name": block.get("label", key)}
            for key, block in blocks.items()
            if contains_role(block, role_id)
        ]
        async with store.connection() as db:
            for kind in ("shift_slot", "topic"):
                if any(
                    r["data"].get("role_id") == str(role_id) and r["status"] == "open"
                    for r in await store.items(db, guild.id, kind)
                ):
                    references.append(
                        {
                            "module": kind,
                            "name": "Shift planning"
                            if kind == "shift_slot"
                            else "Support specialties",
                        }
                    )
            goal = await (
                await db.execute(
                    "SELECT 1 FROM operation_goals WHERE guild_id=? AND role_id=?",
                    (guild.id, str(role_id)),
                )
            ).fetchone()
            if goal:
                references.append({"module": "weekly-goals", "name": "Weekly goals"})
        result.append(
            {
                "role_id": str(role_id),
                "role_name": role.name if role else "Deleted role",
                "references": references,
            }
        )
    return result


async def permission_trace(guild, candidate, channel):
    """Show Discord's calculation steps and use permissions_for as authority."""
    trace = []
    permissions = discord.Permissions.none()

    def stage(source, new):
        nonlocal permissions
        trace.append(
            {
                "source": source,
                "allow": [
                    key
                    for key, enabled in new
                    if enabled and not getattr(permissions, key)
                ],
                "deny": [
                    key
                    for key, enabled in permissions
                    if enabled and not getattr(new, key)
                ],
            }
        )
        permissions = discord.Permissions(new.value)

    for role in sorted(candidate.roles, key=lambda r: r.position):
        stage(
            f"role:{role.id}:{role.name}",
            discord.Permissions(permissions.value | role.permissions.value),
        )
    if candidate.id == guild.owner_id:
        stage("server_owner", discord.Permissions.all())
    elif permissions.administrator:
        stage("administrator", discord.Permissions.all())
    else:
        # Threads inherit their parent's overwrites; membership/archive limits are separate.
        target = channel.parent if isinstance(channel, discord.Thread) else channel
        if target is None:
            raise ValueError("The channel parent is unavailable.")
        everyone = target.overwrites_for(guild.default_role)
        allow, deny = everyone.pair()
        stage(
            "channel:@everyone",
            discord.Permissions((permissions.value & ~deny.value) | allow.value),
        )
        all_allow, all_deny = 0, 0
        sources = []
        for role in candidate.roles:
            if role.is_default():
                continue
            allow, deny = target.overwrites_for(role).pair()
            all_allow |= allow.value
            all_deny |= deny.value
            if allow.value or deny.value:
                sources.append(
                    {
                        "role_id": str(role.id),
                        "name": role.name,
                        "allow": [k for k, v in allow if v],
                        "deny": [k for k, v in deny if v],
                    }
                )
        stage(
            "channel:combined_roles",
            discord.Permissions((permissions.value & ~all_deny) | all_allow),
        )
        trace[-1]["roles"] = sources
        allow, deny = target.overwrites_for(candidate).pair()
        stage(
            "channel:member",
            discord.Permissions((permissions.value & ~deny.value) | allow.value),
        )
    effective = channel.permissions_for(candidate)
    stage("discord:implicit_dependencies_and_timeout", effective)
    return {
        "member_id": str(candidate.id),
        "member_name": candidate.display_name,
        "channel_id": str(channel.id),
        "channel_name": channel.name,
        "permissions": [{"name": k, "allowed": v} for k, v in effective],
        "trace": trace,
        "thread_notice": isinstance(channel, discord.Thread),
        "timed_out": candidate.is_timed_out(),
        "read_only": True,
    }


async def current_config(guild, module):
    if module in {"shifts", "activity-check"}:
        return await shifts.settings(guild.id, module)
    if module == "supportqueue":
        import aiosqlite
        from utils import support_queue

        async with aiosqlite.connect(support_queue.DB_PATH) as db:
            await support_queue.ensure_schema(db)
            config = await support_queue.get(db, guild.id)
        return {k: v for k, v in config.items() if k in SUPPORT_FIELDS}
    raise ValueError("This module does not support configuration packages.")


async def desired_config(guild, module, changes):
    if not isinstance(changes, dict) or len(json.dumps(changes)) > 20000:
        raise ValueError("Invalid configuration.")
    before = await current_config(guild, module)
    if module in {"shifts", "activity-check"}:
        from api.routes.team_tools import validate

        after = validate(guild, module, changes, before)
    else:
        if changes.keys() - SUPPORT_FIELDS:
            raise ValueError("Unsupported support settings in this package.")
        after = {**before, **changes}
        # The existing support save route validates Discord permissions, Premium,
        # schedule and all field types again immediately before applying.
    return before, after


async def package_change(guild, actor, action, data, bot):
    from utils.operations import text

    if not await shifts.manager(actor):
        raise PermissionError("Team management permission is required.")
    uid = str(actor.id)
    async with store.connection(write=True) as db:
        if action == "package_create":
            return await store.create(
                db,
                guild.id,
                "package",
                uid,
                {"title": text(data, "title", 120), "items": []},
                status="draft",
            )
        row = await store.get(db, guild.id, text(data, "id", 32), "package")
        d = row["data"]
        if action in {
            "package_add",
            "package_remove",
            "package_submit",
            "package_cancel",
        } and (row["owner_id"] != uid or row["status"] != "draft"):
            raise PermissionError("Only the author may edit a draft package.")
        if action == "package_add":
            module = data.get("module")
            before, after = await desired_config(guild, module, data.get("config"))
            item = {
                "module": module,
                "before": before,
                "after": after,
                "digest": digest(before),
                "diff": differences(before, after),
                "state": "pending",
            }
            return await store.update(
                db,
                row,
                uid,
                data={
                    **d,
                    "items": [r for r in d["items"] if r["module"] != module] + [item],
                },
            )
        if action == "package_remove":
            return await store.update(
                db,
                row,
                uid,
                data={
                    **d,
                    "items": [
                        r for r in d["items"] if r["module"] != data.get("module")
                    ],
                },
            )
        if action == "package_submit":
            if not d["items"] or not any(r["diff"] for r in d["items"]):
                raise ValueError("Add at least one changed configuration.")
            return await store.update(db, row, uid, status="pending")
        if action == "package_cancel":
            return await store.update(db, row, uid, status="cancelled")
        if action == "package_reject":
            if row["status"] != "pending" or row["owner_id"] == uid:
                raise PermissionError("A different manager must review this package.")
            return await store.update(
                db,
                row,
                uid,
                status="rejected",
                data={**d, "review": text(data, "review", 1000)},
            )
        if action == "package_recover":
            if (
                row["status"] not in {"applying", "partial"}
                or row["owner_id"] == uid
                or row["updated_at"] > time.time() - 300
            ):
                raise ValueError(
                    "Only a different manager may reconcile an interrupted application after five minutes."
                )
            for item in d["items"]:
                current = await current_config(guild, item["module"])
                if digest(current) == digest(item["after"]):
                    item["state"] = "applied"
                    item.pop("error", None)
                elif digest(current) == item["digest"]:
                    item["state"] = "pending"
                    item.pop("error", None)
                else:
                    item["state"] = "failed"
                    item["error"] = (
                        "Settings diverged; create a fresh package. No automatic overwrite was performed."
                    )
            return await store.update(
                db,
                row,
                uid,
                data=d,
                status="applied"
                if all(r["state"] == "applied" for r in d["items"])
                else "partial",
            )
        if (
            action != "package_apply"
            or row["status"] not in {"pending", "partial"}
            or row["owner_id"] == uid
        ):
            raise PermissionError(
                "A different manager must approve this pending package."
            )
        for item in d["items"]:
            if (
                item["state"] != "applied"
                and digest(await current_config(guild, item["module"]))
                != item["digest"]
            ):
                raise ValueError(
                    "Settings changed since this draft. Create a fresh package before applying."
                )
        # Persist a claim before Discord side effects. An interrupted application
        # needs reconciliation; never silently replay an uncertain operation.
        row = await store.update(
            db,
            row,
            uid,
            status="applying",
            data={**d, "approved_by": uid, "approved_at": time.time()},
        )
    from api.routes import team_tools, supportqueue

    try:
        for index in range(len(row["data"]["items"])):
            item = row["data"]["items"][index]
            if item["state"] == "applied":
                continue
            try:
                if item["module"] == "supportqueue":
                    await supportqueue.save_settings(
                        guild.id,
                        item["after"],
                        actor=uid,
                        bot=bot,
                        expected_digest=item["digest"],
                    )
                else:
                    await team_tools.handle(
                        bot,
                        guild.id,
                        item["module"],
                        "save",
                        {"config": item["after"]},
                        expected_digest=item["digest"],
                    )
                item["state"] = "applied"
                item.pop("error", None)
            except Exception as error:
                item["state"] = "failed"
                item["error"] = str(getattr(error, "detail", error))[:500]
            async with store.connection(write=True) as db:
                fresh = await store.get(db, guild.id, row["id"], "package")
                row = await store.update(db, fresh, uid, data=row["data"])
            if item["state"] == "failed":
                break
    finally:
        async with store.connection(write=True) as db:
            fresh = await store.get(db, guild.id, row["id"], "package")
            row = await store.update(
                db,
                fresh,
                uid,
                status="applied"
                if all(r["state"] == "applied" for r in fresh["data"]["items"])
                else "partial",
            )
    return row


async def template_comparison(guild, selected, options):
    from utils.template_store import sanitise

    current = sanitise(
        await template_scan.build_payload(guild, include_features=options["features"]),
        template_scan.id_labels(guild),
    )
    result = []
    for kind in ("roles", "categories", "channels"):
        enabled = options["roles"] if kind == "roles" else options["channels"]
        if not enabled:
            result.append(
                {"kind": kind, "action": "keep", "name": "*", "detail": "Not selected"}
            )
            continue
        old = current[kind]
        for entry in selected.get(kind, []):
            matches = [
                r
                for r in old
                if r["name"] == entry["name"]
                and (kind != "channels" or r.get("category") == entry.get("category"))
            ]
            # The importer reuses roles/categories by name, channels by name+category.
            reused = bool(matches) and not options["wipe"]
            if options["wipe"] and matches:
                from utils.template_apply import _protected_channels

                if kind == "roles":
                    reused = any(
                        r.name == entry["name"]
                        and (
                            r.managed
                            or r.is_default()
                            or r.position >= guild.me.top_role.position
                        )
                        for r in guild.roles
                    )
                else:
                    reused = any(
                        c.name == entry["name"]
                        and c.id in _protected_channels(guild)
                        and (
                            kind != "channels"
                            or getattr(c.category, "name", None)
                            == entry.get("category")
                        )
                        for c in guild.channels
                    )
            result.append(
                {
                    "kind": kind,
                    "name": entry["name"],
                    "action": "keep" if reused else "add",
                    "detail": "Existing entry is reused; its settings remain"
                    if reused
                    else "New entry",
                }
            )
        if not options["wipe"]:
            incoming = {r["name"] for r in selected.get(kind, [])}
            for entry in old:
                if entry["name"] not in incoming:
                    result.append(
                        {
                            "kind": kind,
                            "name": entry["name"],
                            "action": "keep",
                            "detail": "Existing entry remains",
                        }
                    )
    for key, block in selected.get("features", {}).items():
        old = current.get("features", {}).get(key, {})
        result.append(
            {
                "kind": "settings",
                "module": key,
                "name": block.get("label", key),
                "action": "replace" if old else "add",
                "diff": differences(old, block),
                "kept_fields_notice": "Only selected imported entries are written; unselected module settings remain unchanged.",
                "detail": "Selected configuration is imported; role/channel references are resolved on the destination",
            }
        )
    for key, block in current.get("features", {}).items():
        if key not in selected.get("features", {}):
            result.append(
                {
                    "kind": "settings",
                    "module": key,
                    "name": block.get("label", key),
                    "action": "keep",
                    "detail": "Not selected",
                }
            )
    return result
