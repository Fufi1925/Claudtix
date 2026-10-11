"""Department tasks, immutable card snapshots and durable delayed deletion."""
import json
import time
import discord
from discord import app_commands
from discord.ext import commands, tasks
from utils import todo_store as store, todo_cards, guild_modules


class TodoButton(discord.ui.Button):
    def __init__(self, done=False):
        super().__init__(label="Erledigt", emoji="✓", style=discord.ButtonStyle.success, custom_id="cloudtix:todo:done", disabled=done)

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
                embed = interaction.message.embeds[0].copy() if interaction.message.embeds else discord.Embed(title="Aufgabe", description=row["task"])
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
        if not guild_modules.is_enabled(interaction.guild.id, "todo"):
            await interaction.followup.send("Das To-do-Modul ist deaktiviert.", ephemeral=True)
            return
        settings = await store.settings(interaction.guild.id)
        roles = {str(role.id) for role in interaction.user.roles}
        allowed = any(mapping["creator_role_id"] in roles and str(abteilung.id) in mapping["department_role_ids"] for mapping in settings["mappings"])
        if not allowed:
            await interaction.followup.send("Deine Ersteller-Rolle ist dieser Abteilung nicht zugeordnet. Die Serververwaltung kann die Zuordnung im Dashboard einstellen.", ephemeral=True)
            return
        channel = interaction.guild.get_channel(int(settings["channel_id"])) if settings["channel_id"] else None
        if not isinstance(channel, discord.TextChannel):
            await interaction.followup.send("Im Dashboard muss zuerst ein gültiger To-do-Kanal ausgewählt werden.", ephemeral=True)
            return
        permission = channel.permissions_for(interaction.guild.me)
        if not (permission.view_channel and permission.send_messages and permission.embed_links):
            await interaction.followup.send("CloudTIX benötigt im To-do-Kanal die Rechte zum Lesen, Senden und Einbetten.", ephemeral=True)
            return
        context = {"title": titel or "Neue Aufgabe", "task": aufgabe, "description": aufgabe, "department": abteilung.mention, "creator": interaction.user.display_name, "author": interaction.user.mention, "guild": interaction.guild.name, "guild.id": str(interaction.guild.id), "guild.icon": str(interaction.guild.icon.url) if interaction.guild.icon else "", "memberCount": interaction.guild.member_count or 0}
        try:
            payload = todo_cards.render(settings, context, TodoButton)
            todo_cards.render(settings, {**context, "completed_by": "X" * 80}, TodoButton, done=True)
            message = await channel.send(**payload, allowed_mentions=discord.AllowedMentions.none())
            try:
                await store.add(message, abteilung.id, interaction.user.id, aufgabe, context, {key: settings.get(key) for key in ("card", "custom_embed", "title", "description", "color")})
            except Exception:
                try:
                    await message.delete()
                except discord.HTTPException:
                    await message.edit(view=None)
                raise
        except ValueError as exc:
            await interaction.followup.send(str(exc), ephemeral=True)
            return
        except Exception:
            await interaction.followup.send("Die Aufgabe konnte nicht gespeichert und veröffentlicht werden. Prüfe die Kanalrechte oder versuche es später erneut.", ephemeral=True)
            return
        await interaction.followup.send(f"Aufgabe erstellt: {message.jump_url}", ephemeral=True)
