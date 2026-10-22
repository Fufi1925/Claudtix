"""Explicit EN/DE Components-v2 absence cards using our existing footer GIF."""
import asyncio
from pathlib import Path
import discord
from utils import application_emojis, guild_locale

FOOTER = Path(__file__).resolve().parents[1] / "assets/support-footer.gif"


ERRORS = {
    "disabled": ("Das Abmeldesystem ist deaktiviert.", "The absence system is disabled."),
    "old_panel": ("Bitte verwende das aktuelle Abmeldepanel auf diesem Server.", "Please use the current absence panel in this server."),
    "reason_required": ("Bitte gib einen Grund an. Öffne das Formular gegebenenfalls erneut.", "Please provide a reason. Reopen the form if needed."),
    "reason_length": ("Der Grund darf höchstens 1000 Zeichen enthalten.", "The reason may contain at most 1000 characters."),
    "invalid_duration": ("Gib eine Dauer zwischen einer Minute und 365 Tagen an, z. B. 2d, 3 Stunden oder 1w 2d.", "Enter a duration between one minute and 365 days, e.g. 2d, 3 hours or 1w 2d."),
    "already_absent": ("Du bist bereits abgemeldet. Nutze „Wieder da“, um deine Abmeldung zu beenden.", "You are already absent. Use “I'm back” to end your absence."),
    "not_active": ("Es gibt keine aktive Abmeldung mehr.", "There is no active absence."),
    "rate_limit": ("Du kannst dich höchstens zehnmal pro Stunde abmelden.", "You can start at most ten absences per hour."),
    "publishing": ("Das Panel wird bereits gesendet. Bitte warte kurz.", "The panel is already being published. Please wait."),
    "channel": ("Der Panel-Kanal fehlt oder ist nicht erreichbar.", "The panel channel is missing or unavailable."),
}


def error_text(gid, error):
    return tr(guild_locale.language(gid), *ERRORS.get(str(error), ("Das Abmeldesystem ist gerade nicht erreichbar. Bitte versuche es erneut.", "The absence system is temporarily unavailable. Please try again.")))


async def can_hide_banner(gid):
    from utils.feature_gates import can_configure_premium_guild
    return await asyncio.to_thread(can_configure_premium_guild, gid)


async def banner_options(gid, config):
    premium = await can_hide_banner(gid)
    return {"banner_customizable": premium, "banner_effective": bool(config["show_banner"]) or not premium}


def tr(language, de, en):
    return de if language == "de" else en


def symbols():
    collection = application_emojis.load_collection()
    return {key: collection[name] for key, name in {"away":"neutral_timeout", "back":"neutral_check",
             "clock":"neutral_clock", "info":"neutral_info", "dashboard":"neutral_website"}.items()}


def finish(box):
    view = discord.ui.LayoutView(timeout=None)
    view._university_dm_custom_copy = True
    view._university_dm_branded = True
    view.add_item(box)
    return view


class AbsencePanel(discord.ui.LayoutView):
    def __init__(self, cog, config, language="en", *, banner=True, moved=False):
        super().__init__(timeout=None)
        self._university_dm_custom_copy = True
        self._university_dm_branded = True
        icon = symbols()
        t = lambda de, en: tr(language, de, en)
        title = config.get("panel_title") or t("Abmeldung", "Absence")
        intro = config.get("panel_text") or t("Du bist für eine Weile nicht da? Melde dich hier ab. Mit „Wieder da“ kannst du deine Abmeldung jederzeit beenden.", "Away for a while? Mark yourself absent here. Use “I'm back” to end your absence at any time.")
        box = discord.ui.Container(accent_colour=discord.Colour(0x737373))
        box.add_item(discord.ui.TextDisplay(f"## {icon['away']} {title}\n{intro}"))
        prompts = []
        if config["ask_reason"]: prompts.append(t("Grund angeben", "Provide a reason"))
        if config["ask_duration"]: prompts.append(t("Dauer angeben – z. B. 2d oder 3 Stunden", "Provide a duration — e.g. 2d or 3 hours"))
        else: prompts.append(t("Ohne feste Dauer – bis du wieder da bist", "No fixed duration — until you return"))
        box.add_item(discord.ui.TextDisplay("\n".join(f"• {item}" for item in prompts)))
        if moved or not config["enabled"]:
            box.add_item(discord.ui.TextDisplay(t("Neue Abmeldungen sind hier derzeit deaktiviert.", "New absences are currently disabled here.")))
        row = discord.ui.ActionRow()
        away = discord.ui.Button(label=t("Abmelden", "Mark absent"), emoji=icon["away"], custom_id="cloudtix:absence:start:v1", disabled=moved or not config["enabled"])
        back = discord.ui.Button(label=t("Wieder da", "I'm back"), emoji=icon["back"], custom_id="cloudtix:absence:back:v1", disabled=moved)
        async def start(interaction):
            await cog.panel_action(interaction, "start")
        async def returned(interaction):
            await cog.panel_action(interaction, "back")
        away.callback, back.callback = start, returned
        row.add_item(away); row.add_item(back); box.add_item(row)
        box.add_item(discord.ui.TextDisplay(t("-# Deine Bestätigung und dein Grund werden dir privat per DM gesendet. Server-Verwalter können die Abmeldung im Dashboard sehen.", "-# Your confirmation and reason are sent privately by DM. Server managers can view your absence in the dashboard.")))
        if banner:
            box.add_item(discord.ui.Separator())
            box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem("attachment://support-footer.gif")))
        self.add_item(box)


def confirmation(row, guild_name, language, event="started"):
    icon = symbols()
    t = lambda de, en: tr(language, de, en)
    titles = {"started":t("Du bist abgemeldet", "You are marked absent"),
              "returned":t("Willkommen zurück", "Welcome back"),
              "expired":t("Deine Abmeldung ist abgelaufen", "Your absence has ended")}
    name = discord.utils.escape_mentions(discord.utils.escape_markdown(guild_name))
    lines = [f"## {icon['away'] if event == 'started' else icon['back']} {titles[event]}", f"**Server:** {name}",
             f"**{t('Abgemeldet seit','Absent since')}:** <t:{int(row['started_at'])}:f>"]
    if row["ends_at"]:
        lines.append(f"**{t('Geplante Rückkehr','Planned return')}:** <t:{int(row['ends_at'])}:f> · <t:{int(row['ends_at'])}:R>")
    else:
        lines.append(t("**Dauer:** Bis zu deiner Rückmeldung.", "**Duration:** Until you mark yourself back."))
    if event != "started" and row.get("ended_at"):
        lines.append(f"**{t('Beendet am','Ended at')}:** <t:{int(row['ended_at'])}:f>")
    if row["reason"]:
        reason = discord.utils.escape_mentions(discord.utils.escape_markdown(row["reason"]))
        lines.extend([f"**{t('Grund','Reason')}:**", "\n".join("> " + line for line in reason.splitlines())])
    if event == "started":
        lines.append(t("Melde dich über „Wieder da“ am Abmeldepanel zurück, wenn du früher zurückkommst.", "Use “I'm back” on the absence panel if you return early."))
    box = discord.ui.Container(discord.ui.TextDisplay("\n".join(lines)), accent_colour=discord.Colour(0x737373))
    return finish(box)


def notice(text):
    return finish(discord.ui.Container(discord.ui.TextDisplay(text), accent_colour=discord.Colour(0x737373)))
