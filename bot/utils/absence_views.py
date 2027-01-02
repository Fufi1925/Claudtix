"""Explicit EN/DE Components-v2 absence cards using our existing footer GIF."""
import asyncio
import discord
from utils import application_emojis, guild_locale
from utils.advertising_banner import FOOTER, ATTACHMENT_URL


REVISION = "absence-chat-v4-special"

ERRORS = {
    'special_pending':('Du hast bereits eine ausstehende Sonderabmeldung. Bitte warte auf die Entscheidung.','You already have a pending special-absence request. Please wait for the decision.'),
    'special_not_ready':('Die Freigabe für Sonderabmeldungen ist noch nicht vollständig eingerichtet. Bitte melde dich beim Team.','Special-absence approval setup is incomplete. Please contact the team.'),
    'special_permission':('Nur Mitglieder mit einer eingestellten Freigaberolle dürfen entscheiden.','Only members holding a configured reviewer role may decide.'),
    'special_self':('Du darfst deine eigene Sonderabmeldung nicht selbst genehmigen oder ablehnen.','You cannot approve or reject your own special-absence request.'),
    'special_decided':('Über diese Anfrage wurde bereits entschieden. Nutze den aktuellen Status.','This request has already been decided. Check the current status.'),
    'special_missing':('Diese Sonderabmeldung ist nicht verfügbar.','This special-absence request is unavailable.'),
    'special_reason_required':('Bitte gib einen Ablehnungsgrund an.','Please provide a rejection reason.'),
    'special_reviewers_required':('Für offene Sonderabmeldungen muss mindestens eine Freigaberolle erhalten bleiben.','Pending requests require at least one reviewer role.'),
    'special_invalid':('Bitte überprüfe die Angaben zur Sonderabmeldung.','Please check the special-absence details.'),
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


async def can_change_chat_log(gid):
    from utils.feature_gates import can_configure_premium_guild
    return await asyncio.to_thread(can_configure_premium_guild, gid)


async def banner_options(gid, config):
    premium = await can_change_chat_log(gid)
    # Every server may hide the banner, see utils/banner_policy.py.
    return {"banner_customizable": True, "banner_effective": bool(config["show_banner"]),
            "chat_log_customizable":premium,"chat_log_effective":premium and bool(config.get("log_in_chat",False))}


def tr(language, de, en):
    return de if language == "de" else en


def symbols():
    collection = application_emojis.load_collection()
    return {key: collection[name] for key, name in {"away":"neutral_calendar", "back":"neutral_check",
             "calendar":"neutral_calendar", "person":"neutral_member", "reason":"neutral_info", "clock":"neutral_clock", "info":"neutral_info", "dashboard":"neutral_website"}.items()}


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
        title = config.get("panel_title") or t("Abmeldung & Rückkehr", "Absence & return")
        intro = config.get("panel_text") or t("Eine Auszeit geplant? Hinterlege deine Abmeldung, damit dein Team Bescheid weiß. Sobald du zurück bist, meldest du dich mit einem Klick wieder verfügbar.", "Taking some time away? Record your absence so your team can plan ahead. When you return, mark yourself available again with one click.")
        box = discord.ui.Container(accent_colour=discord.Colour(0x737373))
        box.add_item(discord.ui.TextDisplay(f"## {icon['away']} {title}\n{intro}"))
        prompts = []
        if config["ask_reason"]: prompts.append(t("Grund angeben", "Provide a reason"))
        if config["ask_duration"]: prompts.append(t("Dauer angeben – z. B. 2d oder 3 Stunden", "Provide a duration — e.g. 2d or 3 hours"))
        else: prompts.append(t("Ohne feste Dauer – bis du wieder da bist", "No fixed duration — until you return"))
        if config.get("absent_role_id"):prompts.append(t("Abwesenheitsrolle bis zur Rückkehr", "Absence role until you return"))
        if config.get('special_approval_enabled'):prompts.append(t(f"Ab {config['special_threshold_days']} Tagen: Freigabe als Sonderabmeldung",f"From {config['special_threshold_days']} days: special-absence approval required"))
        box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.TextDisplay(f"### {icon['info']} "+t("Deine Abmeldung","Your absence")+"\n"+"\n".join(f"• {item}" for item in prompts)))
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
        if config.get("log_in_chat",False):
            disclosure=t("-# Chat-Log aktiv: Mitglied, Grund und Dauer werden in diesem Kanal veröffentlicht. Du erhältst zusätzlich eine DM.", "-# Chat log enabled: member, reason and duration are posted in this channel. You also receive a DM.")
        else:
            disclosure=t("-# Bestätigung per DM · Gründe sehen nur du und Server-Verwalter im Dashboard.", "-# Confirmation by DM · reasons are visible only to you and server managers in the dashboard.")
        if config.get('special_approval_enabled'):
            disclosure=t('-# Sonderanfragen mit Grund und Dauer werden dem Freigabeteam gezeigt. Status per DM.','-# Special requests, reasons and duration are shown to the approval team. Status sent by DM.')
        box.add_item(discord.ui.TextDisplay(disclosure))
        if banner:
            box.add_item(discord.ui.Separator())
            box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(ATTACHMENT_URL)))
        self.add_item(box)


def timing(row,language):
    t=lambda de,en:tr(language,de,en)
    icon=symbols()
    lines=[f"{icon['clock']} **{t('Beginn','Started')}:** <t:{int(row['started_at'])}:f>"]
    if row.get('ends_at'):
        seconds=max(0,int(round(row['ends_at']-row['started_at'])))
        days,remainder=divmod(seconds,86400);hours,remainder=divmod(remainder,3600);minutes=remainder//60
        duration=' '.join(f"{n}{unit}" for n,unit in [(days,'d'),(hours,'h'),(minutes,'min')] if n)
        lines.extend([f"{icon['calendar']} **{t('Dauer','Duration')}:** {duration}",
            f"{icon['back']} **{t('Geplante Rückkehr','Planned return')}:** <t:{int(row['ends_at'])}:f> · <t:{int(row['ends_at'])}:R>"])
    else:
        lines.append(f"{icon['calendar']} **{t('Dauer','Duration')}:** "+t('Bis zur Rückmeldung','Until marked back'))
    return '\n'.join(lines)


def reason_text(row,language):
    icon=symbols()
    reason=discord.utils.escape_mentions(discord.utils.escape_markdown(row.get('reason','')))
    if not reason:return ''
    return f"### {icon['reason']} {tr(language,'Grund','Reason')}\n"+'\n'.join('> '+line for line in reason.splitlines())


def confirmation(row, guild_name, language, event="started", *, role_pending=False):
    icon=symbols();t=lambda de,en:tr(language,de,en)
    titles={"started":t("Du bist abgemeldet","You are marked absent"),
        "returned":t("Willkommen zurück","Welcome back"),
        "expired":t("Deine Abmeldung ist abgelaufen","Your absence has ended")}
    if row.get('is_special'):titles={key:t('Sonderabmeldung · ','Special absence · ')+value for key,value in titles.items()}
    descriptions={"started":t("Deine Auszeit ist eingetragen. Dein Team kann deine Verfügbarkeit im Dashboard sehen.","Your time away is recorded. Your team can check your availability in the dashboard."),
        "returned":t("Schön, dass du wieder da bist. Deine Abmeldung ist beendet.","Good to have you back. Your absence is now closed."),
        "expired":t("Der eingetragene Zeitraum ist vorbei. Du wirst nicht mehr als abgemeldet geführt.","Your scheduled time away is over. You are no longer listed as absent.")}
    name=discord.utils.escape_mentions(discord.utils.escape_markdown(guild_name))
    box=discord.ui.Container(accent_colour=discord.Colour(0x737373))
    box.add_item(discord.ui.TextDisplay(f"## {icon['away'] if event=='started' else icon['back']} {titles[event]}\n{descriptions[event]}"))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay(f"{icon['dashboard']} **Server:** {name}\n"+timing(row,language)))
    if event!='started' and row.get('ended_at'):
        box.add_item(discord.ui.TextDisplay(f"{icon['clock']} **{t('Beendet am','Ended at')}:** <t:{int(row['ended_at'])}:f>"))
    if reason:=reason_text(row,language):box.add_item(discord.ui.TextDisplay(reason))
    if event=='started':box.add_item(discord.ui.TextDisplay(t("-# Früher zurück? Nutze „Wieder da“ am Abmeldepanel.","-# Back early? Use “I'm back” on the absence panel.")))
    if role_pending:box.add_item(discord.ui.TextDisplay(t("-# Die Rollenaktualisierung wartet noch und wird automatisch erneut versucht.","-# The role update is pending and will be retried automatically.")))
    return finish(box)


def chat_log(row,language):
    icon=symbols();t=lambda de,en:tr(language,de,en)
    name=discord.utils.escape_mentions(discord.utils.escape_markdown(row.get('user_name','')))
    box=discord.ui.Container(accent_colour=discord.Colour(0x737373))
    title=t('Sonderabmeldung genehmigt','Special absence approved') if row.get('is_special') else t('Abmeldung erfasst','Absence recorded')
    box.add_item(discord.ui.TextDisplay(f"## {icon['away']} {title}"))
    box.add_item(discord.ui.TextDisplay(f"{icon['person']} **{t('Mitglied','Member')}:** <@{row['user_id']}>"+(f" · {name}" if name else '')))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay(timing(row,language)))
    if reason:=reason_text(row,language):box.add_item(discord.ui.TextDisplay(reason))
    box.add_item(discord.ui.TextDisplay(t("-# Rückmeldung jederzeit über das Abmeldepanel möglich.","-# Mark yourself back at any time using the absence panel.")))
    return finish(box)


def notice(text):
    return finish(discord.ui.Container(discord.ui.TextDisplay(text), accent_colour=discord.Colour(0x737373)))
