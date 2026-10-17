"""Persistent public Components-v2 shift panel and private team roster."""

from __future__ import annotations

import discord

from utils import application_emojis, guild_modules, team_operations as store
from utils.component_emojis import label_emoji
from utils.links import dashboard_url
from utils.panels import container


def tr(language, de, en):
    return de if str(language).startswith("de") else en


def symbols():
    """Read the current application collection, including custom-bot emoji IDs."""
    collection = application_emojis.load_collection()
    keys = {
        "on": "neutral_check",
        "off": "neutral_cross",
        "pause": "neutral_timeout",
        "resume": "neutral_right",
        "clock": "neutral_clock",
        "stats": "neutral_statistics",
        "week": "neutral_calendar",
        "history": "neutral_audit",
        "list": "neutral_members",
        "refresh": "neutral_repeat",
        "dashboard": "neutral_website",
        "previous": "neutral_previous",
        "next": "neutral_next",
        "swap": "neutral_repeat",
        "handover": "neutral_audit",
        "goal": "neutral_check",
        "review": "neutral_security",
        "booking": "neutral_calendar",
    }
    icons = {name: collection[key] for name, key in keys.items()}
    cloudy = {
        "on": "cloudy_on_duty",
        "resume": "cloudy_on_duty",
        "pause": "cloudy_break",
        "swap": "cloudy_swap",
        "handover": "cloudy_handover",
        "goal": "cloudy_goal",
        "review": "cloudy_review",
        "booking": "cloudy_booking",
    }
    for name, key in cloudy.items():
        candidate = collection.get(key)
        # Keep the installed neutral custom icon until the new artwork is uploaded.
        if candidate and (
            candidate.startswith(("<:", "<a:"))
            or not icons[name].startswith(("<:", "<a:"))
        ):
            icons[name] = candidate
    return icons


def control(label, action, icon, *, disabled=False, url=None):
    label, icon = label_emoji(label, icon, limit=80)
    return discord.ui.Button(
        label=label,
        emoji=discord.PartialEmoji.from_str(icon),
        disabled=disabled,
        **({"url": url} if url else {"custom_id": f"cloudtix:shift:{action}:v1"}),
    )


def roster_line(row, language, icons):
    paused = row["paused_at"] is not None
    state = (
        tr(language, "In Pause", "On break")
        if paused
        else tr(language, "Im Dienst", "On duty")
    )
    extra = (
        f" · {tr(language, 'Pause seit', 'break since')} <t:{int(row['paused_at'])}:R>"
        if paused
        else ""
    )
    return f"{icons['pause' if paused else 'on']} <@{row['user_id']}> · **{state}**\n> {tr(language, 'Beginn', 'Started')} <t:{int(row['started_at'])}:R>{extra}"


class PublicShiftPanel(discord.ui.LayoutView):
    """One shared message; each action operates on the clicking member only."""

    def __init__(
        self, cog, config=None, shifts=(), *, guild_id=None, disabled=False, moved=False
    ):
        super().__init__(timeout=None)
        self.cog = cog
        config = config or {}
        lang = config.get("language", "en")
        s = lambda de, en: tr(lang, de, en)
        icons = symbols()
        title = discord.utils.escape_markdown(
            str(config.get("title") or s("Schichtsystem", "Shift system")).replace(
                "\n", " "
            )[:120]
        )
        heading = f"## {icons['clock']} {title}"
        intro = str(
            config.get("message")
            or s(
                "Melde dich zum Dienst an und verwalte deine Schicht direkt hier.",
                "Check in for duty and manage your shift right here.",
            )
        )[:1200]
        paused = sum(row["paused_at"] is not None for row in shifts)
        overview = f"{icons['on']} **{s('Im Dienst', 'On duty')}: {len(shifts) - paused}**  ·  {icons['pause']} **{s('In Pause', 'On break')}: {paused}**"
        note = (
            s(
                "Dieses Panel wurde in einen anderen Kanal verschoben.",
                "This panel has moved to another channel.",
            )
            if moved
            else s(
                "Das Schichtsystem ist derzeit deaktiviert.",
                "The shift system is currently disabled.",
            )
            if disabled
            else s(
                "Rückmeldungen und persönliche Auswertungen sind nur für dich sichtbar. Pausen zählen nicht als Dienstzeit.",
                "Confirmations and personal statistics are private. Breaks do not count as duty time.",
            )
        )
        footer = f"-# CloudTIX · Europe/Berlin · {s('Montag–Sonntag', 'Monday–Sunday')}"
        budget = max(
            300, 3700 - sum(map(len, (heading, intro, overview, note, footer)))
        )
        lines, used = [], 0
        for row in shifts[:40]:
            line = roster_line(row, lang, icons)
            if used + len(line) + 2 > budget - 140:
                break
            lines.append(line)
            used += len(line) + 2
        roster = "\n\n".join(lines) or s(
            "Aktuell ist niemand im Dienst.", "Nobody is on shift right now."
        )
        if len(shifts) > len(lines):
            roster += f"\n\n+ {len(shifts) - len(lines)} · {s('Alle über „Teamübersicht“ anzeigen.', 'View everyone with “Team roster”.')}"
        box = container(
            discord.ui.TextDisplay(heading),
            discord.ui.TextDisplay(intro),
            discord.ui.Separator(),
            discord.ui.TextDisplay(overview),
            discord.ui.TextDisplay(roster),
            discord.ui.Separator(),
            accent_color=int(config.get("color", "#83c8a1").lstrip("#"), 16),
        )
        locked = disabled or moved
        rows = [
            [
                (config.get("on_label") or s("Schicht starten", "Start shift"), "on"),
                (config.get("off_label") or s("Schicht beenden", "End shift"), "off"),
                (s("Pause starten", "Start break"), "pause"),
                (s("Pause beenden", "End break"), "resume"),
            ],
            [
                (s("Meine Statistiken", "My statistics"), "personal"),
                (s("Wochenübersicht", "Weekly overview"), "week"),
                (s("Schichthistorie", "Shift history"), "history"),
            ],
            [
                (s("Teamübersicht", "Team roster"), "list"),
                (s("Aktualisieren", "Refresh"), "refresh"),
            ],
        ]
        for choices in rows:
            row = discord.ui.ActionRow()
            for label, action in choices:
                icon = icons["stats" if action == "personal" else action]
                button = control(label, action, icon, disabled=locked)

                async def callback(interaction, selected=action):
                    await self.cog.shift_panel_action(interaction, selected)

                button.callback = callback
                row.add_item(button)
            if choices is rows[-1] and guild_id and dashboard_url():
                row.add_item(
                    control(
                        s("Meine Schichten", "My shifts"),
                        "dashboard",
                        icons["dashboard"],
                        disabled=locked,
                        url=f"{dashboard_url()}/dashboard/shifts?server={guild_id}",
                    )
                )
            box.add_item(row)
        if guild_id and dashboard_url():
            box.add_item(
                discord.ui.ActionRow(
                    control(
                        s("Planung & Übergaben", "Planning & handovers"),
                        "planning",
                        icons["handover"],
                        disabled=locked,
                        url=f"{dashboard_url()}/dashboard/operations?server={guild_id}&area=team",
                    )
                )
            )
        box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.TextDisplay(f"> {note}\n\n{footer}"))
        if config.get("image_url"):
            box.add_item(
                discord.ui.MediaGallery(discord.MediaGalleryItem(config["image_url"]))
            )
        self.add_item(box)

    async def on_error(self, interaction, error, item):
        await self.cog.interaction_error(interaction, error, system="shifts")


async def build_public(cog, guild, *, config=None, moved=False):
    config = config or await store.settings(guild.id, "shifts")
    return PublicShiftPanel(
        cog,
        config,
        await store.active_shifts(guild.id),
        guild_id=guild.id,
        disabled=not guild_modules.is_enabled(guild.id, "shifts"),
        moved=moved,
    )


class ShiftRoster(discord.ui.LayoutView):
    def __init__(self, cog, viewer, guild_id, language, shifts, *, page=0):
        super().__init__(timeout=900)
        self.cog, self.viewer, self.guild_id, self.language = (
            cog,
            viewer,
            guild_id,
            language,
        )
        self.page = min(max(0, page), max(0, (len(shifts) - 1) // 10))
        s = lambda de, en: tr(language, de, en)
        icons = symbols()
        pages = max(1, (len(shifts) + 9) // 10)
        lines = [
            roster_line(row, language, icons)
            for row in shifts[self.page * 10 : (self.page + 1) * 10]
        ]
        box = container(
            discord.ui.TextDisplay(
                f"## {icons['list']} {s('Teamübersicht', 'Team roster')} · {len(shifts)}"
            ),
            discord.ui.Separator(),
            discord.ui.TextDisplay(
                "\n\n".join(lines)
                or s("Aktuell ist niemand im Dienst.", "Nobody is on shift right now.")
            ),
        )
        row = discord.ui.ActionRow()
        for action, label, off in [
            ("previous", s("Zurück", "Previous"), self.page == 0),
            ("next", s("Weiter", "Next"), self.page + 1 >= pages),
            ("refresh", s("Aktualisieren", "Refresh"), False),
        ]:
            button = discord.ui.Button(
                label=label,
                emoji=discord.PartialEmoji.from_str(icons[action]),
                custom_id=f"shift-roster:{action}",
                disabled=off,
            )

            async def callback(interaction, selected=action):
                await interaction.response.defer()
                shifts = await store.active_shifts(self.guild_id)
                page = self.page + (
                    -1 if selected == "previous" else 1 if selected == "next" else 0
                )
                view = ShiftRoster(
                    self.cog,
                    self.viewer,
                    self.guild_id,
                    self.language,
                    shifts,
                    page=page,
                )
                await interaction.edit_original_response(
                    view=view, allowed_mentions=discord.AllowedMentions.none()
                )
                self.stop()

            button.callback = callback
            row.add_item(button)
        box.add_item(discord.ui.Separator())
        box.add_item(row)
        box.add_item(
            discord.ui.TextDisplay(
                f"-# CloudTIX · {s('Seite', 'Page')} {self.page + 1}/{pages}"
            )
        )
        self.add_item(box)

    async def interaction_check(self, interaction):
        return (
            interaction.user.id == self.viewer and interaction.guild_id == self.guild_id
        )

    async def on_error(self, interaction, error, item):
        await self.cog.interaction_error(interaction, error, system="shifts")
