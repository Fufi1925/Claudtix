"""Discord entry points and durable appointment/probation reminders."""

from __future__ import annotations

import logging
import time

import discord
from discord import app_commands
from discord.ext import commands, tasks

from utils import (
    operations as service,
    operations_store as store,
    dm_preferences,
    guild_modules,
)
from utils.panels import ACCENT, container, StatusCard
from utils.shift_panel import symbols, tr
from utils.links import dashboard_url

log = logging.getLogger(__name__)


def semantic_card(title, body, symbol, *, tone="info"):
    """Resolve semantic artwork for the current main/custom application."""
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(
        container(
            discord.ui.TextDisplay(f"### {symbols()[symbol]} {title}"),
            discord.ui.Separator(),
            discord.ui.TextDisplay(body),
            accent_color=ACCENT.get(tone, ACCENT["info"]),
        )
    )
    return view


class SlotPicker(discord.ui.LayoutView):
    def __init__(self, cog, viewer, guild_id, lang, slots, kind):
        super().__init__(timeout=900)
        self.viewer, self.guild_id = viewer, guild_id
        icons = symbols()
        s = lambda de, en: tr(lang, de, en)
        box = container(
            discord.ui.TextDisplay(
                f"## {icons['week' if kind == 'team' else 'booking']} {s('Schichtplanung', 'Shift planning') if kind == 'team' else s('Supporttermine', 'Support appointments')}"
            )
        )
        slots = sorted(
            (
                r
                for r in slots
                if r["status"] == "open" and r["data"]["start"] > time.time()
            ),
            key=lambda r: r["data"]["start"],
        )[:25]
        if slots:
            options = [
                discord.SelectOption(
                    label=r["data"]["title"][:100],
                    value=r["id"],
                    description=f"{r['data']['start_label']} · {r['data']['capacity']} {s('Plätze', 'places')}",
                    emoji=icons["week" if kind == "team" else "booking"],
                )
                for r in slots
            ]
            picker = discord.ui.Select(
                placeholder=s(
                    "Zeitfenster wählen und buchen", "Choose and book a time slot"
                ),
                options=options,
            )

            async def choose(interaction):
                await interaction.response.defer(ephemeral=True, thinking=True)
                try:
                    await service.change(
                        interaction.guild,
                        interaction.user,
                        "book",
                        {"id": picker.values[0]},
                    )
                    await interaction.followup.send(
                        view=semantic_card(
                            s("Gebucht", "Booked"),
                            s(
                                "Dein Platz wurde reserviert.",
                                "Your place has been reserved.",
                            ),
                            "booking",
                            tone="success",
                        ),
                        ephemeral=True,
                    )
                except (ValueError, PermissionError) as error:
                    await interaction.followup.send(
                        view=StatusCard(
                            s("Buchung", "Booking"), str(error), tone="warning"
                        ),
                        ephemeral=True,
                    )

            picker.callback = choose
            box.add_item(discord.ui.ActionRow(picker))
        else:
            box.add_item(
                discord.ui.TextDisplay(
                    s(
                        "Keine zukünftigen Zeitfenster verfügbar.",
                        "No future time slots available.",
                    )
                )
            )
        if dashboard_url():
            box.add_item(
                discord.ui.ActionRow(
                    discord.ui.Button(
                        label=s(
                            "Planung und meine Buchungen", "Planning and my bookings"
                        ),
                        emoji=icons["dashboard"],
                        url=f"{dashboard_url()}/dashboard/operations?server={guild_id}&area={kind}",
                    )
                )
            )
        self.add_item(box)

    async def on_error(self, interaction, error, item):
        log.exception("Planning interaction failed", exc_info=error)
        message = StatusCard(
            "CloudTIX",
            tr(
                interaction.locale,
                "Die Aktion konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
                "The action could not be completed. Please try again.",
            ),
            tone="warning",
        )
        if interaction.response.is_done():
            await interaction.followup.send(view=message, ephemeral=True)
        else:
            await interaction.response.send_message(view=message, ephemeral=True)

    async def interaction_check(self, interaction):
        return (
            interaction.user.id == self.viewer and interaction.guild_id == self.guild_id
        )


class Planning(commands.Cog):
    teamplan = app_commands.Group(
        name="teamplan", description="Plan shifts, exchanges and handovers"
    )
    supportdesk = app_commands.Group(
        name="supportdesk", description="Support specialties and appointments"
    )

    def __init__(self, bot):
        self.bot = bot

    async def cog_load(self):
        self.reminders.start()

    async def cog_unload(self):
        self.reminders.cancel()

    async def reply_action(self, inter, action, data):
        await inter.response.defer(ephemeral=True, thinking=True)
        try:
            result = await service.change(inter.guild, inter.user, action, data)
            label = tr(inter.locale, "Gespeichert", "Saved")
            symbol = (
                "swap"
                if action.startswith("swap_")
                else "handover"
                if "handover" in action
                else "booking"
            )
            await inter.followup.send(
                view=semantic_card(
                    label, f"{label}.\n`{result.get('id', '')}`", symbol, tone="success"
                ),
                ephemeral=True,
                allowed_mentions=discord.AllowedMentions.none(),
            )
        except (ValueError, PermissionError) as error:
            await inter.followup.send(
                view=StatusCard("CloudTIX", str(error), tone="warning"),
                ephemeral=True,
                allowed_mentions=discord.AllowedMentions.none(),
            )

    async def board(self, inter, area):
        if inter.guild is None:
            return await inter.response.send_message(
                view=StatusCard(
                    "CloudTIX", "Use this command in your server.", tone="warning"
                ),
                ephemeral=True,
            )
        await inter.response.defer(ephemeral=True, thinking=True)
        try:
            if area == "team" and not (
                await service.shifts.manager(inter.user)
                or await service.shifts.eligible(inter.user)
            ):
                raise PermissionError("A team role is required.")
            data = await service.state(inter.guild, inter.user, area)
            kind = "shift_slot" if area == "team" else "appointment"
            from datetime import datetime

            for r in data[kind]:
                r["data"]["start_label"] = datetime.fromtimestamp(
                    r["data"]["start"], service.ZONE
                ).strftime("%d.%m.%Y %H:%M")
            await inter.followup.send(
                view=SlotPicker(
                    self, inter.user.id, inter.guild_id, inter.locale, data[kind], area
                ),
                ephemeral=True,
                allowed_mentions=discord.AllowedMentions.none(),
            )
        except (ValueError, PermissionError) as error:
            await inter.followup.send(
                view=StatusCard("CloudTIX", str(error), tone="warning"), ephemeral=True
            )

    @teamplan.command(name="view", description="Browse future shifts and book a place")
    @app_commands.guild_only()
    async def view(self, inter: discord.Interaction):
        await self.board(inter, "team")

    @teamplan.command(name="swap", description="Offer your booked shift for exchange")
    @app_commands.guild_only()
    async def swap(self, inter: discord.Interaction, booking_id: str):
        await self.reply_action(inter, "swap_offer", {"id": booking_id})

    @teamplan.command(name="accept", description="Accept an offered shift exchange")
    @app_commands.guild_only()
    async def accept(self, inter: discord.Interaction, exchange_id: str):
        await self.reply_action(inter, "swap_accept", {"id": exchange_id})

    @teamplan.command(name="cancel", description="Cancel your future shift booking")
    @app_commands.guild_only()
    async def cancel(self, inter: discord.Interaction, booking_id: str):
        await self.reply_action(inter, "booking_cancel", {"id": booking_id})

    @teamplan.command(
        name="end", description="End your shift and save a handover together"
    )
    @app_commands.guild_only()
    async def end(self, inter: discord.Interaction, note: str, cases: str = ""):
        await self.reply_action(inter, "end_handover", {"note": note, "cases": cases})
        cog = self.bot.get_cog("TeamOperations")
        if cog:
            await cog.refresh_panel(inter.guild)

    @teamplan.command(
        name="goal", description="Show your weekly duty target and progress"
    )
    @app_commands.guild_only()
    async def goal(self, inter: discord.Interaction):
        await inter.response.defer(ephemeral=True, thinking=True)
        async with store.connection() as db:
            progress = await service.progress(inter.guild, inter.user, db)
        from utils.shift_stats import duration

        content = f"{duration(progress['active_seconds'], inter.locale)} / {duration(progress['target_seconds'], inter.locale)}"
        reached = progress["percent"] is not None and progress["percent"] >= 100
        if reached:
            content += "\n" + tr(
                inter.locale, "Wochenziel erreicht!", "Weekly goal achieved!"
            )
        await inter.followup.send(
            view=semantic_card(
                tr(inter.locale, "Mein Wochenziel", "My weekly goal"),
                content,
                "goal" if reached else "stats",
                tone="success" if reached else "info",
            ),
            ephemeral=True,
        )

    @teamplan.command(name="handover", description="Add a handover to an ended shift")
    @app_commands.guild_only()
    async def handover(
        self, inter: discord.Interaction, session_id: int, note: str, cases: str = ""
    ):
        await self.reply_action(
            inter,
            "handover_create",
            {"session_id": session_id, "note": note, "cases": cases},
        )

    @teamplan.command(
        name="acknowledge", description="Accept a handover during your active shift"
    )
    @app_commands.guild_only()
    async def acknowledge(self, inter: discord.Interaction, handover_id: str):
        await self.reply_action(inter, "handover_ack", {"id": handover_id})

    @supportdesk.command(
        name="appointments", description="Browse and book support appointments"
    )
    @app_commands.guild_only()
    async def appointments(self, inter: discord.Interaction):
        await self.board(inter, "support")

    @supportdesk.command(
        name="cancel", description="Cancel your support appointment booking"
    )
    @app_commands.guild_only()
    async def cancel_support(self, inter: discord.Interaction, booking_id: str):
        await self.reply_action(inter, "booking_cancel", {"id": booking_id})

    @supportdesk.command(
        name="specialty",
        description="Choose your specialty before joining voice support",
    )
    @app_commands.guild_only()
    async def specialty(self, inter: discord.Interaction):
        from utils.support_specialties import TopicPicker

        await inter.response.defer(ephemeral=True, thinking=True)
        async with store.connection() as db:
            topics = [
                r
                for r in await store.items(db, inter.guild_id, "topic")
                if r["data"]["active"]
            ]
        await inter.followup.send(
            view=TopicPicker(inter.user.id, inter.guild_id, topics, inter.locale),
            ephemeral=True,
        )

    @app_commands.command(
        name="appeal",
        description="Submit an appeal for your moderation case, including in DMs",
    )
    async def appeal(
        self, inter: discord.Interaction, server_id: str, case_id: str, reason: str
    ):
        guild = self.bot.get_guild(int(server_id)) if server_id.isdigit() else None
        if guild is None:
            return await inter.response.send_message(
                view=semantic_card(
                    "Appeal", "Server unavailable.", "review", tone="warning"
                ),
                ephemeral=True,
            )
        await inter.response.defer(ephemeral=True, thinking=True)
        try:
            result = await service.change(
                guild, inter.user, "appeal_create", {"id": case_id, "reason": reason}
            )
            await inter.followup.send(
                view=semantic_card(
                    "Appeal",
                    f"Your appeal has been saved.\n`{result['id']}`",
                    "review",
                    tone="success",
                ),
                ephemeral=True,
            )
        except (ValueError, PermissionError) as error:
            await inter.followup.send(
                view=semantic_card("Appeal", str(error), "review", tone="warning"),
                ephemeral=True,
            )

    @tasks.loop(seconds=60)
    async def reminders(self):
        for guild in self.bot.guilds:
            try:
                await self.remind(guild)
            except Exception:
                log.exception("Planning reminders failed for guild %s", guild.id)

    @reminders.before_loop
    async def ready(self):
        await self.bot.wait_until_ready()

    async def remind(self, guild):
        now = time.time()
        deliveries = []
        async with store.connection(write=True) as db:
            # Only successful reservations get reminders, not cancelled slots.
            rows = await (
                await db.execute(
                    "SELECT b.*,i.data,i.kind FROM operation_bookings b JOIN operation_items i ON i.id=b.slot_id WHERE b.guild_id=? AND b.status='booked' AND b.reminder='' AND i.status='open' AND json_extract(i.data,'$.start')>? AND json_extract(i.data,'$.start')<=?",
                    (guild.id, now, now + 900),
                )
            ).fetchall()
            import json

            for r in rows:
                d = json.loads(r["data"])
                module = "shifts" if r["kind"] == "shift_slot" else "supportqueue"
                if (
                    guild_modules.is_enabled(guild.id, module)
                    and now < d["start"] <= now + 900
                ):
                    await db.execute(
                        "UPDATE operation_bookings SET reminder='claimed' WHERE id=? AND reminder=''",
                        (r["id"],),
                    )
                    recipients = [r["user_id"]] + (
                        [d["staff_id"]] if r["kind"] == "appointment" else []
                    )
                    deliveries.append((r["id"], recipients, d))
            for row in await store.items(db, guild.id, "probation"):
                if (
                    row["status"] == "open"
                    and row["data"]["end"] <= now
                    and not row["data"].get("reminded")
                ):
                    await store.update(
                        db, row, "system", data={**row["data"], "reminded": True}
                    )
                    deliveries.append(
                        (
                            None,
                            [row["data"]["mentor_id"]],
                            {
                                "title": "Probation review due",
                                "start": row["data"]["end"],
                            },
                        )
                    )
        for booking_id, recipients, d in deliveries:
            outcome = "sent"
            for uid in recipients:
                try:
                    user = self.bot.get_user(int(uid)) or await self.bot.fetch_user(
                        int(uid)
                    )
                    lang = dm_preferences.language(uid)
                    title = tr(lang, "Erinnerung", "Reminder")
                    await user.send(
                        view=semantic_card(
                            title,
                            f"{discord.utils.escape_mentions(discord.utils.escape_markdown(d['title']))}\n{guild.name}\n<t:{int(d['start'])}:F>",
                            "booking" if booking_id else "review",
                            tone="info",
                        ),
                        allowed_mentions=discord.AllowedMentions.none(),
                    )
                except discord.HTTPException:
                    outcome = "failed"
                    log.info(
                        "Planning DM could not be delivered for guild %s", guild.id
                    )
            if booking_id:
                async with store.connection(write=True) as db:
                    await db.execute(
                        "UPDATE operation_bookings SET reminder=? WHERE id=? AND reminder='claimed'",
                        (outcome, booking_id),
                    )
