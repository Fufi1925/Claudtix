# ╔══════════════════════════════════════════════════════════════════╗
# ║   The live status message                                        ║
# ╚══════════════════════════════════════════════════════════════════╝

"""Live CloudTIX statistics in one Components-V2 card; history remains separate."""

from __future__ import annotations

import time

import emojis
from service_errors import MainServiceError
from status_text import duration, timestamp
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
    return duration(int(time.time() - since))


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
        f"{days} day{'' if days == 1 else 's'}"
        if uptime.get("complete")
        else f"{_ago(time.time() - uptime['measured_seconds'])}"
    )

    line = f"-# {emojis.markup('uptime')} {percent:.2f}% reachable over {span}"

    if uptime.get("outage_count"):
        ended = uptime.get("last_outage_end")
        if ended:
            line += (
                f" · last outage `{timestamp(ended)}`"
                f" ({_ago(time.time() - uptime['last_outage_seconds'])} long)"
            )
    else:
        line += " · no outages"

    return line


def _number(value):
    if value is None:
        return "Unavailable"
    return f"{value:,.0f}"


def _stat(role, label, value):
    return f"{emojis.markup(role)} {label}: **{_number(value)}**"


class LookupNoticeView(LayoutView):
    """Private Components-V2 feedback, also used when the bot has not been invited."""
    def __init__(self, title, text, *, banner="", invite_url="", server_id=""):
        super().__init__(timeout=180)
        parts = []
        if banner:
            parts.extend([MediaGallery(MediaGalleryItem(banner)), _rule()])
        parts.extend([TextDisplay(f"## {emojis.markup('search')} {title}"), TextDisplay(text)])
        if server_id:
            parts.append(TextDisplay(f"-# Server ID: `{server_id}`"))
        if invite_url:
            parts.extend([_rule(), ActionRow(Button(label="Invite CloudTIX", url=invite_url, emoji=emojis.button('invite')))])
        self.add_item(Container(*parts, accent_colour=0xF2F2F2))


class IncidentView(LayoutView):
    """An immutable outage/recovery notice, separate from the live panel."""

    def __init__(self, *, brand, state, health, occurred_at, since,
                 poll_seconds, failures=0, website="", banner="", mention=""):
        super().__init__(timeout=None)
        down = state == "down"
        starting = state == "starting"
        role = "down" if down else "starting" if starting else "online"
        title = "Service disruption" if down else "Service reachable again" if starting else "Service restored"
        if mention:
            self.add_item(TextDisplay(mention))
        parts = []
        if banner:
            parts.extend([MediaGallery(MediaGalleryItem(banner)), _rule()])
        parts.append(TextDisplay(f"## {emojis.markup(role)} {brand} · {title}"))
        explanation = (
            "We cannot reach the main service. Bot commands and the dashboard may be unavailable."
            if down else
            "The service is responding again. Startup is still in progress; some features may remain unavailable."
            if starting else
            "The service is responding again, the bot is ready and the dashboard reports online."
        )
        parts.extend([TextDisplay(f"> {emojis.markup('info')} {explanation}"), _rule()])
        timing = f"{emojis.markup('uptime')} {'Detected' if down else 'Recovered'}: **{timestamp(occurred_at)}**"
        if down:
            timing += f"\n{emojis.markup('performance')} Consecutive failed checks: **{failures:,}**"
        else:
            timing += (
                f"\n{emojis.markup('down')} Outage detected: **{timestamp(since)}**"
                f"\n{emojis.markup('uptime')} Recorded outage duration: **{duration(int(occurred_at - since))}**"
            )
        parts.append(TextDisplay(timing))
        bot_state = "Not ready" if health.reachable and not health.bot_ready else "Ready" if health.reachable else "Unavailable"
        dashboard_state = {"online": "Online", "starting": "Starting", "offline": "Offline"}.get(health.dashboard, "Unknown") if health.reachable else "Unavailable"
        details = (
            f"{emojis.markup('bot')} Main service: **{'Unreachable' if down else 'Reachable'}**\n"
            f"{emojis.markup('bot')} Discord bot: **{bot_state}**\n"
            f"{emojis.markup('website')} Dashboard: **{dashboard_state}**"
        )
        if health.status_code is not None:
            details += f"\n{emojis.markup('info')} Health endpoint: **HTTP {health.status_code}**"
        parts.extend([_rule(), TextDisplay(details), _rule()])
        advice = (
            "Automatic monitoring continues. Please wait before retrying. The cause and recovery time have not been confirmed."
            if down else
            "Automatic monitoring continues while startup finishes. Check the live panel for the latest readiness."
            if starting else
            "You can try again now. If you still experience issues, refresh the dashboard and check the status page."
        )
        parts.append(TextDisplay(
            f"{advice}\n-# Checks run every {duration(poll_seconds)}. This notice records a state change; the live panel updates automatically."
        ))
        if website:
            parts.append(ActionRow(Button(label="Status page", url=f"{website.rstrip('/')}/status", emoji=emojis.button('website'))))
        parts.append(TextDisplay("-# CloudTIX Status System · Automatic incident notice · All times UTC"))
        self.add_item(Container(*parts, accent_colour=RED if down else AMBER if starting else GREEN))


class LookupModal(Modal, title="CloudTIX · Server Lookup"):
    def __init__(self, callback, banner):
        super().__init__(timeout=180)
        import discord
        self.lookup = callback
        self.banner = banner
        self.server_id = TextInput(label="Discord server ID", placeholder="For example, 1530378233579704370", min_length=17, max_length=20)
        self.add_item(self.server_id)

    async def on_submit(self, interaction):
        import discord
        import re
        value = self.server_id.value.strip()
        if not re.fullmatch(r"[1-9][0-9]{16,19}", value) or int(value) > 2**63 - 1:
            await interaction.response.send_message(
                view=LookupNoticeView("Invalid server ID", f"> {emojis.markup('info')} Please enter a valid Discord server ID.", banner=self.banner),
                ephemeral=True,
            )
            return
        await interaction.response.defer(ephemeral=True)
        try:
            data = await self.lookup(int(value), interaction.user.id)
        except MainServiceError as error:
            if error.code == "bot_not_in_guild":
                view = LookupNoticeView(
                    "CloudTIX isn't here yet",
                    f"> {emojis.markup('bot')} What a shame — CloudTIX isn't in this server yet.\n"
                    f"> {emojis.markup('invite')} Why not invite it and get started?",
                    banner=self.banner, invite_url=error.invite_url, server_id=value,
                )
            else:
                view = LookupNoticeView("Lookup unavailable", f"> {emojis.markup('info')} {error}", banner=self.banner)
            await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
            return
        except Exception:
            view = LookupNoticeView("Lookup unavailable", f"> {emojis.markup('info')} The server could not be looked up right now. Please try again later.", banner=self.banner)
            await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
            return
        parts = []
        if self.banner:
            parts.append(MediaGallery(MediaGalleryItem(self.banner)))
            parts.append(_rule())
        name = discord.utils.escape_markdown(str(data['name']))
        parts.extend([TextDisplay(f"## {emojis.markup('search')} Server Lookup\n**{name}**\n{emojis.markup('info')} `{data['id']}` · CloudTIX is in this server"), _rule(),
                      TextDisplay("\n".join([_stat('users', 'Members', data.get('members')), _stat('server', 'Channels', data.get('channels')), _stat('info', 'Roles', data.get('roles'))])), _rule()])
        rows = data.get('entries', [])
        details = "\n".join(f"{emojis.markup('actions')} `{row['table']}`: **{_number(row['count'])}**" for row in rows[:12])
        parts.append(TextDisplay("### Stored records\n" + (details or "No stored server records found.")))
        if len(rows) > 12:
            parts.append(TextDisplay(f"-# Another {len(rows) - 12} tables are included in the total."))
        parts.extend([_rule(), TextDisplay(_stat('stats', 'Total records', data.get('total')))])
        if data.get('unavailable_databases'):
            parts.append(TextDisplay("-# Some databases could not be read; these counts are incomplete."))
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
            'starting': ('Starting up', AMBER, 'starting'),
            'down': ('Unreachable', RED, 'down'),
        }.get(state, ('Checking', GREY, 'unknown'))
        if maintenance:
            state_word, colour, role = 'Scheduled maintenance', AMBER, 'starting'
        parts = []
        if banner:
            parts.extend([MediaGallery(MediaGalleryItem(banner)), _rule()])
        parts.append(TextDisplay(f"## {brand} · Live Status\n-# {emojis.markup('info')} System performance and availability"))
        if maintenance_note and maintenance:
            parts.append(TextDisplay(f"> {maintenance_note[:200]}"))
        parts.extend([_rule(), TextDisplay("### Server & Community\n" + "\n".join([
            _stat('server', 'Servers', data.get('servers')), _stat('users', 'Members', data.get('users')),
            _stat('info', 'Shards', data.get('shards')), _stat('actions', 'Command actions', data.get('actions')),
        ])), _rule()])
        ping = data.get('discord_latency_ms')
        ram = data.get('memory_mb')
        seconds = data.get('uptime_seconds')
        duration = f"{int(seconds)//86400}d {int(seconds)%86400//3600}h {int(seconds)%3600//60}m" if seconds is not None else 'Unavailable'
        parts.append(TextDisplay("### Performance\n" + "\n".join([
            f"{emojis.markup('performance')} Discord ping: **{f'{ping:g} ms' if ping is not None else 'Unavailable'}**",
            _stat('cpu', 'CPU threads', data.get('cpu_threads')),
            f"{emojis.markup('memory')} Main bot RAM: **{f'{ram:.2f} MB' if ram is not None else 'Unavailable'}**",
            f"{emojis.markup('uptime')} Uptime: **{duration}**",
        ])))
        parts.extend([_rule(), TextDisplay("### Dashboard\n" + "\n".join([
            _stat('users', 'Registered accounts', data.get('accounts')),
            _stat('actions', 'Panel actions', data.get('panel_actions')),
            f"{emojis.state_mark(health.dashboard == 'online' if health.reachable else None)} Availability: **{({'online': 'Online', 'starting': 'Starting up', 'offline': 'Offline'}.get(health.dashboard, 'Unavailable')) if health.reachable else 'Not checked'}**",
        ])), _rule()])
        updated = int(health.checked_at or time.time())
        parts.append(TextDisplay(f"### Time & availability\n{emojis.markup('uptime')} Last check: `{timestamp(updated)}`\n{emojis.markup(role)} Status: **{state_word}**\n-# State since `{timestamp(since)}`"))
        if not stats:
            parts.append(TextDisplay("-# Statistics are currently unavailable. Availability monitoring continues independently."))
        if health.error:
            parts.append(TextDisplay(f"-# Check: {health.error[:160]}"))
        if uptime and uptime.get("known"):
            parts.append(TextDisplay(_uptime_line(uptime)))
        if partner_server:
            parts.append(TextDisplay(f"-# Partner server: {partner_server[:100]}"))
        parts.extend([_rule(), TextDisplay(f"-# {FOOTER_NAME} · Metrics reported by the main bot.")])
        buttons = ActionRow()
        if lookup:
            button = Button(label="Server Lookup", emoji=emojis.button('search'), custom_id="cloudtix:status:server-lookup")
            async def show_lookup(interaction):
                await interaction.response.send_modal(LookupModal(lookup, banner))
            button.callback = show_lookup
            buttons.add_item(button)
        if website:
            buttons.add_item(Button(label="Status page", url=website.rstrip('/') + '/status', emoji=emojis.button('website')))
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
                f"# {emojis.markup('uptime')}  History\n"
                f"-# {brand} · last {hours} hours"
            ),
            _rule(large=True),
        ]

        # ── availability ─────────────────────────────────────────
        avail, avail_caption = charts.availability_chart(slots)
        if avail:
            parts.append(TextDisplay(
                f"### Availability\n{avail}\n-# {avail_caption}"
            ))
        else:
            parts.append(TextDisplay(
                "### Availability\n-# No measurements yet."
            ))

        # ── latency ──────────────────────────────────────────────
        bars, caption = charts.latency_chart(slots)
        if bars:
            parts.append(_rule())
            parts.append(TextDisplay(
                f"### Response time\n`{bars}`\n-# {caption}"
            ))

        # ── uptime over the longer window ────────────────────────
        if uptime.get("known"):
            parts.append(_rule())
            rows = [
                f"> {emojis.state_mark(True)} **Reachable** · "
                f"`{uptime['percent']:.2f}%`"
                + ("" if uptime.get("complete") else " · Recording window is still short"),
            ]
            if uptime.get("outage_count"):
                total = int(uptime["outage_seconds"])
                rows.append(
                    f"> {emojis.state_mark(False)} **Outages** · "
                    f"`{uptime['outage_count']}` · total {_ago_span(total)}"
                )
                ended = uptime.get("last_outage_end")
                if ended:
                    rows.append(f"> {emojis.markup('uptime')} **Most recent** · `{timestamp(ended)}`")
            else:
                rows.append(
                    f"> {emojis.state_mark(True)} **Outages** · none"
                )
            parts.append(TextDisplay(
                f"### The last {uptime['days']} days\n" + "\n".join(rows)
            ))

        # ── command errors from the main bot ─────────────────────
        if errors.get("known"):
            parts.append(_rule())
            total = errors["total"]
            mark = emojis.state_mark(True if total == 0 else None)
            rows = [
                f"> {mark} **Failed commands** · `{total}`"
                f" over {errors['hours']} hours"
            ]
            if errors.get("restarts"):
                # Worth its own line: the counter resetting is how a
                # restart shows up here, and a restart nobody ordered
                # is a thing to look into.
                rows.append(
                    f"> {emojis.markup('starting')} **Restarts** · "
                    f"`{errors['restarts']}`"
                )
            parts.append(TextDisplay(
                "### Commands\n" + "\n".join(rows) + "\n"
                "-# Reported by the main bot: commands that ended in an error, "
                "not service outages."
            ))

        # ── the honest footnote ──────────────────────────────────
        parts.append(_rule(large=True))
        if persistent:
            note = f"-# {FOOTER_NAME} · all values measured"
        else:
            # Without a volume the record restarts on every deploy, and
            # a chart covering "the last 24 hours" that actually covers
            # forty minutes would be misleading.
            note = (
                f"-# {FOOTER_NAME} · ⚠️ No persistent volume: recording "
                "starts over after every deployment."
            )
        parts.append(TextDisplay(note))

        self.add_item(Container(*parts, accent_colour=GREEN))


def _ago_span(seconds: int) -> str:
    """A duration in words, for totals rather than points in time."""
    return duration(seconds)
