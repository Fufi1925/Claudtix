"""Department task creation and persistent, authorized completion buttons."""
import discord
from discord import app_commands
from discord.ext import commands
from utils import todo_store as store, guild_modules


class TodoView(discord.ui.View):
    def __init__(self):
        super().__init__(timeout=None)

    @discord.ui.button(label="Erledigt", emoji="✓", style=discord.ButtonStyle.success, custom_id="cloudtix:todo:done")
    async def complete(self, interaction: discord.Interaction, button: discord.ui.Button):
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
            if settings["delete_completed"]:
                await interaction.message.delete()
                await store.finish(interaction.message.id, deleted=True)
            else:
                embed = interaction.message.embeds[0].copy() if interaction.message.embeds else discord.Embed(title="Aufgabe")
                embed.color = discord.Color.green()
                embed.set_footer(text=f"Erledigt von {member.display_name}"[:200])
                disabled = TodoView()
                for item in disabled.children:
                    item.disabled = True
                    item.label = "Erledigt"
                await interaction.message.edit(embed=embed, view=disabled, allowed_mentions=discord.AllowedMentions.none())
                await store.finish(interaction.message.id)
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

    async def cog_unload(self):
        self.view.stop()

    @app_commands.command(name="todo", description="Erstelle eine Aufgabe für eine zugewiesene Abteilung.")
    @app_commands.guild_only()
    @app_commands.checks.cooldown(1, 5, key=lambda i: (i.guild_id, i.user.id))
    @app_commands.describe(abteilung="Die Rolle der zuständigen Abteilung", aufgabe="Was soll erledigt werden?")
    async def todo(self, interaction: discord.Interaction, abteilung: discord.Role, aufgabe: app_commands.Range[str, 1, 1500]):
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
        replacements = {"{task}": aufgabe, "{department}": abteilung.name, "{creator}": interaction.user.display_name}
        def render(value):
            for key, text in replacements.items():
                value = value.replace(key, text)
            return value
        embed = discord.Embed(title=render(settings["title"])[:256] if settings["custom_embed"] else "Neue Aufgabe", description=render(settings["description"])[:4096] if settings["custom_embed"] else aufgabe, color=int(settings["color"].lstrip("#"), 16))
        embed.add_field(name="Abteilung", value=abteilung.mention)
        embed.add_field(name="Erstellt von", value=interaction.user.mention)
        embed.set_footer(text="CloudTIX · To-do")
        try:
            message = await channel.send(embed=embed, view=TodoView(), allowed_mentions=discord.AllowedMentions.none())
            try:
                await store.add(message, abteilung.id, interaction.user.id, aufgabe)
            except Exception:
                # A card without its durable record must not keep an active button.
                try:
                    await message.delete()
                except discord.HTTPException:
                    await message.edit(view=None)
                raise
        except Exception:
            await interaction.followup.send("Die Aufgabe konnte nicht gespeichert und veröffentlicht werden. Prüfe die Kanalrechte oder versuche es später erneut.", ephemeral=True)
            return
        await interaction.followup.send(f"Aufgabe erstellt: {message.jump_url}", ephemeral=True)
