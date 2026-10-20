"""Validated task designs and the single renderer for open/completed cards."""
from utils import message_colors
import json
import re
from urllib.parse import urlparse
import discord
from utils import message_builder

VARIABLES = {"title", "description", "task", "department", "creator", "author", "guild", "guild.id", "guild.icon", "memberCount", "status"}
SAMPLE = {key: "Beispiel" for key in VARIABLES}
SAMPLE.update(task="Aufgabe bearbeiten", description="Aufgabe bearbeiten", status="Offen")
SAMPLE["guild.icon"] = "https://cdn.discordapp.com/embed/avatars/0.png"


def replace(text, context):
    # Single pass: task contents cannot inject a second variable expansion.
    return re.sub(r"\{([A-Za-z.]+)\}", lambda match: str(context.get(match[1], match[0])), str(text or ""))


def good_url(value):
    try:
        url = urlparse(value)
        return url.scheme in {"https", "http"} and bool(url.hostname) and not url.username and not url.password
    except (ValueError, TypeError):
        return False


def validate(card):
    if card is None:
        return
    if not isinstance(card, dict) or card.get("kind") not in {"embed", "v2"} or len(json.dumps(card)) > 20000:
        raise ValueError("Ungültiges Aufgabenlayout.")
    if card["kind"] == "embed":
        embed = card.get("embed")
        if not isinstance(embed, dict):
            raise ValueError("Die Embed-Daten fehlen.")
        if not any(variable in str(embed.get("description", "")) for variable in ("{task}", "{description}")):
            raise ValueError("Die Beschreibung muss {task} oder {description} enthalten.")
        problems = message_builder.validate({"kind": "embed", "embed": {key: replace(value, SAMPLE) if isinstance(value, str) else value for key, value in embed.items()}})
        if problems:
            raise ValueError(" ".join(problems))
        for field in ("image", "thumbnail", "author_icon", "footer_icon"):
            if embed.get(field) and embed[field] != "{guild.icon}" and not good_url(embed[field]):
                raise ValueError("Bilder benötigen gültige HTTP(S)-Links ohne Zugangsdaten.")
        if len(embed.get("fields") or []) > 20:
            raise ValueError("Maximal 20 eigene Embed-Felder sind erlaubt.")
    else:
        blocks = card.get("blocks")
        if not isinstance(blocks, list) or not 2 <= len(blocks) <= 14:
            raise ValueError("Ein Layout benötigt 2 bis 14 Bausteine.")
        kinds = [block.get("type") for block in blocks if isinstance(block, dict)]
        if len(kinds) != len(blocks) or kinds.count("status") != 1 or kinds.count("done") != 1:
            raise ValueError("Status und Erledigt-Knopf müssen jeweils genau einmal vorhanden sein.")
        if not any(any(variable in str(block.get("text", "")) for variable in ("{task}", "{description}")) for block in blocks if block["type"] in {"text", "section"}):
            raise ValueError("Ein Textbaustein muss {task} oder {description} enthalten.")
        for block in blocks:
            kind = block["type"]
            if kind not in {"text", "divider", "image", "buttons", "section", "file", "status", "done"}:
                raise ValueError("Unbekannter Baustein.")
            if kind in {"text", "section"} and (not isinstance(block.get("text"), str) or not 1 <= len(block["text"].strip()) <= 2000):
                raise ValueError("Textbausteine benötigen 1 bis 2000 Zeichen.")
            if kind in {"image", "file"} or kind == "section" and block.get("url"):
                if not good_url(block.get("url", "")) and not (kind != "file" and block.get("url") == "{guild.icon}"):
                    raise ValueError("Medien und Datei-Links benötigen gültige HTTP(S)-Links.")
            if kind == "buttons":
                buttons = block.get("buttons")
                if not isinstance(buttons, list) or not 1 <= len(buttons) <= 5:
                    raise ValueError("Eine Link-Zeile benötigt 1 bis 5 Knöpfe.")
                for button in buttons:
                    if not isinstance(button, dict) or not 1 <= len(str(button.get("label", ""))) <= 80 or not good_url(button.get("url", "")):
                        raise ValueError("Link-Knöpfe benötigen eine Beschriftung und einen gültigen Link.")
        if len(str(card.get("footer", ""))) > 300:
            raise ValueError("Die Fußzeile darf höchstens 300 Zeichen enthalten.")
    # Validate the real Discord component count and mandatory additions at save
    # time. Real task text is checked again before publishing.
    render({"card": card, "custom_embed": True, "color": "#9CACE1"}, SAMPLE,
           lambda done: discord.ui.Button(label="Erledigt", custom_id="cloudtix:todo:done"), False)
    render({"card": card, "custom_embed": True, "color": "#9CACE1"}, {**SAMPLE, "completed_by": "X" * 80},
           lambda done: discord.ui.Button(label="Erledigt", custom_id="cloudtix:todo:done"), True)


def render(settings, context, button_factory, done=False):
    card = settings.get("card") if settings.get("custom_embed") else None
    status = "Erledigt" if done else "Offen"
    context = {**context, "status": status}
    try:
        color = None if message_colors.is_none(settings.get("color")) else 0x57b879 if done else int(settings.get("color", "#9CACE1").lstrip("#"), 16)
        if color is not None and not 0 <= color <= 0xFFFFFF:
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise ValueError("Die gespeicherte Aufgabenfarbe ist ungültig. Wähle eine gültige Hex-Farbe und speichere die Einstellungen.") from None
    if not card or card.get("kind") == "embed":
        values = card.get("embed", {}) if card else {
            "title": settings.get("title", "Neue Aufgabe") if settings.get("custom_embed") else "{title}",
            "description": settings.get("description", "{task}") if settings.get("custom_embed") else "{task}",
            "footer_text": "CloudTIX · To-do",
        }
        values = {key: replace(value, context) if isinstance(value, str) else value for key, value in values.items()}
        values["fields"] = [{**field, "name": replace(field.get("name"), context), "value": replace(field.get("value"), context)} for field in values.get("fields") or []]
        if len(values["fields"]) > 22:
            raise ValueError("Die Aufgabenkarte hat zu viele eigene Felder. Drei Plätze werden für Status, Abteilung und Ersteller benötigt.")
        values["color"] = "none" if color is None else f"#{color:06x}"
        if len(str(values.get("author_name") or "")) > 256 or len(str(values.get("footer_text") or "")) > 2048:
            raise ValueError("Autor oder Fußzeile der ausgefüllten Aufgabenkarte ist zu lang. Kürze das Layout.")
        for field in ("image", "thumbnail", "author_icon", "footer_icon"):
            if values.get(field) and not good_url(values[field]):
                raise ValueError("Die ausgefüllten Bild-Adressen benötigen gültige HTTP(S)-Links ohne Zugangsdaten.")
        problems = message_builder.validate({"kind": "embed", "embed": values})
        if problems:
            raise ValueError("Die ausgefüllte Aufgabenkarte ist zu lang. Kürze die Nachricht oder das Layout.")
        embed = message_builder.build_embed(values)
        embed.add_field(name="Status", value=status)
        embed.add_field(name="Abteilung", value=context.get("department", "—"))
        embed.add_field(name="Erstellt von", value=context.get("author", "—"))
        if done:
            embed.set_footer(text=f"Erledigt von {context.get('completed_by', 'deinem Team')}"[:200])
        if len(embed) > 6000:
            raise ValueError("Die Aufgabenkarte überschreitet die Discord-Textgrenze. Kürze den Embed.")
        view = discord.ui.View(timeout=None)
        view.add_item(button_factory(done))
        return {"embed": embed, "view": view}
    view = discord.ui.LayoutView(timeout=None)
    container = discord.ui.Container(accent_color=message_colors.discord_colour(color))
    total_text = 0
    for block in card.get("blocks", []):
        kind = block["type"]
        text = replace(block.get("text", ""), context)
        if kind in {"text", "section"}:
            if not text.strip():
                raise ValueError("Ein ausgefüllter Textbaustein ist leer. Ergänze Text oder entferne den Baustein.")
            total_text += len(text)
            if kind == "section" and block.get("url"):
                image_url = replace(block["url"], context)
                if good_url(image_url):
                    container.add_item(discord.ui.Section(discord.ui.TextDisplay(text), accessory=discord.ui.Thumbnail(image_url)))
                else:
                    container.add_item(discord.ui.TextDisplay(text))
            else:
                container.add_item(discord.ui.TextDisplay(text))
        elif kind == "divider":
            container.add_item(discord.ui.Separator())
        elif kind == "image":
            image_url = replace(block["url"], context)
            if good_url(image_url):
                container.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(image_url)))
        elif kind == "file":
            text = f"[{str(block.get('label') or 'Datei öffnen')[:80]}]({block['url']})"
            total_text += len(text)
            container.add_item(discord.ui.TextDisplay(text))
        elif kind == "buttons":
            container.add_item(discord.ui.ActionRow(*[discord.ui.Button(label=replace(button["label"], context)[:80], url=button["url"]) for button in block["buttons"]]))
        elif kind == "status":
            text = f"**{status}**\nAbteilung: {context.get('department', '—')}\nErstellt von: {context.get('author', '—')}"
            if done:
                text += f"\nErledigt von: {context.get('completed_by', 'deinem Team')}"
            total_text += len(text)
            container.add_item(discord.ui.TextDisplay(text))
        elif kind == "done":
            container.add_item(discord.ui.ActionRow(button_factory(done)))
    footer = replace(card.get("footer", "CloudTIX · To-do"), context)
    if footer:
        total_text += len(footer) + 3
        container.add_item(discord.ui.TextDisplay(f"-# {footer}"))
    if total_text > 4000:
        raise ValueError("Die ausgefüllten Textbausteine überschreiten 4000 Zeichen. Kürze die Aufgabe oder das Layout.")
    view.add_item(container)
    if view.total_children_count > 40:
        raise ValueError("Das Layout enthält zu viele Bestandteile. Entferne einige Bausteine.")
    return {"view": view}
