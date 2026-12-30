"""Discord-Karten der Beta Ticket-KI. Alle Knoepfe tragen feste Kennungen, damit
sie nach einem Neustart weiter funktionieren; der Cog wertet sie aus."""
from __future__ import annotations

import io
import json

import discord

from utils import support_ai_language as language
from utils.application_emojis import load_collection
from utils.ticket_cards import GRAY, container, safe

MARK = 7301  # Kennzeichnet Antworten der KI im Kanalverlauf.
SEVERITY = {"critical": "Kritisch", "high": "Wichtig", "medium": "Hinweis", "low": "Info"}


def icon(key: str, fallback: str) -> str:
    return load_collection().get("mono_" + key) or fallback


def button(key: str, label: str, emoji: str = "", fallback: str = "", style=discord.ButtonStyle.secondary) -> discord.ui.Button:
    code = icon(emoji, fallback) if emoji else None
    return discord.ui.Button(label=label[:80], custom_id=f"sai_{key}", emoji=code or None, style=style)


def controls(code: str, *names: str) -> list[discord.ui.Button]:
    made = {
        "yes": lambda: button("yes", language.say(code, "solved"), "done", "✅"),
        "no": lambda: button("no", language.say(code, "more"), "reply", "💬"),
        "team": lambda: button("team", language.say(code, "team"), "call_staff", "🙋"),
        "server": lambda: button("server", language.say(code, "server"), "server", "🖥️"),
        "resume": lambda: button("resume", language.say(code, "more"), "reply", "💬"),
        "info": lambda: button("info", "Support-Informationen" if code == "de" else "Support information", "info", "ℹ️"),
    }
    return [made[name]() for name in names]


def card(text: str, code: str, *, buttons=(), images: list[tuple[str, bytes, str]] = (), footer: str = "", marked: bool = True) -> tuple[discord.ui.LayoutView, list[discord.File]]:
    items = [discord.ui.TextDisplay(text[:3500], id=MARK if marked else None)]
    files = []
    if images:
        files = [discord.File(io.BytesIO(data), filename=name, description=title[:200]) for name, data, title in images]
        items.append(discord.ui.MediaGallery(*[discord.MediaGalleryItem(f"attachment://{name}", description=title[:200]) for name, _, title in images]))
    if footer:
        items.append(discord.ui.TextDisplay("-# " + footer[:500]))
    view = discord.ui.LayoutView(timeout=None)
    box = container(*items, accent_color=GRAY)
    view.add_item(box)
    row = [item for item in buttons if item]
    if row:
        box.add_item(discord.ui.ActionRow(*row[:5]))
    view._university_dm_custom_copy = True
    return view, files


def rating_row() -> list[discord.ui.Button]:
    return [discord.ui.Button(label=str(number), custom_id=f"sai_rate_{number}", emoji=icon("star", "⭐") or None, style=discord.ButtonStyle.secondary) for number in range(1, 6)]


def server_menu(code: str, servers: list[dict], chosen: str) -> discord.ui.LayoutView:
    select = discord.ui.Select(custom_id="sai_pick", placeholder=language.say(code, "server")[:150], options=[
        discord.SelectOption(label=item["name"][:100] or item["id"], value=item["id"], description=item["authority_label"][:100], default=item["id"] == chosen) for item in servers[:25]])
    view = discord.ui.LayoutView(timeout=300)
    view.add_item(container(discord.ui.TextDisplay("**" + language.say(code, "server") + "**"), discord.ui.ActionRow(select), accent_color=GRAY))
    view._university_dm_custom_copy = True
    return view


def when(value: int) -> str:
    return f"<t:{value}:D> (<t:{value}:R>)" if value else "unbekannt"


def support_information(snapshot: dict, ticket: dict | None) -> discord.ui.LayoutView:
    """Interne Karte fuer das Team, hoechstens 4000 Zeichen."""
    user, server, parts = snapshot["user"], snapshot.get("server"), []
    name = safe(user["name"] or "unbekannt")
    parts.append(f"## {icon('info', 'ℹ️')} Support-Informationen\n**{name}** · `{user['id']}`\nKonto seit {when(user['created_at'])}\nAuf diesem Server seit {when(user['joined_at'])}")
    rows = [f"{'▸ ' if item['id'] == snapshot['server_id'] else ''}**{safe(item['name'])[:60]}** · {item['authority_label']} · `{item['id']}`" for item in snapshot["servers"][:8]]
    more = len(snapshot["servers"]) - 8
    parts.append("### Verwaltbare Server mit CloudTIX\n" + ("\n".join(rows) + (f"\n… und {more} weitere" if more > 0 else "") if rows else "Keine gefunden."))
    if server:
        own = next((item for item in snapshot["servers"] if item["id"] == server["id"]), {})
        off = [item["name"] for item in server["modules"] if not item["enabled"]]
        active = [item["name"] for item in server["modules"] if item["enabled"] and item["configured"]]
        parts.append(f"### Betroffener Server: {safe(server['name'])[:60]}\n"
                     f"Rechte der Person: {', '.join(own.get('permissions', [])[:8]) or 'keine Verwaltungsrechte'}\n"
                     f"CloudTIX: {'bereit' if server['bot_ready'] else 'startet gerade'} · {'Administrator' if server['bot_administrator'] else 'ohne Administrator'} · Premium {'aktiv' if server['premium'] else 'nicht aktiv'}\n"
                     f"Eingerichtet: {safe(', '.join(active[:14])) or 'nichts'}\nAusgeschaltet: {safe(', '.join(off[:10])) or 'nichts'}")
        causes = [f"- **{SEVERITY.get(item['severity'], 'Info')} · {safe(item['area'])[:60]}:** {safe(item['problem'])[:170]}" for item in server["causes"][:6]]
        parts.append("### Mögliche Ursachen\n" + ("\n".join(causes) if causes else "Keine Auffälligkeit gefunden."))
    elif len(snapshot["servers"]) > 1:
        parts.append("Die Person hat noch keinen betroffenen Server ausgewählt.")
    if ticket:
        report = json.loads(ticket.get("escalation") or "{}")
        if report:
            tried = "\n".join(f"- {safe(item)[:120]}" for item in report.get("tried", [])[:3])
            parts.append(f"### Zusammenfassung der KI\n**Grund:** {safe(report.get('reason_label', ''))}\n**Problem:** {safe(report.get('problem', ''))[:300]}" + (f"\n**Vermutete Ursache:** {safe(report['cause'])[:200]}" if report.get("cause") else "") + (f"\n**Schon versucht:**\n{tried}" if tried else ""))
        elif ticket.get("summary"):
            parts.append("### Zusammenfassung der KI\n" + safe(ticket["summary"])[:500])
    parts.append(f"-# Stand <t:{snapshot['collected_at']}:R> · Nur für das Team")
    view = discord.ui.LayoutView(timeout=None)
    box, used = container(accent_color=GRAY), 0
    for part in parts:
        if used + len(part) > 3800:
            break
        if used and not part.startswith("-#"):
            box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.TextDisplay(part))
        used += len(part)
    box.add_item(discord.ui.ActionRow(button("refresh", "Aktualisieren", "refresh", "🔄")))
    view.add_item(box)
    view._university_dm_custom_copy = True
    return view


def report_card(report: dict, channel, user: dict) -> discord.ui.LayoutView:
    """Uebergabe fuer den internen Kanal."""
    lines = [f"## {icon('call_staff', '🙋')} Ticket braucht das Team", f"{channel.mention} · **{safe(user.get('name') or '')}** · `{user.get('id', '')}`", f"**Grund:** {safe(report['reason_label'])}", f"**Problem:** {safe(report['problem']) or 'siehe Ticket'}"]
    for key, title in (("cause", "Mögliche Ursache"), ("outcome", "Stand")):
        if report.get(key):
            lines.append(f"**{title}:** {safe(report[key])}")
    for key, title in (("tried", "Schon vorgeschlagen"), ("errors", "Fehlermeldungen"), ("screenshots", "Screenshots")):
        if report.get(key):
            lines.append(f"**{title}:**\n" + "\n".join(f"- {item if key == 'screenshots' else safe(item)}" for item in report[key][:5]))
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(container(discord.ui.TextDisplay("\n".join(lines)[:3800]), discord.ui.ActionRow(discord.ui.Button(label="Zum Ticket", url=channel.jump_url)), accent_color=GRAY))
    view._university_dm_custom_copy = True
    return view


def message_text(message) -> tuple[str, bool]:
    """Sichtbarer Text einer Nachricht und ob sie von der KI stammt."""
    if message.content:
        return message.content, False
    texts, marked = [], False

    def walk(items):
        nonlocal marked
        for item in items or ():
            content = getattr(item, "content", None)
            if isinstance(content, str):
                if getattr(item, "id", None) == MARK:
                    marked = True
                    texts.insert(0, content)
                elif not content.startswith("-# "):
                    texts.append(content)
            walk(getattr(item, "children", None) or getattr(item, "components", None))
    walk(getattr(message, "components", None))
    return "\n".join(texts), marked
