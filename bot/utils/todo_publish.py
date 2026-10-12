"""Shared publication path for slash commands and authenticated dashboard sends."""
import discord
from utils import todo_store as store, todo_cards, guild_modules


class UnknownDelivery(RuntimeError):
    """The remote write could have happened; do not automatically repeat it."""


async def publish(guild, member, department, task, title=None, expected_channel_id=None):
    from cogs.events.todo import TodoButton

    if not task.strip():
        raise ValueError("Beschreibe zuerst die Aufgabe.")
    if not guild_modules.is_enabled(guild.id, "todo"):
        raise ValueError("Das To-do-Modul ist deaktiviert.")
    if not department or department.guild.id != guild.id or department.is_default() or department.managed:
        raise ValueError("Wähle eine gültige Abteilung dieses Servers.")
    settings = await store.settings(guild.id)
    roles = {str(role.id) for role in member.roles}
    if not any(mapping["creator_role_id"] in roles and str(department.id) in mapping["department_role_ids"] for mapping in settings["mappings"]):
        raise ValueError("Deine Ersteller-Rolle ist dieser Abteilung nicht zugeordnet. Prüfe die Rollen-Zuordnung im Dashboard.")
    if expected_channel_id is not None and str(settings.get("channel_id")) != str(expected_channel_id):
        raise ValueError("Der To-do-Kanal wurde inzwischen geändert. Lade die Einstellungen neu, bevor du sendest.")
    channel = guild.get_channel(int(settings["channel_id"])) if settings.get("channel_id") else None
    if not isinstance(channel, discord.TextChannel):
        raise ValueError("Wähle zuerst einen gültigen To-do-Kanal und speichere die Einstellungen.")
    permission = channel.permissions_for(guild.me) if guild.me else None
    if not permission or not (permission.view_channel and permission.send_messages and permission.embed_links):
        raise ValueError("CloudTIX benötigt im To-do-Kanal die Rechte zum Lesen, Senden und Einbetten.")
    context = {"title": title or "Neue Aufgabe", "task": task, "description": task, "department": department.mention, "creator": member.display_name, "author": member.mention, "guild": guild.name, "guild.id": str(guild.id), "guild.icon": str(guild.icon.url) if guild.icon else "", "memberCount": guild.member_count or 0}
    payload = todo_cards.render(settings, context, TodoButton)
    todo_cards.render(settings, {**context, "completed_by": "X" * 80}, TodoButton, done=True)
    try:
        message = await channel.send(**payload, allowed_mentions=discord.AllowedMentions.none())
    except discord.HTTPException as exc:
        if exc.status < 500:
            raise ValueError("Discord hat die Nachricht abgelehnt. Prüfe die Kanalrechte und das Aufgabenlayout.") from None
        raise UnknownDelivery() from None
    except Exception:
        raise UnknownDelivery() from None
    try:
        await store.add(message, department.id, member.id, task, context, {key: settings.get(key) for key in ("card", "custom_embed", "title", "description", "color")})
    except Exception:
        try:
            await message.delete()
        except Exception:
            raise UnknownDelivery() from None
        raise ValueError("Die Aufgabe konnte nicht gespeichert werden. Die veröffentlichte Karte wurde entfernt.") from None
    return message
