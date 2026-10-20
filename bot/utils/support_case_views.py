"""Photo-style Components V2 support cards with stable component IDs."""
import json
from pathlib import Path

import discord

from utils import dm_preferences, emoji, guild_locale
from utils.panels import container
from utils import support_cases as cases

FOOTER = Path(__file__).resolve().parent.parent / "assets" / "support-footer.gif"
CASE_BUTTON_PATTERN = r"cloudtix:sc:(S-[A-F0-9]{10}):(claim|close|transfer|comment|review|rate[1-5])"


def case_language(case):
    return guild_locale.language(case.get("guild_id"))


def tr(language, de, en):
    return de if language == "de" else en


def button(case, action, label, icon, disabled=False):
    return discord.ui.Button(label=label, emoji=icon, style=discord.ButtonStyle.secondary,
                             custom_id=f"cloudtix:sc:{case['id']}:{action}", disabled=disabled)


def finish(box, *, show_banner=True):
    if show_banner:
        box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem("attachment://support-footer.gif")))
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(box)
    view._university_dm_custom_copy = True
    view._university_dm_branded = True
    return view


def case_view(case, role_id=None, *, show_banner=True):
    lang = case_language(case)
    def text(de, en):
        return tr(lang, de, en)
    uid, sid = case["user_id"], case["supporter_id"]
    state = case["status"]
    titles = {
        "waiting": (emoji.ICONS_PLUS, text("Ein neuer Supportfall", "A new support case")),
        "active": (emoji.ICONS_MUSIC, text("Supportfall in Bearbeitung", "Support case in progress")),
        "closed": (emoji.TICK, text("Supportfall beendet", "Support case completed")),
        "cancelled": (emoji.CROSS_ALT, text("Supportfall abgebrochen", "Support case cancelled")),
    }
    icon, title = titles[state]
    intro = {
        "waiting": text(f"<@{uid}> braucht Hilfe!", f"<@{uid}> needs help!"),
        "active": text(f"<@{uid}> wird von <@{sid}> supportet!", f"<@{uid}> is being helped by <@{sid}>!"),
        "closed": text(f"<@{uid}> wurde von <@{sid}> supportet!", f"<@{uid}> was helped by <@{sid}>!"),
        "cancelled": text(f"<@{uid}> braucht keine Hilfe mehr!", f"<@{uid}> no longer needs help!"),
    }[state]
    box = container(accent_color=0x000000)
    if state == "waiting":
        if case.get("notification_ready"):
            users = json.loads(case.get("notify_users") or "[]")
            mentions = " ".join(f"<@{uid}>" for uid in users)
            if case.get("notify_role_id"):
                mentions = f"<@&{case['notify_role_id']}>"
        else:
            mentions = f"<@&{role_id}>" if role_id else ""
        if mentions:
            box.add_item(discord.ui.TextDisplay(mentions))
    name = discord.utils.escape_mentions(discord.utils.escape_markdown(case.get("room_name") or "Support"))
    box.add_item(discord.ui.TextDisplay(f"### {emoji.HOME} {name}\n## {icon} {title}"))
    box.add_item(discord.ui.TextDisplay(intro))
    detail = [f"• {emoji.INFO} **CaseID:** `#{case['id']}`",
              f"• {emoji.TIMER} **{text('Erstellt am', 'Created at')}:** <t:{int(case['created_at'])}:f>",
              f"• {emoji.MENTION} **{text('Nutzer', 'User')}:** <@{uid}> · [{text('Profil', 'Profile')}](https://discord.com/users/{uid})"]
    if case.get("topic_name"):
        topic = discord.utils.escape_mentions(discord.utils.escape_markdown(case["topic_name"]))
        detail.append(f"• {emoji.INFO} **{text('Fachgebiet', 'Specialty')}:** {topic}")
    if sid:
        detail.append(f"• {emoji.MANAGER} **{text('Supporter', 'Supporter')}:** <@{sid}>")
    if state == "active":
        detail.append(f"• {emoji.CHANNEL} **{text('Kanal', 'Channel')}:** <#{case['voice_channel_id']}>")
    if state == "closed":
        seconds = max(0, int(case["ended_at"] - (case["started_at"] or case["created_at"])))
        detail.append(f"• {emoji.TIMER} **{text('Dauer', 'Duration')}:** {seconds // 60}m {seconds % 60}s")
    if case.get("rating"):
        detail.append(f"• {emoji.STAR} **{text('Bewertung', 'Rating')}:** {case['rating']} / 5")
    box.add_item(discord.ui.TextDisplay("\n".join(detail)))
    notes = cases.comments(case)
    if notes and state != "waiting":
        lines = []
        for note in notes[-3:]:
            escaped = discord.utils.escape_mentions(discord.utils.escape_markdown(note["text"]))
            # Escaping can double the length. Bound displayed text for Discord's 4,000-character limit.
            visible = escaped if len(escaped) <= 500 else escaped[:499].rstrip("\\") + "…"
            lines.append(f"> <@{note['author']}>: {visible}")
        box.add_item(discord.ui.TextDisplay(f"**{emoji.MESSAGE} {text('Kommentare', 'Comments')}**\n" + "\n".join(lines)))
    box.add_item(discord.ui.Separator())
    if not sid:
        box.add_item(discord.ui.ActionRow(button(case, "claim", text("Übernehmen", "Take case"), emoji.TICK, state != "waiting")))
    else:
        box.add_item(discord.ui.ActionRow(
            button(case, "close", text("Schließen", "Close"), emoji.CROSS_ALT, state != "active"),
            button(case, "transfer", text("Übertragen", "Transfer"), emoji.FORWARD, state != "active")))
        box.add_item(discord.ui.ActionRow(button(case, "comment", text("Kommentar hinzufügen", "Add comment"), emoji.MESSAGE)))
    if case.get("notes_thread_id"):
        box.add_item(discord.ui.ActionRow(discord.ui.Button(
            label=text("Support-Notizen", "Support notes"), emoji=emoji.MESSAGE,
            style=discord.ButtonStyle.link,
            url=f"https://discord.com/channels/{case['guild_id']}/{case['notes_thread_id']}")))
    view = finish(box, show_banner=show_banner)
    view._cloudtix_guild_id = case.get("guild_id")
    return view


def rating_view(case, *, show_banner=True):
    lang = case_language(case)
    def text(de, en):
        return tr(lang, de, en)
    score = case.get("rating")
    title = text("Danke für deine Bewertung!", "Thank you for your rating!") if score else text("Wie war dein Support?", "How was your support?")
    box = container(discord.ui.TextDisplay(f"### {emoji.HOME} Support\n## {emoji.STAR} {title}"),
                    discord.ui.TextDisplay(text("Dein Supportfall ist abgeschlossen.", "Your support case has been completed.") +
                        f"\n> **CaseID:** `#{case['id']}`\n> {emoji.MANAGER} <@{case['supporter_id']}>") , accent_color=0x000000)
    if score:
        box.add_item(discord.ui.TextDisplay(f"{emoji.STAR} **{score} / 5**"))
    if case.get("review"):
        box.add_item(discord.ui.TextDisplay("> " + discord.utils.escape_mentions(discord.utils.escape_markdown(case["review"]))))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.ActionRow(*[button(case, f"rate{n}", str(n), emoji.STAR, score == n) for n in range(1, 6)]))
    box.add_item(discord.ui.ActionRow(button(case, "review", text("Feedback schreiben", "Write feedback"), emoji.MESSAGE)))
    view = finish(box, show_banner=show_banner)
    view._cloudtix_guild_id = case.get("guild_id")
    return view


def response_view(language, de, en, *, error=False, footer=False):
    icon = emoji.CROSS_ALT if error else emoji.TICK
    title, _, body = tr(language, de, en).partition("\n")
    box = container(discord.ui.TextDisplay(f"## {icon} {title}"), accent_color=0xE74C3C if error else 0x000000)
    if body:
        box.add_item(discord.ui.TextDisplay(body))
    if footer:
        return finish(box)
    view = discord.ui.LayoutView(timeout=None)
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay("-# CloudTIX · Support"))
    view.add_item(box)
    return view
