"""One bounded permission snapshot and acknowledgement for ticket controls."""
import asyncio
import logging
from types import SimpleNamespace

import discord
from utils import ticket_settings
from utils.ticket_cards import Panel, notice, GRAY
from utils.panels import from_view

log = logging.getLogger(__name__)


def from_context(ctx, operation):
    """Use the same action path for prefix commands, without faking an ACK."""
    async def send(*args, **kwargs):
        kwargs.pop('ephemeral', None)
        return await ctx.send(*args, **kwargs)
    return SimpleNamespace(guild=ctx.guild, guild_id=ctx.guild.id,
        channel=ctx.channel, channel_id=ctx.channel.id, user=ctx.author,
        data={'custom_id':operation}, extras={}, message=None,
        # Prefix messages have no Discord interaction deadline. Forms use
        # modal()'s real-button fallback and receive a real fresh interaction.
        response=SimpleNamespace(is_done=lambda:True), followup=SimpleNamespace(send=send))


def responded(interaction):
    return getattr(interaction.response, 'is_done', lambda: False)()


def response_lock(interaction):
    extras = getattr(interaction, 'extras', None)
    if extras is None:
        extras = interaction.extras = {}
    return extras.setdefault('_cloudtix_ticket_response_lock', asyncio.Lock())


async def defer(interaction, **kwargs):
    async with response_lock(interaction):
        if not responded(interaction):
            await interaction.response.defer(**kwargs)


async def reply(interaction, *args, **kwargs):
    async with response_lock(interaction):
        sender = interaction.followup.send if responded(interaction) else interaction.response.send_message
        if args and isinstance(args[0],str) and not kwargs.get('embed') and not kwargs.get('embeds'):
            content,*rest=args
            view=kwargs.get('view')
            if view is None:
                kwargs['view']=notice(content,guild_id=getattr(interaction,'guild_id',None));args=tuple(rest)
            elif isinstance(view,discord.ui.View) and not isinstance(view,discord.ui.LayoutView):
                kwargs['view']=from_view(view,content,title='Ticket',accent=GRAY);args=tuple(rest)
        return await sender(*args, **kwargs)


async def modal(interaction, form):
    async with response_lock(interaction):
        if not responded(interaction):
            return await interaction.response.send_modal(form)
    view = discord.ui.View(timeout=300)
    button = discord.ui.Button(label="Formular öffnen", style=discord.ButtonStyle.primary)
    async def open_form(fresh):
        if fresh.user.id != interaction.user.id or fresh.guild_id != interaction.guild_id or fresh.channel_id != interaction.channel_id:
            return await reply(fresh, "Dieses Formular gehört zu einer anderen Anfrage.", ephemeral=True)
        await fresh.response.send_modal(form)
    button.callback = open_form
    view.add_item(button)
    return await interaction.followup.send(view=Panel("Formular bereit", "Öffne das Formular, um fortzufahren.", buttons=view.children), ephemeral=True)


async def acknowledge_later(interaction):
    await asyncio.sleep(1)
    await defer(interaction, ephemeral=True, thinking=True)


async def storage(interaction, callback, *args):
    pending = asyncio.create_task(asyncio.to_thread(callback, *args))
    try:
        return await asyncio.wait_for(asyncio.shield(pending), 1)
    except asyncio.TimeoutError:
        await defer(interaction, ephemeral=True, thinking=True)
        return await pending


async def preferences(view, interaction):
    state = getattr(interaction, 'extras', {}).get('_cloudtix_ticket_state')
    if state and int(state['ticket']['channel_id']) == int(view.ch_id):
        return state['settings']
    return await storage(interaction, view.cog.preferences, interaction.guild.id, view.cat_id)


async def disable_message(message):
    """V2 messages must retain their content components when controls retire."""
    if message is None:
        return
    view_type = discord.ui.LayoutView if message.flags.components_v2 else discord.ui.View
    view = view_type.from_message(message)
    for item in view.walk_children():
        if hasattr(item, 'disabled'):
            item.disabled = True
    await message.edit(view=view, allowed_mentions=discord.AllowedMentions.none())


def read_state(cog, guild_id, channel_id):
    def read():
        ticket = cog.db.fetchone('SELECT * FROM open_tickets WHERE channel_id=?', (channel_id,))
        if not ticket or int(ticket['guild_id']) != int(guild_id):
            return None
        ticket = dict(ticket)
        category = cog.db.fetchone('SELECT notified_roles,panel_id FROM ticket_categories WHERE category_id=? AND guild_id=?', (ticket['category_db_id'], guild_id))
        panel_id = category['panel_id'] if category else 0
        settings = ticket_settings.sync_settings(cog.db, guild_id, panel_id or 0, ticket['category_db_id'])
        roles = set()
        def add(raw):
            roles.update(int(value) for value in str(raw or '').split(',') if value.isdigit())
        if category:
            add(category['notified_roles'])
        if panel_id:
            panel = cog.db.fetchone('SELECT staff_roles FROM ticket_panels WHERE panel_id=? AND guild_id=?', (panel_id, guild_id))
            if panel:
                add(panel['staff_roles'])
        config = cog.db.fetchone('SELECT staff_roles FROM guild_configs WHERE guild_id=?', (guild_id,))
        if config:
            add(config['staff_roles'])
        return {'ticket': ticket, 'settings': settings, 'roles': roles}
    return cog.db.snapshot(read)


async def check(view, interaction, *, archived=False, state=None):
    guild_id = getattr(interaction, 'guild_id', None) or getattr(getattr(interaction, 'guild', None), 'id', None)
    channel_id = getattr(interaction, 'channel_id', None) or getattr(getattr(interaction, 'channel', None), 'id', None)
    extras = getattr(interaction, 'extras', None)
    if extras is None:
        extras = interaction.extras = {}
    operation = (interaction.data or {}).get('custom_id') or extras.get('_cloudtix_ticket_operation', '')
    key = (guild_id, view.ch_id, interaction.user.id, operation, archived)
    cache = extras.setdefault('_cloudtix_ticket_checks', {})
    if key in cache:
        return cache[key]
    try:
        from utils import guild_modules
        if not guild_modules.is_enabled(guild_id, 'tickets'):
            cache[key] = False
            await reply(interaction, view=Panel('Tickets pausiert', 'Das Ticket-Modul ist auf diesem Server deaktiviert.'), ephemeral=True)
            return False
        if state is None:
            from utils.ticket_recovery import resolve_state
            state = await resolve_state(interaction, view.cog, guild_id, view.ch_id)
        valid = state is not None and (channel_id is None or int(channel_id) == int(view.ch_id))
        valid = valid and bool(state['ticket']['closed_at']) == archived
        if not valid:
            await reply(interaction, view=Panel('Ticket nicht verfügbar', 'Das Ticket wurde bereits geändert. Benutze die aktuelle Nachricht im Ticket.'), ephemeral=True)
            cache[key] = False
            return False
        ticket, settings = state['ticket'], state['settings']
        staff = interaction.user.guild_permissions.administrator or bool(state['roles'].intersection(role.id for role in interaction.user.roles))
        creator = int(ticket['creator_id']) == interaction.user.id
        allowed = staff or (not archived and creator and (operation in ('t_request', 't_confirm', 't_cancel') or (operation == 't_close' and not settings['staff_only_close']) or (operation == 't_tools' and settings['allow_participants'])))
        cache[key] = bool(allowed)
        if allowed:
            extras['_cloudtix_ticket_state'] = state
            view.cat_id = ticket['category_db_id']
        else:
            await reply(interaction, view=Panel('Team-Aktion', 'Bitte das Support-Team, diese Aktion auszuführen.'), ephemeral=True)
        return bool(allowed)
    except Exception:
        log.exception('Ticket permission check failed for channel %s', view.ch_id)
        cache[key] = False
        await reply(interaction, view=Panel('Ticket-Prüfung fehlgeschlagen', 'Bitte versuche es erneut. Der Fehler wurde protokolliert.'), ephemeral=True)
        return False
