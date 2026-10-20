"""Native Components V2 cards; the dashboard has its own presentation."""
import discord
from pathlib import Path
from utils.panels import container

FOOTER = Path(__file__).resolve().parent.parent / 'assets' / 'support-footer.gif'


class TeamUpdateCard(discord.ui.LayoutView):
    def __init__(self, title, text, *, language, accent, thumbnail_url=None, image_url=None, show_banner=True):
        super().__init__(timeout=None)
        self._university_dm_branded = True
        heading = discord.ui.TextDisplay('## ' + title) if title else None
        body = discord.ui.TextDisplay(text or '—')
        if thumbnail_url:
            top = discord.ui.Section(heading or body, accessory=discord.ui.Thumbnail(thumbnail_url))
            items = [top, body] if heading else [top]
        else:
            items = [heading, body]
        if image_url:
            items.append(discord.ui.MediaGallery(discord.MediaGalleryItem(image_url)))
        if show_banner:
            items += [discord.ui.Separator(), discord.ui.MediaGallery(discord.MediaGalleryItem('attachment://support-footer.gif'))]
        self.add_item(container(*items, accent_color=accent))
        # Already localized. Keep names, reasons and server-authored copy exact.
        for item in (heading, body):
            if item is not None: item._university_dm_custom_copy = True
