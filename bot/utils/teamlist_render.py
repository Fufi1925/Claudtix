"""Hierarchical Components-v2 team directory shared by preview and publication."""
from __future__ import annotations
from utils import message_colors

import asyncio
import io
from collections import Counter, OrderedDict
import hashlib
import json
import time
from time import monotonic as _clock

import discord
from utils import teamlist_store as store
from utils import emoji as icons
from utils.links import dashboard_url, PUBLIC_WEBSITE_URL

STATUS_EMOJI = {"online": icons.ONLINE if hasattr(icons, "ONLINE") else icons.TICK,
    "idle": icons.IDLE, "dnd": icons.DND, "offline": icons.OFFLINE}
_locks: dict[int, asyncio.Lock] = {}
_pending: dict[int, asyncio.Task] = {}
_dirty: set[int] = set()
_page_state = OrderedDict()


def guild_lock(guild_id):
    return _locks.setdefault(int(guild_id), asyncio.Lock())


async def ensure_members(guild):
    expected = getattr(guild, "member_count", None)
    if expected is not None and len(guild.members) < expected:
        try:
            await asyncio.wait_for(guild.chunk(cache=True), timeout=20)
        except (asyncio.TimeoutError, discord.ClientException, discord.HTTPException) as error:
            raise ValueError("Die Mitgliederliste konnte nicht vollständig geladen werden. Bitte den Server Members Intent prüfen und erneut versuchen.") from error
        if len(guild.members) < (getattr(guild, "member_count", None) or expected):
            raise ValueError("Die Mitgliederliste ist noch unvollständig. Bitte später erneut versuchen.")


def text_value(value):
    return discord.utils.escape_mentions(discord.utils.escape_markdown(" ".join(str(value or "").split())))


def localized(value, language):
    if language != "en":
        return value
    return {"Unser Team": "Our team", "Leitungs-Ebene": "Leadership", "Chef-Ebene": "Management",
        "Nebenrollen": "Additional roles", "Gelöschte Rolle": "Deleted role"}.get(value, value)


def _members_of(guild, role):
    """Die Mitglieder einer Rolle -- so verlaesslich wie moeglich.

    `role.members` geht ueber den Zwischenspeicher. Ist der leer, wird
    ueber `guild.members` gesucht; das ist derselbe Speicher, aber der
    Umweg deckt Faelle ab, in denen discord.py die Rollenzuordnung noch
    nicht aufgebaut hat.
    """

    found = list(getattr(role, "members", []) or [])
    if found:
        return found

    out = []
    for member in getattr(guild, "members", []) or []:
        ids = {int(getattr(r, "id", 0)) for r in getattr(member, "roles", [])}
        if int(role.id) in ids:
            out.append(member)
    return out


def member_status(guild, member) -> str | None:
    """Das Status-Zeichen, oder None wenn es keine Aussage gibt."""

    raw = getattr(member, "status", None)
    if raw is None:
        return None

    # Ohne presences-Intent meldet discord.py fuer alle "offline".
    intents = getattr(getattr(guild, "_state", None), "intents", None)
    if intents is not None and not getattr(intents, "presences", False):
        return None

    return STATUS_EMOJI.get(str(getattr(raw, "value", raw)), None)


def collect(guild, groups: list[dict], want_status: bool = False) -> dict:
    """Wer steckt in welcher Gruppe.

    Gibt Rollen-ID (als Text) -> Liste von Mitgliedern. Jeder Eintrag
    hat `mention`, `name` und ggf. `status`.

    Bots werden ausgelassen: eine Teamliste zaehlt Menschen. Steht der
    Bot selbst in der Moderatorenrolle, gehoert er nicht in die
    Aufzaehlung.

    Sortiert wird nach dem Anzeigenamen, damit die Reihenfolge nicht
    davon abhaengt, in welcher Reihenfolge Discord die Mitglieder
    ausliefert -- sonst springt die Liste bei jeder Auffrischung
    durcheinander.
    """

    out: dict[str, list[dict]] = {}

    for group in groups:
        try:
            role_id = int(group["role_id"])
        except (TypeError, ValueError, KeyError):
            continue

        role = None
        for candidate in getattr(guild, "roles", []) or []:
            if int(getattr(candidate, "id", 0)) == role_id:
                role = candidate
                break

        if role is None:
            # Die Rolle wurde geloescht. Kein Fehler -- die Gruppe
            # bleibt leer und faellt (je nach Einstellung) heraus.
            out[str(role_id)] = []
            continue

        entries = []
        for member in _members_of(guild, role):
            if getattr(member, "bot", False):
                continue
            entry = {
                "mention": f"<@{int(member.id)}>",
                "name": getattr(member, "display_name", "") or "",
                "username": getattr(member, "name", "") or "",
                "nickname": member.nick or member.display_name,
                "id": str(int(member.id)),
            }
            if want_status:
                mark = member_status(guild, member)
                if mark:
                    entry["status"] = mark
            entries.append(entry)

        entries.sort(key=lambda item: item["name"].lower())
        out[str(role_id)] = entries

    return out


def role_names(guild, groups: list[dict]) -> dict[str, str]:
    """Rollen-ID -> Name, fuer Gruppen ohne eigene Beschriftung."""

    names: dict[str, str] = {}
    for role in getattr(guild, "roles", []) or []:
        names[str(int(role.id))] = role.name

    return {
        str(group["role_id"]): names.get(str(group["role_id"]), "Gelöschte Rolle")
        for group in groups
        if group.get("role_id")
    }


def fill_groups(guild, groups, config):
    keys = {item["id"] for item in config["sections"]}
    names = role_names(guild, groups)
    return [{**entry, "role_name": names.get(str(entry["role_id"]), "Gelöschte Rolle"),
        "section_key": entry.get("section_key") or (store.infer_section(names.get(str(entry["role_id"]), ""))
            if store.infer_section(names.get(str(entry["role_id"]), "")) in keys else config["sections"][0]["id"])} for entry in groups]


def build_document(guild, config, groups):
    groups = fill_groups(guild, groups, config)
    members = collect(guild, groups, want_status=bool(config.get("show_status")))
    language = config.get("language", "de")
    used = set()
    all_ids = [person["id"] for group in groups for person in members.get(str(group["role_id"]), [])]
    occurrence = Counter(all_ids)
    sections = []
    for section in config["sections"]:
        roles, section_ids = [], set()
        for group in groups:
            if group["section_key"] != section["id"]:
                continue
            people = members.get(str(group["role_id"]), [])
            if config.get("deduplicate"):
                people = [person for person in people if person["id"] not in used]
                used.update(person["id"] for person in people)
            if not people and not config.get("show_empty"):
                continue
            section_ids.update(person["id"] for person in people)
            role = guild.get_role(int(group["role_id"]))
            roles.append({**group, "members": people, "count": len(people), "exists": role is not None,
                "colour": f"#{role.colour.value:06x}" if role is not None and role.colour.value else "#99aab5"})
        if roles:
            sections.append({**section, "name": localized(section["name"], language), "roles": roles, "count": len(section_ids)})
    return {"title": localized(config.get("title", ""), language), "intro": config.get("intro", ""),
        "sections": sections, "total": len(set(all_ids)), "duplicates": [key for key, count in occurrence.items() if count > 1],
        "members": {person["id"]: person["name"] for people in members.values() for person in people},
        "roles": {str(entry["role_id"]): entry["role_name"] for entry in groups}}


def member_line(person, config):
    line = store.STYLES.get(config.get("style"), store.STYLES["tree"]).format(member=person["mention"])
    extra = []
    if config.get("show_nicknames", True) and person.get("nickname"):
        extra.append(person["nickname"])
    if config.get("show_usernames", True) and person.get("username") and person["username"] not in extra and person["username"] != person["name"]:
        extra.append(person["username"])
    if extra:
        line += " — " + " · ".join("`" + value.replace("`", "'").replace("\n", " ")[:80] + "`" for value in extra)
    if config.get("show_status") and person.get("status"):
        line += " " + person["status"]
    return line


def role_heading(role, config):
    head = (str(role.get("emoji", "")).strip() + " ").lstrip()
    label = role.get("label") or localized(role["role_name"], config.get("language"))
    if config.get("show_role_mentions", True) and role["exists"]:
        head += f"<@&{role['role_id']}>"
        if role.get("label"):
            head += " · **" + text_value(label) + "**"
    else:
        head += "**" + text_value(label) + "**"
    if config.get("show_role_counts"):
        head += f" — {role['count']}"
    return head


def build_pages(guild, config, groups, *, updated_at=None):
    document = build_document(guild, config, groups)
    pages = []
    de = config.get("language", "de") == "de"
    timestamp = int(time.time() if updated_at is None else updated_at)
    for section in document["sections"]:
        heading = f"### {section.get('emoji', '')} {text_value(section['name'])}".replace("###  ", "### ")
        if config.get("show_counts", True) and section.get("show_count", True):
            heading += f" — {section['count']} " + (("Mitglied" if section["count"] == 1 else "Mitglieder") if de else ("member" if section["count"] == 1 else "members"))
        prefix = []
        if not pages:
            if document["title"]:
                prefix.append("## " + document["title"])
            if document["intro"]:
                prefix.append(document["intro"])
        prefix.append(heading)
        current, size = list(prefix), sum(len(value) for value in prefix)
        for role in section["roles"]:
            role_head = role_heading(role, config)
            lines = [member_line(person, config) for person in role["members"]]
            if not lines:
                lines = ["╰ " + ("keine Mitglieder" if de else "no members")]
            chunks, chunk = [], role_head
            for line in lines:
                if len(chunk) + len(line) + 1 > 2400:
                    chunks.append(chunk)
                    chunk = role_head
                chunk += "\n" + line
            chunks.append(chunk)
            for chunk in chunks:
                # Each text plus its separator must fit the 40-component budget.
                if size + len(chunk) > 3200 or len(current) >= 17:
                    pages.append({"blocks": current, "section": section["id"]})
                    current, size = [heading + (" · Fortsetzung" if de else " · Continued")], len(heading) + 20
                current.append(chunk)
                size += len(chunk)
        pages.append({"blocks": current, "section": section["id"]})
    if not pages:
        pages = [{"blocks": ["## " + (document["title"] or ("Unser Team" if de else "Our team")),
            "Noch keine Teamrollen eingerichtet." if de else "No team roles configured yet."], "section": "empty"}]
    if config.get("show_footer", True):
        footer = config.get("footer", "").strip() or ("{server} · Teamliste · zuletzt aktualisiert {updated}" if de else "{server} · Team directory · updated {updated}")
        footer = footer.replace("{server}", text_value(guild.name)).replace("{updated}", f"<t:{timestamp}:R>")
        footer = "-# " + footer
        if sum(map(len, pages[-1]["blocks"])) + len(footer) > 3900:
            pages.append({"blocks": [footer], "section": "footer"})
        else:
            pages[-1]["blocks"].append(footer)
    if len(pages) > store.MAX_PAGES:
        raise ValueError("Die Teamliste benötigt mehr als 40 Nachrichten. Bitte weniger Rollen oder kürzere Texte verwenden.")
    if config.get("show_image", True):
        # The image belongs at the very bottom, once across all cards.
        source = config.get("image_source", "default")
        if source == "upload" and config.get("image_key"):
            pages[-1]["image_url"] = f"/api/bot/teamlist/{guild.id}/image/{config['image_key']}"
        elif source == "url":
            pages[-1]["image_url"] = config.get("image_url", "")
        elif source == "default":
            pages[-1]["image_url"] = (dashboard_url() or PUBLIC_WEBSITE_URL).rstrip("/") + "/banner_cloudtix_nur_wolken_weiss.gif"
    return document, pages


def build(guild, config, groups):
    _, pages = build_pages(guild, config, groups)
    return "\n\n".join("\n\n".join(page["blocks"]) for page in pages)


def make_view(page, config):
    view = discord.ui.LayoutView(timeout=None)
    raw = config.get("colour") or "#000000"
    box = discord.ui.Container(accent_colour=message_colors.discord_colour(message_colors.parse_colour(raw, 0)))
    for index, text in enumerate(page["blocks"]):
        if index:
            box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.TextDisplay(text))
    if page.get("image_url"):
        box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(media=page["image_url"])))
    view.add_item(box)
    return view


async def cleanup_messages(bot, guild, db, *, all_messages=False):
    warnings = []
    for ref in await store.message_refs(db, guild.id):
        if not all_messages and not ref["delete_pending"]:
            continue
        channel = guild.get_channel(ref["channel_id"])
        if channel is None:
            await store.forget_message(db, guild.id, ref["message_id"])
            continue
        try:
            message = await channel.fetch_message(ref["message_id"])
            if message.author.id != bot.user.id:
                warnings.append("Eine gespeicherte Nachricht gehört nicht diesem Bot und wurde nicht verändert.")
                continue
            await message.delete()
            await store.forget_message(db, guild.id, ref["message_id"])
        except discord.NotFound:
            await store.forget_message(db, guild.id, ref["message_id"])
        except discord.HTTPException:
            warnings.append("Eine alte Teamlisten-Nachricht konnte nicht entfernt werden. Bitte Kanalrechte prüfen.")
    return warnings


async def _write_page(channel, view, artwork=None, *, message=None):
    files, attachments = [], []
    if artwork:
        filename = f"teamlist-{artwork['digest'][:20]}.{artwork['extension']}"
        existing = next((item for item in getattr(message, "attachments", []) if item.filename == filename), None)
        if existing is not None:
            attachments = [existing]
        else:
            files = [discord.File(io.BytesIO(artwork["data"]), filename=filename)]
            attachments = files
    try:
        from utils.discord_updates import message_update
        async with message_update(channel.id):
            if message is not None:
                return await message.edit(content=None, embeds=[], attachments=attachments, view=view,
                    allowed_mentions=discord.AllowedMentions.none())
            return await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none(), **({"files": files} if files else {}))
    finally:
        for file in files:
            file.close()


def _wire_page(message):
    """Ignore mutable CDN signatures/edited timestamps; verify actual content."""
    if not hasattr(message, 'components') or not hasattr(message, 'embeds'):
        return None
    value = {'content': getattr(message, 'content', None) or '',
             'components': [item.to_dict() for item in message.components],
             'embeds': [item.to_dict() for item in message.embeds],
             'components_v2': bool(getattr(getattr(message, 'flags', None), 'components_v2', False)),
             'suppress_embeds': bool(getattr(getattr(message, 'flags', None), 'suppress_embeds', False)),
             'attachments': [(item.id, item.filename, getattr(item, 'size', None)) for item in getattr(message, 'attachments', ())]}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


async def publish(bot, guild, config, groups, db=None):
    if db is None:
        async with store.connection() as own_db:
            return await publish(bot, guild, config, groups, own_db)
    channel = guild.get_channel(int(config.get("channel_id") or 0))
    if not isinstance(channel, discord.TextChannel):
        return {"ok": False, "reason": "Bitte einen vorhandenen Textkanal auswählen."}
    if guild.me is None:
        return {"ok": False, "reason": "Der Bot ist noch nicht bereit. Bitte erneut versuchen."}
    perms = channel.permissions_for(guild.me)
    if not (perms.administrator or (perms.view_channel and perms.send_messages)):
        return {"ok": False, "reason": "Dem Bot fehlen Kanalzugriff oder Nachrichten senden."}
    await ensure_members(guild)
    _, pages = build_pages(guild, config, groups)
    # The display timestamp alone is not a reason to PATCH every team page.
    _, stable_pages = build_pages(guild, config, groups, updated_at=0)
    artwork = None
    if config.get("show_image") and config.get("image_source") == "upload":
        artwork = await store.get_image(db, guild.id, config.get("image_key", ""))
        if artwork is None:
            return {"ok": False, "reason": "Das hochgeladene Bild fehlt. Bitte erneut auswählen und speichern."}
        if not (perms.administrator or perms.attach_files):
            return {"ok": False, "reason": "Für eigene Bilder und GIFs benötigt der Bot Dateien anhängen."}
        pages[-1]["image_url"] = f"attachment://teamlist-{artwork['digest'][:20]}.{artwork['extension']}"
        stable_pages[-1]["image_url"] = pages[-1]["image_url"]
    references = [ref for ref in await store.message_refs(db, guild.id)
        if ref["channel_id"] == channel.id and not ref["delete_pending"]]
    keep = []
    try:
        for index, page in enumerate(pages):
            view = make_view(page, config)
            fingerprint = hashlib.sha256(json.dumps([stable_pages[index], config.get("colour")], sort_keys=True).encode()).hexdigest()
            page_artwork = artwork if index == len(pages) - 1 else None
            message = None
            if index < len(references):
                ref = references[index]
                try:
                    message = await channel.fetch_message(ref["message_id"])
                    if message.author.id != bot.user.id:
                        return {"ok": False, "reason": "Die gespeicherte Nachricht gehört nicht diesem Bot."}
                    previous = _page_state.get((channel.id, message.id))
                    actual = _wire_page(message)
                    verified = previous and len(previous) > 2 and previous[2] is not None
                    changed = verified and previous[2] != actual
                    due_unverified = previous and not verified and _clock() - previous[1] >= 900
                    if not previous or previous[0] != fingerprint or changed or due_unverified:
                        message = await _write_page(channel, view, page_artwork, message=message)
                except discord.NotFound:
                    await store.forget_message(db, guild.id, ref["message_id"])
                    message = None
            if message is None:
                message = await _write_page(channel, view, page_artwork)
            _page_state[(channel.id, message.id)] = (fingerprint, _clock(), _wire_page(message))
            view.stop()
            _page_state.move_to_end((channel.id, message.id))
            while len(_page_state) > 1024:
                _page_state.popitem(last=False)
            keep.append(message.id)
            await store.remember_message(db, guild.id, channel.id, message.id, index)
        await store.set_message(db, guild.id, channel.id, keep[0])
        await store.mark_surplus(db, guild.id, keep)
        warnings = await cleanup_messages(bot, guild, db)
        return {"ok": True, "reason": "", "message_id": str(keep[0]), "message_ids": list(map(str, keep)), "warnings": warnings}
    except discord.HTTPException:
        return {"ok": False, "reason": "Discord konnte die Teamliste nicht vollständig aktualisieren. Gespeicherte Nachrichten werden beim nächsten Versuch weiterverwendet."}


async def refresh_guild(bot, guild_id):
    from utils import guild_modules
    if not guild_modules.is_enabled(guild_id, "teamlist"):
        return {"ok": False, "reason": "Das Teamlisten-Modul ist deaktiviert."}
    async with guild_lock(guild_id):
        guild = bot.get_guild(int(guild_id))
        if guild is None:
            return {"ok": False, "reason": "Bot ist nicht auf dem Server."}
        async with store.connection() as db:
            config = await store.get_config(db, guild_id)
            if not config.get("enabled"):
                return {"ok": False, "reason": "Die Teamliste ist ausgeschaltet."}
            groups = await store.get_groups(db, guild_id)
            return await publish(bot, guild, config, groups, db)


def schedule(bot, guild_id):
    guild_id = int(guild_id)
    _dirty.add(guild_id)
    if guild_id in _pending and not _pending[guild_id].done():
        return
    async def later():
        try:
            while guild_id in _dirty:
                await asyncio.sleep(store.DEBOUNCE_SECONDS)
                _dirty.discard(guild_id)
                result = await refresh_guild(bot, guild_id)
                if not result.get("ok"):
                    print(f"[teamlist] {guild_id}: {result.get('reason', '')}")
        except asyncio.CancelledError:
            pass
        except Exception as error:
            print(f"[teamlist] Auffrischen {guild_id}: {type(error).__name__}")
        finally:
            if _pending.get(guild_id) is asyncio.current_task():
                _pending.pop(guild_id, None)
    _pending[guild_id] = asyncio.create_task(later())


def cancel_pending(guild_ids):
    for guild_id in guild_ids:
        _dirty.discard(guild_id)
        task = _pending.pop(guild_id, None)
        if task:
            task.cancel()
