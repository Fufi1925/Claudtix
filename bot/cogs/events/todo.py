"""Department tasks, immutable card snapshots and durable delayed deletion."""
from utils.message_style import as_embed
import json
import time
import discord
from discord import app_commands
from discord.ext import commands, tasks
from utils import todo_store as store, todo_cards, guild_modules


class TodoButton(discord.ui.Button):
    def __init__(self, done=False):
        # U+2713 is a text check mark, not a Discord emoji. Sending it as
        # an emoji makes Discord reject the entire task card.
        super().__init__(label="Erledigt", style=discord.ButtonStyle.success, custom_id="cloudtix:todo:done", disabled=done)

    async def callback(self, interaction):
        await complete_task(interaction)


class TodoView(discord.ui.View):
    def __init__(self):
        super().__init__(timeout=None)
        self.add_item(TodoButton())


async def complete_task(interaction):
    if not interaction.guild or not interaction.message or not isinstance(interaction.user, discord.Member):
        return
    await interaction.response.defer(ephemeral=True)
    row = await store.get(interaction.message.id)
    if not row or row["guild_id"] != str(interaction.guild.id):
        await interaction.followup.send("Diese Aufgabe ist nicht mehr verfügbar.", ephemeral=True)
        return
    if not guild_modules.is_enabled(interaction.guild.id, "todo"):
        await interaction.followup.send("Das To-do-Modul ist deaktiviert.", ephemeral=True)
        return
    member = interaction.user
    if not (member.guild_permissions.manage_guild or str(member.id) == row["creator_id"] or any(str(role.id) == row["department_id"] for role in member.roles)):
        await interaction.followup.send("Nur die zugewiesene Abteilung, der Ersteller oder die Serververwaltung kann diese Aufgabe erledigen.", ephemeral=True)
        return
    if not await store.claim(interaction.message.id, interaction.guild.id, member.id):
        await interaction.followup.send("Diese Aufgabe ist bereits erledigt oder wird gerade abgeschlossen.", ephemeral=True)
        return
    try:
        settings = await store.settings(interaction.guild.id)
        delay = int(settings.get("delete_delay_minutes", 0)) * 60 if settings["delete_completed"] else 0
        if settings["delete_completed"] and not delay:
            await interaction.message.delete()
            await store.finish(interaction.message.id, deleted=True)
        else:
            snapshot = json.loads(row.get("card_json") or "{}")
            if snapshot:
                context = json.loads(row.get("context_json") or "{}")
                context["completed_by"] = member.display_name
                payload = todo_cards.render(snapshot, context, TodoButton, done=True)
            else:
                # Existing task cards keep their original embed content.
                embed = as_embed(interaction.message)
                embed.title = embed.title or "Aufgabe"
                embed.description = embed.description or row["task"]
                embed.color = discord.Color.green()
                embed.set_footer(text=f"Erledigt von {member.display_name}"[:200])
                view = discord.ui.View(timeout=None)
                view.add_item(TodoButton(True))
                payload = {"embed": embed, "view": view}
            await interaction.message.edit(**payload, allowed_mentions=discord.AllowedMentions.none())
            await store.finish(interaction.message.id, delete_at=int(time.time()) + delay if delay else 0)
    except discord.NotFound:
        await store.finish(interaction.message.id, deleted=True)
    except Exception:
        await store.finish(interaction.message.id, failed=True)
        await interaction.followup.send("Die Aufgabenkarte konnte nicht aktualisiert werden. Prüfe CloudTIXs Kanalrechte und versuche es erneut.", ephemeral=True)
        return
    await interaction.followup.send("Aufgabe erledigt. Danke!", ephemeral=True)


class Todo(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.view = TodoView()

    async def cog_load(self):
        await store.recover()
        self.bot.add_view(self.view)
        self.deletion_worker.start()

    async def cog_unload(self):
        self.deletion_worker.cancel()
        self.view.stop()

    @tasks.loop(seconds=15)
    async def deletion_worker(self):
        try:
            rows = await store.due()
        except Exception:
            return
        for row in rows:
            from utils.custom_bots import owns
            if not owns(row["guild_id"], getattr(self.bot.user, "id", None)):
                continue
            try:
                guild = self.bot.get_guild(int(row["guild_id"]))
                channel = guild.get_channel(int(row["channel_id"])) if guild else None
                if not isinstance(channel, discord.TextChannel):
                    await store.deletion_result(row["message_id"], False)
                    continue
                try:
                    await channel.get_partial_message(int(row["message_id"])).delete()
                except discord.NotFound:
                    pass
                await store.deletion_result(row["message_id"], True)
            except Exception:
                try:
                    await store.deletion_result(row["message_id"], False)
                except Exception:
                    pass

    @deletion_worker.before_loop
    async def before_deletion_worker(self):
        await self.bot.wait_until_ready()

    @app_commands.command(name="todo", description="Erstelle eine Aufgabe für eine zugewiesene Abteilung.")
    @app_commands.guild_only()
    @app_commands.checks.cooldown(1, 5, key=lambda i: (i.guild_id, i.user.id))
    @app_commands.describe(abteilung="Die Rolle der zuständigen Abteilung", aufgabe="Was soll erledigt werden?", titel="Optionaler Titel für die Aufgabenkarte")
    async def todo(self, interaction: discord.Interaction, abteilung: discord.Role, aufgabe: app_commands.Range[str, 1, 1500], titel: app_commands.Range[str, 1, 200] | None = None):
        await interaction.response.defer(ephemeral=True)
        if not interaction.guild or not isinstance(interaction.user, discord.Member):
            return
        from utils import todo_publish
        try:
            message = await todo_publish.publish(interaction.guild, interaction.user, abteilung, aufgabe, titel)
        except ValueError as exc:
            await interaction.followup.send(str(exc), ephemeral=True)
            return
        except todo_publish.UnknownDelivery:
            await interaction.followup.send("Die Zustellung konnte nicht sicher bestätigt werden. Prüfe zuerst den To-do-Kanal, bevor du erneut sendest.", ephemeral=True)
            return
        except Exception:
            await interaction.followup.send("Die Aufgabe konnte nicht veröffentlicht werden. Versuche es später erneut.", ephemeral=True)
            return
        await interaction.followup.send(f"Aufgabe erstellt: {message.jump_url}", ephemeral=True)
