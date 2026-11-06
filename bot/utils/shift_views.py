"""Private, status-dependent Components V2 shift controls and reports."""

from utils import message_colors
from datetime import date, datetime, timedelta
import time

import discord

from utils import team_operations as store, shift_stats, guild_modules
from utils.shift_panel import symbols
from utils.panels import StatusCard
from utils.links import dashboard_url


def tr(lang, de, en):
    return de if str(lang).startswith("de") else en


class PersonalShiftPanel(discord.ui.LayoutView):
    def __init__(
        self,
        cog,
        viewer,
        target,
        guild_id,
        lang,
        data,
        *,
        mode="stats",
        page=0,
        week=None,
        eligible=False,
        color=0x83C8A1,
    ):
        super().__init__(timeout=900)
        self.cog, self.viewer, self.target, self.guild_id = (
            cog,
            viewer,
            target,
            guild_id,
        )
        self.lang, self.mode, self.page, self.week = lang, mode, page, week
        self.s = lambda de, en: tr(lang, de, en)
        s = self.s
        icons = symbols()
        fmt = lambda seconds: shift_stats.duration(seconds, lang)
        stamp = lambda value: datetime.fromtimestamp(value, shift_stats.ZONE).strftime(
            "%d.%m.%Y %H:%M"
        )
        current = data["current"]
        status = current["status"] if current else "off"
        labels = {
            "on": s("Im Dienst", "On duty"),
            "paused": s("Abwesend", "Absent") if current and current.get("absence_id") else s("In Pause", "On break"),
            "off": s("Außer Dienst", "Off duty"),
        }
        marker = {"on": icons["on"], "paused": icons["pause"], "off": icons["off"]}[
            status
        ]
        lines = [f"{marker} **{labels[status]}** · <@{target}>"]
        if current:
            lines += [
                f"{s('Schichtbeginn', 'Shift started')}: {stamp(current['started_at'])} · <t:{int(current['started_at'])}:R>",
                f"{s('Aktive Dienstzeit', 'Active duty')}: **{fmt(current['active_seconds'])}** · {s('Pause', 'Break')}: {fmt(current['pause_seconds'])}",
            ]
            if status == "paused":
                lines.append(
                    f"{s('Aktuelle Pause', 'Current break')}: {fmt(current['current_pause_seconds'])} · <t:{int(current['paused_at'])}:R>"
                )
        if mode == "stats":
            lines += [
                "",
                f"**{s('Schichtstatistiken', 'Shift statistics')}**",
                f"{s('Dienstzeit insgesamt', 'Total active duty')}: **{fmt(data['total_active_seconds'])}**",
                f"{s('Diese Woche', 'This week')}: **{fmt(data['week']['active_seconds'])}**",
                f"{s('Abgeschlossene Schichten', 'Completed shifts')}: **{data['completed_count']}**",
                f"{s('Pausen insgesamt', 'Total break time')}: **{fmt(data['total_pause_seconds'])}**",
            ]
        elif mode == "week":
            w = data["week"]
            lines += [
                "",
                f"**{s('Wochenübersicht', 'Weekly overview')} · {w['start']}**",
                s("Archiviert", "Archived")
                if w["archived"]
                else s("Archivierung ausstehend", "Archiving pending")
                if w["ends_at"] <= data["as_of"]
                else s("Laufende Woche", "Live week"),
            ]
            weekdays = [
                s("Montag", "Monday"),
                s("Dienstag", "Tuesday"),
                s("Mittwoch", "Wednesday"),
                s("Donnerstag", "Thursday"),
                s("Freitag", "Friday"),
                s("Samstag", "Saturday"),
                s("Sonntag", "Sunday"),
            ]
            lines += [
                f"{label}: **{fmt(day['active_seconds'])}** · {s('Pause', 'Break')} {fmt(day['pause_seconds'])}"
                for label, day in zip(weekdays, w["days"])
            ]
            lines.append(f"**{s('Gesamt', 'Total')}: {fmt(w['active_seconds'])}**")
        else:
            lines += [
                "",
                f"**{s('Schichthistorie', 'Shift history')} · {s('Seite', 'Page')} {page + 1}**",
            ]
            for row in data["history"]:
                ended = (
                    stamp(row["ended_at"])
                    if row["ended_at"] is not None
                    else s("läuft", "running")
                )
                lines.append(
                    f"{stamp(row['started_at'])} → {ended}\n↳ {fmt(row['active_seconds'])} · {s('Pause', 'Break')} {fmt(row['pause_seconds'])}"
                )
            if not data["history"]:
                lines.append(s("Noch keine Schichten vorhanden.", "No shifts yet."))
        lines += [
            "",
            s(
                "Zeiten ohne Pausen · Europe/Berlin · Aktualisierung über die Buttons.",
                "Duty time excludes breaks · Europe/Berlin · Use the buttons to refresh.",
            ),
        ]
        box = discord.ui.Container(
            discord.ui.TextDisplay(
                f"### {icons['clock']} {s('Schichtsystem', 'Shift system')}"
            ),
            discord.ui.Separator(),
            discord.ui.TextDisplay("\n".join(lines)),
            accent_colour=message_colors.discord_colour(color),
        )
        own = viewer == target
        allowed = guild_modules.is_enabled(guild_id, "shifts")
        actions = discord.ui.ActionRow()
        self.add_button(
            actions,
            s("Schicht starten", "Start shift"),
            "on",
            icons["on"],
            disabled=not own or not allowed or current is not None or not eligible,
        )
        self.add_button(
            actions,
            s("Schicht beenden", "End shift"),
            "off",
            icons["off"],
            disabled=not own or not allowed or current is None,
        )
        self.add_button(
            actions,
            s("Pause beenden", "End break")
            if status == "paused"
            else s("Pause starten", "Start break"),
            "resume" if status == "paused" else "pause",
            icons["resume" if status == "paused" else "pause"],
            disabled=not own or not allowed or current is None,
        )
        box.add_item(actions)
        navigation = discord.ui.ActionRow()
        for label, kind in [
            (s("Statistiken", "Statistics"), "stats"),
            (s("Wochenübersicht", "Weekly overview"), "week"),
            (s("Schichthistorie", "History"), "history"),
        ]:
            self.add_button(navigation, label, kind, icons[kind])
        box.add_item(navigation)
        paging = discord.ui.ActionRow()
        if mode == "history":
            self.add_button(
                paging,
                s("Zurück", "Previous"),
                "previous",
                icons["previous"],
                disabled=page <= 0,
            )
            self.add_button(
                paging,
                s("Weiter", "Next"),
                "next",
                icons["next"],
                disabled=(page + 1) * 15 >= data["history_count"],
            )
        elif mode == "week":
            self.add_button(
                paging,
                s("Vorige Woche", "Previous week"),
                "previous",
                icons["previous"],
            )
            self.add_button(
                paging,
                s("Nächste Woche", "Next week"),
                "next",
                icons["next"],
                disabled=data["week"]["start"]
                >= shift_stats.monday(time.time()).isoformat(),
            )
        if dashboard_url():
            paging.add_item(
                discord.ui.Button(
                    label=s("Dashboard öffnen", "Open dashboard"),
                    emoji=discord.PartialEmoji.from_str(icons["dashboard"]),
                    url=f"{dashboard_url()}/dashboard/shifts?server={guild_id}",
                )
            )
        if paging.children:
            box.add_item(paging)
        self.add_item(box)

    def add_button(self, row, label, action, emoji, *, disabled=False):
        button = discord.ui.Button(
            label=label,
            custom_id=f"shift-personal:{action}",
            emoji=discord.PartialEmoji.from_str(emoji),
            disabled=disabled,
        )

        async def callback(interaction):
            await self.perform(interaction, action)

        button.callback = callback
        row.add_item(button)

    async def interaction_check(self, interaction):
        if interaction.user.id != self.viewer or interaction.guild_id != self.guild_id:
            return False
        if self.target != self.viewer and not await store.manager(interaction.user):
            await interaction.response.send_message(
                view=StatusCard(
                    self.s("Schichtsystem", "Shift system"),
                    self.s(
                        "Du darfst nur deine eigenen Statistiken sehen.",
                        "You may only view your own statistics.",
                    ),
                    tone="error",
                ),
                ephemeral=True,
                allowed_mentions=discord.AllowedMentions.none(),
            )
            return False
        return True

    async def perform(self, interaction, action):
        await interaction.response.defer()
        mode, page, week = self.mode, self.page, self.week
        if action in {"on", "off", "pause", "resume"}:
            if self.target != self.viewer or not guild_modules.is_enabled(
                self.guild_id, "shifts"
            ):
                return
            try:
                if action in {"on", "off"}:
                    await store.set_shift(interaction.user, action == "on")
                else:
                    await store.set_pause(self.guild_id, self.viewer, action == "pause")
            except ValueError as error:
                await interaction.followup.send(
                    view=StatusCard(
                        self.s("Schichtsystem", "Shift system"),
                        store.error_text(error, self.lang),
                        tone="warning",
                    ),
                    ephemeral=True,
                )
            mode, page, week = "stats", 0, None
        elif action in {"stats", "week", "history"}:
            mode, page, week = action, 0, None
        elif mode == "history":
            page = max(0, page + (-1 if action == "previous" else 1))
        elif mode == "week":
            week = (
                date.fromisoformat(week or shift_stats.monday(time.time()).isoformat())
                + timedelta(days=-7 if action == "previous" else 7)
            ).isoformat()
        view = await build(
            self.cog, interaction, self.target, mode=mode, page=page, week=week
        )
        await interaction.edit_original_response(
            view=view, allowed_mentions=discord.AllowedMentions.none()
        )
        self.stop()
        if action in {"on", "off", "pause", "resume"}:
            await self.cog.refresh_panel(interaction.guild)

    async def on_error(self, interaction, error, item):
        await self.cog.interaction_error(interaction, error, system="shifts")


async def build(cog, interaction, target=None, *, mode="stats", page=0, week=None):
    target = target or interaction.user.id
    config = await store.settings(interaction.guild_id, "shifts")
    data = await shift_stats.statistics(
        interaction.guild_id, target, page=page, week_start=week
    )
    return PersonalShiftPanel(
        cog,
        interaction.user.id,
        target,
        interaction.guild_id,
        interaction.locale,
        data,
        mode=mode,
        page=page,
        week=week,
        eligible=await store.eligible(interaction.user),
        color=message_colors.parse_colour(config.get("color"), 0x83c8a1),
    )
