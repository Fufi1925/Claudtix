"""Dashboard-API für Mitgliederzähler in Sprachkanälen."""

from __future__ import annotations

from utils.discord_choices import ordered_roles

from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot, run_on_bot_loop
from utils import command_stats
from utils import feature_audit
from utils import feature_gates
from utils import guild_locale
from utils import bot_permissions
from utils import server_stats_store as store

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    return guild


def _has_premium(
    guild_id: int, actor: str = "", *, configure: bool = False
) -> bool:
    return feature_gates.has_premium_access(
        guild_id, actor, configure=configure
    )

async def _payload(bot, guild, settings: dict, *, premium: bool) -> dict:
    members = list(getattr(guild, "members", ()) or ())
    bots = sum(1 for member in members if member.bot)
    counts = {
        "humans": len(members) - bots,
        "bots": bots,
        "boosts": int(getattr(guild, "premium_subscription_count", 0) or 0),
        "online": sum(
            1 for member in members
            if not member.bot and str(getattr(member, "status", "offline")) != "offline"
        ),
        "roles": max(0, len(getattr(guild, "roles", ()) or ()) - 1),
        "channels": len(getattr(guild, "channels", ()) or ()),
    }
    is_main_support = guild.id == store.MAIN_SUPPORT_GUILD_ID
    if is_main_support:
        from utils.global_stats import global_counts
        counts.update(await global_counts(bot))

    channels = {}
    blocked_channels = False

    def can_update(channel):
        if channel is None or guild.me is None:
            return False
        return bot_permissions.allows(guild, "view_channel", "manage_channels", channel=channel)

    for kind in store.KINDS:
        channel_id = settings[f"{kind}_channel_id"]
        channel = guild.get_channel(channel_id) if channel_id else None
        channels[kind] = {
            "id": str(channel_id) if channel_id else None,
            "name": getattr(channel, "name", None),
            "missing": bool(channel_id and channel is None),
            "can_update": can_update(channel),
            "category_id": str(channel.category_id) if channel is not None and channel.category_id else None,
        }
        if channel is not None and not can_update(channel):
            blocked_channels = True

    me = guild.me
    can_manage = bot_permissions.allows(guild, "manage_channels")
    custom = await store.custom_entries(guild.id)
    role_counts = None
    custom_warning = ""
    if premium or custom:
        try:
            role_counts = await store.role_counts(guild)
        except Exception:
            custom_warning = "Die Rollen-Zähler sind noch nicht verfügbar: Die Mitgliederliste ist unvollständig."
    category = store.category_of(guild, settings, custom)
    counters = []
    for entry in custom:
        role = guild.get_role(entry["role_id"])
        channel = guild.get_channel(entry["channel_id"]) if entry["channel_id"] else None
        if channel is not None and not can_update(channel):
            blocked_channels = True
        counters.append({
            "id": entry["id"], "name": entry["name"], "emoji": entry["emoji"],
            "role_id": str(entry["role_id"]), "role_name": role.name if role else None,
            "role_missing": role is None, "enabled": bool(entry["enabled"]),
            "count": role_counts.get(role.id, 0) if role_counts is not None and role else None,
            "channel_id": str(entry["channel_id"]) if entry["channel_id"] else None,
            "channel_name": getattr(channel, "name", None),
            "can_update": can_update(channel),
        })
    return {
        "guild_id": str(guild.id),
        "premium": premium,
        "counter_styles": {kind: {"name": entry["name"], "emoji": entry["emoji"]}
            for kind, entry in (await store.counter_styles(guild.id)).items()},
        "default_styles": store.default_styles(guild_locale.language(guild.id)),
        "global_stats_available": is_main_support,
        **{f"{kind}_enabled": settings[f"{kind}_enabled"] for kind in store.KINDS},
        "counts": counts,
        "channels": channels,
        "category_id": str(category.id) if category else None,
        "category_name": category.name if category else None,
        "can_manage_channels": can_manage,
        "bot_administrator": bot_permissions.administrator(guild),
        "warning": ("Dem Bot fehlt „Administrator“. Bitte die Bot-Rolle entsprechend freigeben." if not can_manage
            else "Für reine Statistikkanäle benötigt der Bot „Mitglieder verschieben“, um auch Administratoren automatisch zu trennen." if not getattr(guild.me.guild_permissions,'move_members',False)
            else "Die Kategorie-Berechtigungen blockieren einige Statistikkanäle. Erlaube dem Bot dort Kanal sehen, Verbinden und Kanäle verwalten; danach werden sie automatisch weiter aktualisiert." if blocked_channels else ""),
        "custom_counters": counters,
        "custom_limit": store.MAX_CUSTOM_COUNTERS,
        "custom_warning": custom_warning,
        "role_counts_available": role_counts is not None,
        "role_options": [{"id": str(role.id), "name": role.name,
            "count": role_counts.get(role.id, 0) if role_counts is not None else None}
            for role in ordered_roles(guild) if role.id != guild.id],
    }


@router.get("/{guild_id}", summary="Server-Stats Einstellungen")
async def get_settings(
    guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)
):
    async def on_loop():
        guild = _guild_or_404(bot, guild_id)
        premium = _has_premium(guild_id, actor)
        return await _payload(bot, guild, await store.get(guild_id), premium=premium)
    return await run_on_bot_loop(on_loop())


@router.patch("/{guild_id}", summary="Server-Stats einstellen")
async def patch_settings(
    guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)
):
    return await run_on_bot_loop(_patch_settings(guild_id, data, bot))


async def _patch_settings(guild_id: int, data: dict, bot):
    guild = _guild_or_404(bot, guild_id)
    allowed_kinds = (
        store.KINDS
        if guild_id == store.MAIN_SUPPORT_GUILD_ID
        else store.LOCAL_KINDS
    )
    forbidden_global = {
        f"{kind}_enabled" for kind in store.GLOBAL_KINDS
    } & data.keys()
    if forbidden_global and guild_id != store.MAIN_SUPPORT_GUILD_ID:
        raise HTTPException(
            403,
            "Globale Bot-Statistiken können nur auf dem Main-Support-Server aktiviert werden.",
        )
    allowed = {f"{kind}_enabled" for kind in allowed_kinds}
    updates = {key: value for key, value in data.items() if key in allowed}
    if any(not isinstance(value, bool) for value in updates.values()):
        raise HTTPException(400, "Der Aktivierungsstatus muss ein Schalterwert sein.")
    if not updates and "custom_counters" not in data and "counter_styles" not in data and "category_id" not in data:
        raise HTTPException(400, "Keine Server-Stats-Einstellung übermittelt.")

    actor = str(data.get("actor") or "")
    premium = _has_premium(guild_id, actor, configure=True)
    styles = None
    if "counter_styles" in data:
        try:
            styles = store.normalize_styles(data["counter_styles"], allowed_kinds)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        if not premium and any(entry is not None for entry in styles.values()):
            raise HTTPException(403, "Eigene Zählertexte und Emojis sind nur mit Premium verfügbar.")
    custom = None
    if "custom_counters" in data:
        try:
            custom = store.normalize_custom(data["custom_counters"])
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        existing = {entry["id"]: entry for entry in await store.custom_entries(guild_id)}
        if not premium:
            # Expired servers can still disable/remove their own counters.
            for entry in custom:
                previous = existing.get(entry["id"])
                if previous is None or any(entry[key] != previous[key] for key in ("name", "emoji", "role_id")) or (entry["enabled"] and not previous["enabled"]):
                    raise HTTPException(403, "Eigene Rollen-Zähler sind nur mit Premium verfügbar.")
        for entry in custom:
            role = guild.get_role(entry["role_id"])
            if (entry["enabled"] and role is None) or entry["role_id"] == guild.id:
                raise HTTPException(400, "Bitte eine vorhandene Serverrolle außer @everyone auswählen.")
    if not premium and any(
        updates.get(f"{kind}_enabled") for kind in store.PREMIUM_KINDS
    ):
        raise HTTPException(
            403,
            "Online-Nutzer, Rollen und Kanäle sind nur mit Premium verfügbar.",
        )

    me = guild.me
    if not bot_permissions.allows(guild, "manage_channels"):
        raise HTTPException(403, "Dem Bot fehlt „Administrator“. Bitte die Bot-Rolle entsprechend freigeben.")

    move = "category_id" in data
    category = None
    settings = await store.get(guild_id)
    current = await store.custom_entries(guild_id)
    if move and data["category_id"]:
        raw = data["category_id"]
        category = guild.get_channel(int(raw)) if isinstance(raw, str) and raw.isascii() and raw.isdigit() and len(raw) <= 20 else None
        if str(getattr(category, "type", "")) != "category":
            raise HTTPException(400, "Diese Kategorie gibt es nicht mehr. Bitte wähle eine andere.")
        if not bot_permissions.allows(guild, "view_channel", "manage_channels", channel=category):
            raise HTTPException(403, "In dieser Kategorie fehlen dem Bot die Rechte „Kanal ansehen“ und „Kanäle verwalten“.")
    elif not move:
        category = store.category_of(guild, settings, current)
    if category is not None:
        # Discord allows 50 channels per category. Check before anything is saved.
        planned = [settings[f"{kind}_channel_id"] for kind in allowed_kinds
                   if updates.get(f"{kind}_enabled", settings[f"{kind}_enabled"])]
        known = {entry["id"]: entry["channel_id"] for entry in current}
        planned += [known.get(entry["id"]) for entry in (custom if custom is not None else current) if entry["enabled"]]
        inside = {channel.id for channel in category.channels}
        existing = {channel.id for channel in store.counter_channels(guild, settings, current)}
        arriving = sum(1 for i in planned if i not in inside and (move or i not in existing))
        if arriving and len(inside) + arriving > 50:
            raise HTTPException(400, "Diese Kategorie ist voll. Discord erlaubt höchstens 50 Kanäle je Kategorie.")

    cog = bot.get_cog("ServerStats")
    if cog is None:
        raise HTTPException(503, "Das Server-Stats-Modul ist noch nicht bereit.")

    try:
        outcome = await cog.configure_guild(guild, updates, custom, actor, styles=styles,
                                            move=move, category_id=category.id if category else None)
    except Exception as exc:
        raise HTTPException(502, f"Die Statistikkanäle konnten nicht aktualisiert werden: {exc}")

    result = await _payload(bot, guild, await store.get(guild_id), premium=premium)
    if move and (outcome or {}).get("unmoved"):
        result["warning"] = "Einige Statistikkanäle konnten nicht verschoben werden. Prüfe die Bot-Rechte und speichere die Kategorie erneut oder verschiebe sie in Discord."
    await feature_audit.log_action(
        "server_stats_changed",
        actor=actor,
        detail=f"guild {guild_id}: {updates}; category: {(category.id if category else 'none') if move else 'unchanged'}; styles: {list(styles) if styles is not None else 'unchanged'}; custom counters: {len(custom) if custom is not None else 'unchanged'}",
    )
    return result
