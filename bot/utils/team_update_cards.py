"""Native Components V2 cards; the dashboard has its own presentation."""
import discord
from utils.panels import container
from utils.team_update_copy import footer


class TeamUpdateCard(discord.ui.LayoutView):
    def __init__(self, title, text, *, language, accent, thumbnail_url=None, image_url=None):
        super().__init__(timeout=None)
        heading = discord.ui.TextDisplay('## ' + title) if title else None
        body = discord.ui.TextDisplay(text or '—')
        if thumbnail_url:
            top = discord.ui.Section(heading or body, accessory=discord.ui.Thumbnail(thumbnail_url))
            items = [top, body] if heading else [top]
        else:
            items = [heading, body]
        if image_url:
            items.append(discord.ui.MediaGallery(discord.MediaGalleryItem(image_url)))
        signature = discord.ui.TextDisplay('-# ' + footer(language))
        items += [discord.ui.Separator(), signature]
        self.add_item(container(*items, accent_color=accent))
        # Already localized. Keep names, reasons and server-authored copy exact.
        for item in (heading, body, signature):
            if item is not None: item._university_dm_custom_copy = True
