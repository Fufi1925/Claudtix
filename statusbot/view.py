# ╔══════════════════════════════════════════════════════════════════╗
# ║   The live status message                                        ║
# ╚══════════════════════════════════════════════════════════════════╝

"""Live CloudTIX statistics in one Components-V2 card; history remains separate."""

from __future__ import annotations

import time

import emojis
from discord import SeparatorSpacing, MediaGalleryItem
from discord.ui import (
    ActionRow,
    Button,
    Container,
    LayoutView,
    Separator,
    TextDisplay,
    MediaGallery,
    Modal,
    TextInput,
)

GREEN = 0x3BA55D
AMBER = 0xFAA61A
RED = 0xED4245
GREY = 0x4F545C

# The footer line. Not the bot's brand name: this is the watcher's own
# name, and it is the only thing down there besides the timestamp.
FOOTER_NAME = "CloudTIX Status System"

# Marks for the checklist. `None` means "not measured" and gets a
# hollow one, never a red one: red says we looked and it was broken,
# hollow says we did not look.
#
# Read through the emoji module rather than hard-coded, so the custom
# set is used when this application owns it and the plain characters
# when it does not. Called per draw, not captured once: the check that
# decides which to use finishes after this module is imported.


def _rule(large: bool = False) -> Separator:
    """A divider. The large one separates bots, the small one rows."""
    return Separator(
        visible=True,
        spacing=SeparatorSpacing.large if large else SeparatorSpacing.small,
    )


def _ago(since: float) -> str:
    """How long the current state has held, in words."""
    seconds = max(0, int(time.time() - since))
    if seconds < 60:
        return f"{seconds} Sekunden"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes} Minute{'n' if minutes != 1 else ''}"
    hours = minutes // 60
    if hours < 24:
        return f"{hours} Stunde{'n' if hours != 1 else ''}"
    days = hours // 24
    return f"{days} Tag{'e' if days != 1 else ''}"


def _uptime_line(uptime: dict) -> str:
    """
    The history line: how much of the window was up, and the last
    outage.

    "Up" counts starting as well as online -- a bot that is booting is
    not broken, and counting deploys as downtime would make every
    update look like an incident.
    """
    percent = uptime["percent"]
    days = uptime["days"]

    # A partial record is still worth showing, but must not be
    # presented as covering the whole window.
    span = (
        f"{days} Tagen"
        if uptime.get("complete")
        else f"{_ago(time.time() - uptime['measured_seconds'])}"
    )

    line = f"-# {emojis.markup('uptime')} {percent:.2f} % erreichbar in {span}"

    if uptime.get("outage_count"):
        ended = uptime.get("last_outage_end")
        if ended:
            line += (
                f" · letzte Störung <t:{int(ended)}:R>"
                f" ({_ago(time.time() - uptime['last_outage_seconds'])} lang)"
            )
    else:
        line += " · keine Störung"

    return line


def _number(value):
    if value is None:
        return "Nicht verfügbar"
    return f"{value:,.0f}".replace(",", ".")


def _stat(role, label, value):
    return f"{emojis.markup(role)} {label}: **{_number(value)}**"


class LookupModal(Modal, title="CloudTIX · Server Lookup"):
    def __init__(self, callback, banner):
        super().__init__(timeout=180)
        import discord
        self.lookup = callback
        self.banner = banner
        self.server_id = TextInput(label="Discord-Server-ID", placeholder="Zum Beispiel 1530378233579704370", min_length=17, max_length=20)
        self.add_item(self.server_id)

    async def on_submit(self, interaction):
        import discord
        import re
        value = self.server_id.value.strip()
        if not re.fullmatch(r"[1-9][0-9]{16,19}", value) or int(value) > 2**63 - 1:
            await interaction.response.send_message("Bitte gib eine gültige Discord-Server-ID ein.", ephemeral=True)
            return
        await interaction.response.defer(ephemeral=True)
        try:
            data = await self.lookup(int(value), interaction.user.id)
        except Exception as error:
            await interaction.followup.send(str(error)[:350] or "Der Server konnte gerade nicht abgefragt werden.", ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
            return
        parts = []
        if self.banner:
            parts.append(MediaGallery(MediaGalleryItem(self.banner)))
            parts.append(_rule())
        name = discord.utils.escape_markdown(str(data['name']))
        parts.extend([TextDisplay(f"## {emojis.markup('search')} Server Lookup\n**{name}**\n{emojis.markup('info')} `{data['id']}` · CloudTIX ist auf diesem Server"), _rule(),
                      TextDisplay("\n".join([_stat('users', 'Mitglieder', data.get('members')), _stat('server', 'Kanäle', data.get('channels')), _stat('info', 'Rollen', data.get('roles'))])), _rule()])
        rows = data.get('entries', [])
        details = "\n".join(f"{emojis.markup('actions')} `{row['table']}`: **{_number(row['count'])}**" for row in rows[:12])
        parts.append(TextDisplay("### Gespeicherte Einträge\n" + (details or "Keine gespeicherten Server-Einträge gefunden.")))
        if len(rows) > 12:
            parts.append(TextDisplay(f"-# Weitere {len(rows) - 12} Tabellen sind in der Gesamtzahl enthalten."))
        parts.extend([_rule(), TextDisplay(_stat('stats', 'Einträge insgesamt', data.get('total')))])
        if data.get('unavailable_databases'):
            parts.append(TextDisplay("-# Einzelne Datenbanken waren nicht lesbar; die Zählung ist unvollständig."))
        view = LayoutView(timeout=180)
        view.add_item(Container(*parts, accent_colour=0xF2F2F2))
        await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())


class StatusView(LayoutView):
    def __init__(self, *, brand, state, health, since, website="",
                 uptime=None, maintenance=False, maintenance_note="", partner_server="",
                 stats=None, lookup=None, banner=""):
        super().__init__(timeout=None)
        data = stats or {}
        state_word, colour, role = {
            'online': ('Online', 0xF2F2F2, 'online'),
            'starting': ('Startet gerade', AMBER, 'starting'),
            'down': ('Nicht erreichbar', RED, 'down'),
        }.get(state, ('Wird geprüft', GREY, 'unknown'))
        if maintenance:
            state_word, colour, role = 'Geplante Wartung', AMBER, 'starting'
        parts = []
        if banner:
            parts.extend([MediaGallery(MediaGalleryItem(banner)), _rule()])
        parts.append(TextDisplay(f"## {brand} · Live-Status\n-# {emojis.markup('info')} Systemleistung und Verfügbarkeit"))
        if maintenance_note and maintenance:
            parts.append(TextDisplay(f"> {maintenance_note[:200]}"))
        parts.extend([_rule(), TextDisplay("### Server & Community\n" + "\n".join([
            _stat('server', 'Server', data.get('servers')), _stat('users', 'Mitglieder', data.get('users')),
            _stat('info', 'Shards', data.get('shards')), _stat('actions', 'Befehlsaktionen', data.get('actions')),
        ])), _rule()])
        ping = data.get('discord_latency_ms')
        ram = data.get('memory_mb')
        seconds = data.get('uptime_seconds')
        duration = f"{int(seconds)//86400}d {int(seconds)%86400//3600}h {int(seconds)%3600//60}m" if seconds is not None else 'Nicht verfügbar'
        parts.append(TextDisplay("### Performance\n" + "\n".join([
            f"{emojis.markup('performance')} Discord-Ping: **{f'{ping:g} ms' if ping is not None else 'Nicht verfügbar'}**",
            _stat('cpu', 'CPU-Threads', data.get('cpu_threads')),
            f"{emojis.markup('memory')} RAM des Hauptbots: **{f'{ram:.2f} MB' if ram is not None else 'Nicht verfügbar'}**",
            f"{emojis.markup('uptime')} Laufzeit: **{duration}**",
        ])))
        parts.extend([_rule(), TextDisplay("### Dashboard\n" + "\n".join([
            _stat('users', 'Registrierte Konten', data.get('accounts')),
            _stat('actions', 'Panel-Aktionen', data.get('panel_actions')),
            f"{emojis.state_mark(health.dashboard == 'online' if health.reachable else None)} Erreichbarkeit: **{health.dashboard if health.reachable else 'Nicht geprüft'}**",
        ])), _rule()])
        updated = int(health.checked_at or time.time())
        parts.append(TextDisplay(f"### Zeit & Verfügbarkeit\n{emojis.markup('uptime')} Letzte Prüfung: <t:{updated}:R>\n{emojis.markup(role)} Status: **{state_word}**\n-# Zustand seit <t:{int(since)}:R>"))
        if not stats:
            parts.append(TextDisplay("-# Statistiken momentan nicht verfügbar. Die Erreichbarkeitsprüfung läuft unabhängig weiter."))
        if health.error:
            parts.append(TextDisplay(f"-# Prüfung: {health.error[:160]}"))
        if uptime and uptime.get("known"):
            parts.append(TextDisplay(_uptime_line(uptime)))
        parts.extend([_rule(), TextDisplay(f"-# {FOOTER_NAME} · Messwerte des Hauptbots.")])
        buttons = ActionRow()
        if lookup:
            button = Button(label="Server Lookup", emoji=emojis.button('search'), custom_id="cloudtix:status:server-lookup")
            async def show_lookup(interaction):
                await interaction.response.send_modal(LookupModal(lookup, banner))
            button.callback = show_lookup
            buttons.add_item(button)
        if website:
            buttons.add_item(Button(label="Statusseite", url=website.rstrip('/') + '/status', emoji=emojis.button('website')))
        if buttons.children:
            parts.append(buttons)
        self.add_item(Container(*parts, accent_colour=colour))


class HistoryView(LayoutView):
    """
    The charts, as their own message.

    Kept separate from the live panel deliberately. That one is edited
    every 30 seconds and has to stay glanceable from a notification
    shade; this one is asked for, read once, and can afford to be long.

    Everything here is measured. There is no simulated figure on this
    panel at all -- the template bot's invented ping has no business in
    a chart somebody might screenshot as evidence.
    """

    def __init__(
        self,
        *,
        brand: str,
        slots: list[dict],
        uptime: dict,
        errors: dict,
        hours: int,
        persistent: bool,
    ):
        super().__init__(timeout=None)

        import charts

        parts: list = [
            TextDisplay(
                f"# {emojis.markup('uptime')}  Verlauf\n"
                f"-# {brand} · letzte {hours} Stunden"
            ),
            _rule(large=True),
        ]

        # ── availability ─────────────────────────────────────────
        avail, avail_caption = charts.availability_chart(slots)
        if avail:
            parts.append(TextDisplay(
                f"### Erreichbarkeit\n{avail}\n-# {avail_caption}"
            ))
        else:
            parts.append(TextDisplay(
                "### Erreichbarkeit\n-# Noch keine Messwerte."
            ))

        # ── latency ──────────────────────────────────────────────
        bars, caption = charts.latency_chart(slots)
        if bars:
            parts.append(_rule())
            parts.append(TextDisplay(
                f"### Antwortzeit\n`{bars}`\n-# {caption}"
            ))

        # ── uptime over the longer window ────────────────────────
        if uptime.get("known"):
            parts.append(_rule())
            rows = [
                f"> {emojis.state_mark(True)} **Erreichbar** · "
                f"`{uptime['percent']:.2f} %`"
                + ("" if uptime.get("complete") else " · Aufzeichnung noch kurz"),
            ]
            if uptime.get("outage_count"):
                total = int(uptime["outage_seconds"])
                rows.append(
                    f"> {emojis.state_mark(False)} **Störungen** · "
                    f"`{uptime['outage_count']}` · zusammen {_ago_span(total)}"
                )
                ended = uptime.get("last_outage_end")
                if ended:
                    rows.append(f"> {emojis.markup('uptime')} **Zuletzt** · <t:{int(ended)}:R>")
            else:
                rows.append(
                    f"> {emojis.state_mark(True)} **Störungen** · keine"
                )
            parts.append(TextDisplay(
                f"### Die letzten {uptime['days']} Tage\n" + "\n".join(rows)
            ))

        # ── command errors from the main bot ─────────────────────
        if errors.get("known"):
            parts.append(_rule())
            total = errors["total"]
            mark = emojis.state_mark(True if total == 0 else None)
            rows = [
                f"> {mark} **Fehlgeschlagene Befehle** · `{total}`"
                f" in {errors['hours']} Stunden"
            ]
            if errors.get("restarts"):
                # Worth its own line: the counter resetting is how a
                # restart shows up here, and a restart nobody ordered
                # is a thing to look into.
                rows.append(
                    f"> {emojis.markup('starting')} **Neustarts** · "
                    f"`{errors['restarts']}`"
                )
            parts.append(TextDisplay(
                "### Befehle\n" + "\n".join(rows) + "\n"
                "-# Vom Hauptbot selbst gezählt: Befehle, die mit einem "
                "Fehler endeten — nicht Ausfälle."
            ))

        # ── the honest footnote ──────────────────────────────────
        parts.append(_rule(large=True))
        if persistent:
            note = f"-# {FOOTER_NAME} · alle Werte gemessen"
        else:
            # Without a volume the record restarts on every deploy, and
            # a chart covering "the last 24 hours" that actually covers
            # forty minutes would be misleading.
            note = (
                f"-# {FOOTER_NAME} · ⚠️ ohne Volume — die Aufzeichnung "
                "beginnt nach jedem Deploy von vorn"
            )
        parts.append(TextDisplay(note))

        self.add_item(Container(*parts, accent_colour=GREEN))


def _ago_span(seconds: int) -> str:
    """A duration in words, for totals rather than points in time."""
    if seconds < 60:
        return f"{seconds} Sekunden"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes} Minuten"
    hours, minutes = divmod(minutes, 60)
    if hours < 24:
        return f"{hours} h {minutes} min" if minutes else f"{hours} Stunden"
    days, hours = divmod(hours, 24)
    return f"{days} Tage {hours} h" if hours else f"{days} Tage"
