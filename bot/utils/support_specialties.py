"""Explicit support specialties selected before entering the waiting room."""

import discord
from utils import operations_store as store, operations
from utils.panels import container, StatusCard
from utils.shift_panel import symbols, tr


async def selected(guild_id, user_id):
    async with store.connection() as db:
        row = await (
            await db.execute(
                "SELECT * FROM operation_items WHERE guild_id=? AND kind='topic_choice' AND owner_id=?",
                (guild_id, str(user_id)),
            )
        ).fetchone()
        if row is None:
            return None
        choice = store.decode(row)
        try:
            topic = await store.get(db, guild_id, choice["data"]["topic_id"], "topic")
        except ValueError:
            return None
        return topic if topic["data"]["active"] else None


class TopicPicker(discord.ui.LayoutView):
    def __init__(self, user_id, guild_id, topics, language="en"):
        super().__init__(timeout=900)
        self.user_id, self.guild_id = user_id, guild_id
        icons = symbols()
        box = container(
            discord.ui.TextDisplay(
                f"## {icons['list']} {tr(language, 'Support-Fachgebiet', 'Support specialty')}"
            )
        )
        if topics:
            picker = discord.ui.Select(
                placeholder=tr(language, "Fachgebiet auswählen", "Choose a specialty"),
                options=[
                    discord.SelectOption(
                        label=r["data"]["name"][:100],
                        value=r["id"],
                        emoji=icons["list"],
                    )
                    for r in topics[:25]
                ],
            )

            async def choose(inter):
                await inter.response.defer(ephemeral=True, thinking=True)
                try:
                    await operations.change(
                        inter.guild,
                        inter.user,
                        "topic_select",
                        {"id": picker.values[0]},
                    )
                    await inter.followup.send(
                        view=StatusCard(
                            "Support",
                            tr(
                                inter.locale,
                                "Ausgewählt. Betritt jetzt den Support-Warteraum.",
                                "Selected. Now join the support waiting room.",
                            ),
                            tone="success",
                        ),
                        ephemeral=True,
                    )
                except ValueError as error:
                    await inter.followup.send(
                        view=StatusCard("Support", str(error), tone="warning"),
                        ephemeral=True,
                    )

            picker.callback = choose
            box.add_item(discord.ui.ActionRow(picker))
        else:
            box.add_item(
                discord.ui.TextDisplay(
                    tr(
                        language,
                        "Keine Fachgebiete eingerichtet.",
                        "No specialties configured.",
                    )
                )
            )
        self.add_item(box)

    async def interaction_check(self, inter):
        return inter.user.id == self.user_id and inter.guild_id == self.guild_id
