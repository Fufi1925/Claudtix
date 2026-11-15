"""Owner notifications for committed partnerships; no live sends in tests."""
from utils import guild_owner
import asyncio
import logging

import discord
from utils import guild_locale, partnership_store as store
from utils.application_emojis import load_collection
from utils.links import dashboard_url, PUBLIC_WEBSITE_URL

LOG = logging.getLogger(__name__)


def guild(bot, guild_id):
    # This is a central, cross-server workflow. Read fleet metadata without
    # borrowing a custom bot's token or dispatching foreign guild HTTP calls.
    connection = getattr(bot, "_connection", None)
    return connection._get_guild(int(guild_id)) if connection and hasattr(connection, "_get_guild") else bot.get_guild(int(guild_id))


def card(row, language):
    de = language == "de"
    t = lambda german, english: german if de else english
    icon = load_collection()
    titles = {
        "requested": ("Neue Partnerschaftsanfrage", "New partnership request"),
        "accepted": ("Partnerschaft angenommen", "Partnership accepted"),
        "active": ("Partnerschaft bestätigt", "Partnership confirmed"),
        "rejected": ("Partnerschaft abgelehnt", "Partnership declined"),
        "cancelled": ("Partnerschaftsanfrage zurückgezogen", "Partnership request withdrawn"),
        "ended": ("Partnerschaft beendet", "Partnership ended"),
    }
    other_key = "target" if row["guild_id"] == row["source_id"] else "source"
    name = discord.utils.escape_mentions(discord.utils.escape_markdown(row[other_key + "_name"]))
    titles_pair = titles[row["event"]]
    text = f"## {icon['partner_check'] if row['event'] in {'accepted','active'} else icon['partner_announcement']} {t(*titles_pair)}\n"
    text += t(f"**Server:** {name}\n**Server-ID:** `{row[other_key + '_id']}`", f"**Server:** {name}\n**Server ID:** `{row[other_key + '_id']}`")
    if row["event"] == "requested":
        text += "\n\n" + t("Dieser Server möchte eine Partnerschaft mit euch eingehen. Du kannst die Anfrage im Dashboard annehmen oder ablehnen.", "This server would like to partner with your server. Accept or decline the request in the dashboard.")
    elif row["event"] == "accepted":
        text += "\n\n" + t("Die Anfrage wurde angenommen. Der anfragende Server muss die Partnerschaft jetzt noch im Dashboard bestätigen.", "The request was accepted. The requesting server must now confirm the partnership in the dashboard.")
    elif row["event"] == "active":
        text += "\n\n" + t("Beide Server haben zugestimmt. Eure Partnerschaft ist jetzt aktiv.", "Both servers have agreed. Your partnership is now active.")
    if row["message"]:
        quoted = discord.utils.escape_mentions(discord.utils.escape_markdown(row["message"]))
        text += "\n\n" + t("**Nachricht:**", "**Message:**") + "\n" + "\n".join("> " + line for line in quoted.splitlines())
    view = discord.ui.LayoutView(timeout=None)
    # Copy is explicitly localized above; preserve user text and custom emojis.
    view._university_dm_custom_copy = True
    box = discord.ui.Container(accent_colour=discord.Colour(0x737373))
    box.add_item(discord.ui.TextDisplay(text))
    box.add_item(discord.ui.Separator())
    buttons = discord.ui.ActionRow()
    buttons.add_item(discord.ui.Button(style=discord.ButtonStyle.link, label=t("Im Dashboard verwalten", "Manage in dashboard"), emoji=icon["partner_settings"], url=(dashboard_url() or PUBLIC_WEBSITE_URL) + f"/dashboard/guild/{row['guild_id']}/partnerships"))
    invite = row[other_key + "_invite"]
    if invite:
        buttons.add_item(discord.ui.Button(style=discord.ButtonStyle.link, label=t("Partner-Server ansehen", "View partner server"), emoji=icon["partner_link"], url=invite))
    box.add_item(buttons)
    view.add_item(box)
    return view


async def deliver(bot, request_id):
    rows = await store.claim_notifications(request_id)

    async def send(row):
        try:
            target = guild(bot, row["guild_id"])
            if not target:
                await store.delivery_result(row["id"], "failed", "server_unavailable")
                return
            async with asyncio.timeout(8):
                recipient = target.get_channel(int(row["channel_id"])) if row["destination"] == "channel" else await guild_owner.recipient(bot, target)
                if recipient is None:
                    await store.delivery_result(row["id"], "failed", "channel_unavailable")
                    return
                with guild_locale.scope(target.id):
                    await recipient.send(view=card(row, guild_locale.language(target.id)), allowed_mentions=discord.AllowedMentions.none())
        except discord.Forbidden:
            await store.delivery_result(row["id"], "failed", "channel_unavailable" if row["destination"] == "channel" else "dm_blocked")
        except (discord.HTTPException, TimeoutError):
            # A timeout can occur after Discord accepted a DM. Do not blindly
            # retry and duplicate it; the dashboard shows the uncertain result.
            await store.delivery_result(row["id"], "unknown", "delivery_uncertain")
        except Exception:
            LOG.exception("Partnership owner notification failed")
            await store.delivery_result(row["id"], "failed", "delivery_failed")
        else:
            await store.delivery_result(row["id"], "sent")

    await asyncio.gather(*(send(row) for row in rows))
